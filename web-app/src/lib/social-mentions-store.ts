import { createHash } from "crypto";
import { hasDatabaseConfig, queryDb, toSqlContainsPattern, withDbTransaction } from "@/lib/db";
import { classifyArticleSentiment } from "@/lib/news-classification";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import type { SentimentSourceType, SentimentType, SeverityType } from "@/types/news";

export type SocialMentionPlatform =
  | "youtube"
  | "instagram"
  | "threads"
  | "facebook"
  | "tiktok"
  | "twitter";

export type SocialMentionKind =
  | "post"
  | "comment"
  | "reply"
  | "mention"
  | "search_hit";

export type SocialMentionSourceType = "official" | "public" | "manual";

export interface SocialMentionInput {
  platform: SocialMentionPlatform;
  itemKind: SocialMentionKind;
  externalId: string;
  parentExternalId?: string;
  authorName?: string;
  authorHandle?: string;
  replyToHandle?: string;
  text: string;
  url: string;
  publishedAt: string;
  sourceType?: SocialMentionSourceType;
  sentiment?: SentimentType;
  severity?: SeverityType;
  isAlert?: boolean;
  likes?: number;
  comments?: number;
  shares?: number;
  views?: number;
}

export interface StoredSocialMention {
  id: string;
  platform: SocialMentionPlatform;
  itemKind: SocialMentionKind;
  externalId: string;
  parentExternalId: string;
  authorName: string;
  authorHandle: string;
  replyToHandle: string;
  text: string;
  url: string;
  publishedAt: string;
  sourceType: SocialMentionSourceType;
  sentiment: SentimentType;
  severity: SeverityType;
  isAlert: boolean;
  likes: number;
  comments: number;
  shares: number;
  views: number;
  kaswilOverride?: string;
  aiKaswil?: string;
  sentimentSource?: SentimentSourceType;
  aiReason?: string;
  firstSeenAt: string;
  lastSyncedAt: string;
}

const ALERT_KEYWORDS = [
  "lama",
  "lambat",
  "mandek",
  "susah",
  "kecewa",
  "calo",
  "pungli",
  "sengketa",
  "tolong",
  "antrean",
  "antri",
  "belum selesai",
  "parah",
  "ribet",
  "persulit",
  "dipersulit",
  "mafia",
  "korupsi",
  "gugat",
  "situ rompong",
];

export function buildSocialMentionId(
  platform: SocialMentionPlatform,
  itemKind: SocialMentionKind,
  externalId: string
): string {
  const cleanExt = externalId.trim();
  const safeDirect = /^[a-zA-Z0-9._:-]{1,64}$/.test(cleanExt)
    ? `${platform}:${itemKind}:${cleanExt}`
    : `${platform}:${itemKind}:${createHash("sha256").update(cleanExt).digest("base64url").slice(0, 24)}`;
  return safeDirect.slice(0, 120);
}

function clampMetric(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return 0;
  return Math.min(1_000_000_000, Math.round(value));
}

function normalizeHandle(raw: string | undefined): string {
  const clean = (raw || "").trim().slice(0, 100);
  if (!clean) return "";
  return clean.startsWith("@") ? clean : `@${clean}`;
}

export function extractMentionTargetHandle(text: string): string {
  const match = text.trim().match(/^@([a-zA-Z0-9._-]{2,50})/);
  return match ? `@${match[1]}` : "";
}

/** Simpan histori posting/komentar/mention sosmed secara idempoten ke PostgreSQL. */
export async function upsertSocialMentions(
  inputs: SocialMentionInput[]
): Promise<number> {
  if (!hasDatabaseConfig() || inputs.length === 0) return 0;

  const prepared: Array<
    Omit<StoredSocialMention, "firstSeenAt" | "lastSyncedAt" | "kaswilOverride" | "aiKaswil" | "aiReason"> & {
      sentimentSource: SentimentSourceType;
    }
  > = [];
  const seenIds = new Set<string>();

  for (const raw of inputs) {
    const cleanText = (raw.text || "").trim().slice(0, 4000);
    const externalId = (raw.externalId || "").trim();
    const safeUrl = sanitizeExternalHttpUrl(raw.url);
    if (!cleanText || !externalId || !safeUrl) continue;

    const id = buildSocialMentionId(raw.platform, raw.itemKind, externalId);
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const classified = classifyArticleSentiment(cleanText, "");
    const sentiment: SentimentType = raw.sentiment || classified.sentiment;
    const severity: SeverityType = raw.severity || classified.severity;
    const lowerText = cleanText.toLowerCase();
    const isAlert =
      typeof raw.isAlert === "boolean"
        ? raw.isAlert
        : sentiment === "negatif" || ALERT_KEYWORDS.some((kw) => lowerText.includes(kw));

    prepared.push({
      id,
      platform: raw.platform,
      itemKind: raw.itemKind,
      externalId: externalId.slice(0, 160),
      parentExternalId: (raw.parentExternalId || "").trim().slice(0, 160),
      authorName: (raw.authorName || "").trim().slice(0, 120),
      authorHandle: normalizeHandle(raw.authorHandle),
      replyToHandle: normalizeHandle(raw.replyToHandle),
      text: cleanText,
      url: safeUrl,
      publishedAt: (raw.publishedAt || "").trim().slice(0, 40),
      sourceType: raw.sourceType || "official",
      sentiment,
      severity,
      isAlert,
      sentimentSource: raw.sourceType === "manual" ? "manual" : "rule",
      likes: clampMetric(raw.likes),
      comments: clampMetric(raw.comments),
      shares: clampMetric(raw.shares),
      views: clampMetric(raw.views),
    });
  }

  if (prepared.length === 0) return 0;

  await withDbTransaction(async (client) => {
    for (const item of prepared) {
      await client.query(
        `INSERT INTO social_mentions (
          id, platform, item_kind, external_id, parent_external_id,
          author_name, author_handle, reply_to_handle, text, url,
          published_at, source_type, sentiment, severity, is_alert,
          likes, comments, shares, views, sentiment_source
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
        ON CONFLICT (id) DO UPDATE SET
          author_name = CASE WHEN EXCLUDED.author_name <> '' THEN EXCLUDED.author_name ELSE social_mentions.author_name END,
          author_handle = CASE WHEN EXCLUDED.author_handle <> '' THEN EXCLUDED.author_handle ELSE social_mentions.author_handle END,
          reply_to_handle = CASE WHEN EXCLUDED.reply_to_handle <> '' THEN EXCLUDED.reply_to_handle ELSE social_mentions.reply_to_handle END,
          text = EXCLUDED.text,
          url = EXCLUDED.url,
          sentiment = CASE WHEN social_mentions.sentiment_source IN ('ai', 'manual') THEN social_mentions.sentiment ELSE EXCLUDED.sentiment END,
          severity = CASE WHEN social_mentions.sentiment_source IN ('ai', 'manual') THEN social_mentions.severity ELSE EXCLUDED.severity END,
          is_alert = CASE WHEN social_mentions.sentiment_source IN ('ai', 'manual') THEN social_mentions.is_alert ELSE EXCLUDED.is_alert END,
          likes = GREATEST(social_mentions.likes, EXCLUDED.likes),
          comments = GREATEST(social_mentions.comments, EXCLUDED.comments),
          shares = GREATEST(social_mentions.shares, EXCLUDED.shares),
          views = GREATEST(social_mentions.views, EXCLUDED.views),
          last_synced_at = NOW()`,
        [
          item.id,
          item.platform,
          item.itemKind,
          item.externalId,
          item.parentExternalId,
          item.authorName,
          item.authorHandle,
          item.replyToHandle,
          item.text,
          item.url,
          item.publishedAt,
          item.sourceType,
          item.sentiment,
          item.severity,
          item.isAlert,
          item.likes,
          item.comments,
          item.shares,
          item.views,
          item.sentimentSource,
        ]
      );
    }
  });

  return prepared.length;
}

export async function deleteSocialMentionByExternalId(
  platform: SocialMentionPlatform,
  itemKind: SocialMentionKind,
  externalId: string
): Promise<boolean> {
  if (!hasDatabaseConfig() || !externalId.trim()) return false;
  const id = buildSocialMentionId(platform, itemKind, externalId);
  const res = await queryDb("DELETE FROM social_mentions WHERE id = $1", [id]);
  return (res.rowCount ?? 0) > 0;
}

interface MentionRow {
  id: string;
  platform: SocialMentionPlatform;
  item_kind: SocialMentionKind;
  external_id: string;
  parent_external_id: string;
  author_name: string;
  author_handle: string;
  reply_to_handle: string;
  text: string;
  url: string;
  published_at: string;
  source_type: SocialMentionSourceType;
  sentiment: SentimentType;
  severity: SeverityType;
  is_alert: boolean;
  likes: number;
  comments: number;
  shares: number;
  views: number;
  kaswil_override: string | null;
  ai_kaswil?: string | null;
  sentiment_source?: SentimentSourceType | null;
  ai_reason?: string | null;
  first_seen_at: Date;
  last_synced_at: Date;
}

export async function listSocialMentions(options: {
  platform?: SocialMentionPlatform;
  itemKind?: SocialMentionKind;
  sourceTypes?: SocialMentionSourceType[];
  sentiment?: SentimentType;
  query?: string;
  limit?: number;
  offset?: number;
} = {}): Promise<StoredSocialMention[]> {
  if (!hasDatabaseConfig()) return [];
  const clauses: string[] = [];
  const params: unknown[] = [];

  if (options.platform) {
    params.push(options.platform);
    clauses.push(`platform = $${params.length}`);
  }
  if (options.itemKind) {
    params.push(options.itemKind);
    clauses.push(`item_kind = $${params.length}`);
  }
  if (options.sourceTypes && options.sourceTypes.length > 0) {
    params.push(options.sourceTypes);
    clauses.push(`source_type = ANY($${params.length}::text[])`);
  }
  if (options.sentiment) {
    params.push(options.sentiment);
    clauses.push(`sentiment = $${params.length}`);
  }
  const cleanQuery = (options.query || "").trim();
  if (cleanQuery) {
    params.push(cleanQuery);
    const ftsParam = `$${params.length}`;
    params.push(toSqlContainsPattern(cleanQuery));
    const likeParam = `$${params.length}`;
    clauses.push(
      `(to_tsvector('indonesian', COALESCE(author_handle, '') || ' ' || text) @@ plainto_tsquery('indonesian', ${ftsParam}) OR author_handle ILIKE ${likeParam} ESCAPE '\\' OR author_name ILIKE ${likeParam} ESCAPE '\\' OR reply_to_handle ILIKE ${likeParam} ESCAPE '\\')`
    );
  }

  const limit = Math.max(1, Math.min(200, Math.round(options.limit || 50)));
  const offset = Math.max(0, Math.min(50_000, Math.round(options.offset || 0)));
  params.push(limit);
  const limitParam = `$${params.length}`;
  let offsetSql = "";
  if (offset > 0) {
    params.push(offset);
    offsetSql = `OFFSET $${params.length}`;
  }
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

  const res = await queryDb<MentionRow>(
    `SELECT id, platform, item_kind, external_id, parent_external_id,
            author_name, author_handle, reply_to_handle, text, url,
            published_at, source_type, sentiment, severity, is_alert,
            likes, comments, shares, views, kaswil_override, ai_kaswil,
            sentiment_source, ai_reason, first_seen_at, last_synced_at
     FROM social_mentions
     ${whereSql}
     ORDER BY published_at DESC, last_synced_at DESC
     LIMIT ${limitParam}
     ${offsetSql}`,
    params
  );

  return res.rows.map((r) => ({
    id: r.id,
    platform: r.platform,
    itemKind: r.item_kind,
    externalId: r.external_id,
    parentExternalId: r.parent_external_id,
    authorName: r.author_name,
    authorHandle: r.author_handle,
    replyToHandle: r.reply_to_handle,
    text: r.text,
    url: r.url,
    publishedAt: r.published_at,
    sourceType: r.source_type,
    sentiment: r.sentiment,
    severity: r.severity,
    isAlert: r.is_alert,
    likes: r.likes,
    comments: r.comments,
    shares: r.shares,
    views: r.views,
    ...(r.kaswil_override ? { kaswilOverride: r.kaswil_override } : {}),
    ...(r.ai_kaswil ? { aiKaswil: r.ai_kaswil } : {}),
    ...(r.sentiment_source ? { sentimentSource: r.sentiment_source } : {}),
    ...(r.ai_reason ? { aiReason: r.ai_reason } : {}),
    firstSeenAt: new Date(r.first_seen_at).toISOString(),
    lastSyncedAt: new Date(r.last_synced_at).toISOString(),
  }));
}

export interface SocialMentionsPlatformSourceStats {
  publicCount: number;
  officialCount: number;
  alertPublicCount: number;
}

export interface SocialMentionsStats {
  total: number;
  byPlatform: Record<string, number>;
  byKind: Record<string, number>;
  bySourceType: Record<string, number>;
  byPlatformSource: Record<string, SocialMentionsPlatformSourceStats>;
}

export async function getSocialMentionsStats(): Promise<SocialMentionsStats> {
  if (!hasDatabaseConfig()) {
    return { total: 0, byPlatform: {}, byKind: {}, bySourceType: {}, byPlatformSource: {} };
  }
  const [platRes, kindRes, sourceRes] = await Promise.all([
    queryDb<{ platform: string; cnt: string }>(
      "SELECT platform, COUNT(*)::text AS cnt FROM social_mentions GROUP BY platform"
    ),
    queryDb<{ item_kind: string; cnt: string }>(
      "SELECT item_kind, COUNT(*)::text AS cnt FROM social_mentions GROUP BY item_kind"
    ),
    queryDb<{ platform: string; source_type: string; is_alert: boolean; cnt: string }>(
      "SELECT platform, source_type, is_alert, COUNT(*)::text AS cnt FROM social_mentions GROUP BY platform, source_type, is_alert"
    ),
  ]);

  const byPlatform: Record<string, number> = {};
  let total = 0;
  for (const row of platRes.rows) {
    const n = Number(row.cnt || 0);
    byPlatform[row.platform] = n;
    total += n;
  }
  const byKind: Record<string, number> = {};
  for (const row of kindRes.rows) {
    byKind[row.item_kind] = Number(row.cnt || 0);
  }
  const bySourceType: Record<string, number> = {};
  const byPlatformSource: Record<string, SocialMentionsPlatformSourceStats> = {};
  for (const row of sourceRes.rows) {
    const n = Number(row.cnt || 0);
    bySourceType[row.source_type] = (bySourceType[row.source_type] || 0) + n;
    const entry = byPlatformSource[row.platform] || {
      publicCount: 0,
      officialCount: 0,
      alertPublicCount: 0,
    };
    if (row.source_type === "official") {
      entry.officialCount += n;
    } else {
      entry.publicCount += n;
      if (row.is_alert) entry.alertPublicCount += n;
    }
    byPlatformSource[row.platform] = entry;
  }

  return { total, byPlatform, byKind, bySourceType, byPlatformSource };
}
