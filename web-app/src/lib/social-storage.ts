import fs from "fs";
import path from "path";
import {
  deleteKvKey,
  getKvJson,
  queryDb,
  setKvJson,
  withDbTransaction,
} from "@/lib/db";
import { resolveInsideDir, sanitizeStorageCode } from "@/lib/net-security";
import { decryptTokenAtRest, encryptTokenAtRest } from "@/lib/token-crypto";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatWibDateTime } from "@/lib/wib-time";

export type InstagramDataMode =
  | "live"
  | "snapshot_fallback"
  | "archive_fallback"
  | "unconfigured"
  | "blocked";

export interface InstagramProfileData {
  id: string;
  username: string;
  name: string;
  followersCount: number;
  followsCount: number;
  mediaCount: number;
  profilePictureUrl: string;
}

export interface InstagramPostItem {
  id: string;
  caption: string;
  mediaType: string;
  thumbnail: string;
  permalink: string;
  publishedAt: string;
  likeCount: number;
  commentCount: number;
  isArchive?: boolean;
}

export interface InstagramCommentItem {
  id: string;
  postId: string;
  postCaption: string;
  postUrl: string;
  username: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  isAlert: boolean;
}

export interface InstagramApiDiagnostics {
  mode: InstagramDataMode;
  healthy: boolean;
  lastSyncedAt: string | null;
  tokenConfigured: boolean;
  tokenPlatform: "facebook_graph" | "instagram_login" | "none";
  igAccountId: string;
  upstreamHttpStatus?: number;
  metaErrorCode?: number;
  metaErrorSubcode?: number;
  metaErrorType?: string;
  userMessage: string;
  hint: string;
  runtimeOverrideActive: boolean;
  serverlessEnvironment: boolean;
}

export interface SocialActivityEvent {
  id: string;
  kind: "follow" | "like";
  platform: "instagram" | "threads" | "youtube";
  title: string;
  detail: string;
  targetUrl: string;
  delta: number;
  totalCount: number;
  timestampWib: string;
  createdAtMs: number;
}

export interface InstagramResponsePayload {
  success: true;
  profile: InstagramProfileData;
  posts: InstagramPostItem[];
  comments: InstagramCommentItem[];
  activityEvents?: SocialActivityEvent[];
  alertCount: number;
  diagnostics: InstagramApiDiagnostics;
}

interface StoredInstagramConfig {
  token?: string;
  igAccountId?: string;
  updatedAt: string;
}

interface StoredInstagramSnapshot {
  syncedAt: string;
  profile: InstagramProfileData;
  posts: InstagramPostItem[];
  comments: InstagramCommentItem[];
  alertCount: number;
}

export interface RepostMetadataEntry {
  shortcode: string;
  title: string;
  caption: string;
  twitterDraft: string;
  threadsDraft: string;
  mediaUrl: string;
  isVideo: boolean;
  type: "video" | "photo";
  localFilePath: string;
  fileName: string;
  fileSize: number;
  localThumbPath: string;
  hasThumbnail: boolean;
  updatedAt: string;
}

const KV_IG_CONFIG = "instagram_runtime_config";
const KV_IG_SNAPSHOT = "instagram_snapshot";
const KV_OTHER_CONFIG = "other_channels_config";
const KV_ACTIVITY_BASELINE = "social_activity_baseline";
const KV_TRACKED_SEEDED = "tracked_social_seeded";

export function getRepostStorageDirs() {
  const customDir = process.env.REPOST_STORAGE_DIR?.trim();
  const storageDir = customDir
    ? path.resolve(/*turbopackIgnore: true*/ customDir)
    : path.join(
        /*turbopackIgnore: true*/
        process.env.VERCEL === "1" ? "/tmp" : process.cwd(),
        ".storage_repost"
      );
  const extensionStorageDir = path.join(/*turbopackIgnore: true*/ storageDir, "extension");
  const kementerianStorageDir = path.join(
    /*turbopackIgnore: true*/ extensionStorageDir,
    "kementerian"
  );
  return { storageDir, extensionStorageDir, kementerianStorageDir };
}

export async function loadInstagramRuntimeConfig(): Promise<StoredInstagramConfig | null> {
  try {
    const raw = await getKvJson<Partial<StoredInstagramConfig>>(KV_IG_CONFIG);
    if (!raw || typeof raw !== "object") return null;
    const decryptedToken = decryptTokenAtRest(raw.token);
    return {
      token: decryptedToken,
      igAccountId:
        typeof raw.igAccountId === "string" && /^\d{5,30}$/.test(raw.igAccountId.trim())
          ? raw.igAccountId.trim()
          : undefined,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveInstagramRuntimeConfig(input: {
  token: string;
  igAccountId?: string;
}): Promise<void> {
  const encryptedToken = encryptTokenAtRest(input.token);
  await setKvJson(KV_IG_CONFIG, {
    token: encryptedToken,
    ...(input.igAccountId?.trim() ? { igAccountId: input.igAccountId.trim() } : {}),
    updatedAt: new Date().toISOString(),
  } satisfies StoredInstagramConfig);
}

export async function clearInstagramRuntimeConfig(): Promise<void> {
  await deleteKvKey(KV_IG_CONFIG);
}

export async function loadInstagramSnapshot(): Promise<StoredInstagramSnapshot | null> {
  try {
    const parsed = await getKvJson<Partial<StoredInstagramSnapshot>>(KV_IG_SNAPSHOT);
    if (!parsed || !parsed.profile || !Array.isArray(parsed.posts)) {
      return null;
    }
    return {
      syncedAt: typeof parsed.syncedAt === "string" ? parsed.syncedAt : "",
      profile: parsed.profile,
      posts: parsed.posts,
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      alertCount: Number(parsed.alertCount || 0),
    };
  } catch {
    return null;
  }
}

export async function saveInstagramSnapshot(
  snapshot: StoredInstagramSnapshot
): Promise<void> {
  await setKvJson(KV_IG_SNAPSHOT, snapshot);
}

export function resolveRepostThumbFile(rawCode: string): string | null {
  const code = sanitizeStorageCode(rawCode);
  if (!code) return null;
  const { storageDir, extensionStorageDir } = getRepostStorageDirs();
  const candidates = [
    resolveInsideDir(storageDir, `${code}_thumb.jpg`),
    resolveInsideDir(storageDir, `${code}.jpg`),
    resolveInsideDir(storageDir, `${code}.png`),
    resolveInsideDir(extensionStorageDir, `${code}_thumb.jpg`),
    resolveInsideDir(extensionStorageDir, `${code}.jpg`),
  ].filter((p): p is string => Boolean(p));

  for (const filePath of candidates) {
    try {
      if (
        fs.existsSync(/*turbopackIgnore: true*/ filePath) &&
        fs.statSync(/*turbopackIgnore: true*/ filePath).size > 100
      ) {
        return filePath;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

interface RepostRow {
  shortcode: string;
  title: string;
  caption: string;
  twitter_draft: string;
  threads_draft: string;
  media_url: string;
  is_video: boolean;
  type: "video" | "photo";
  local_file_path: string;
  file_name: string;
  file_size: number;
  local_thumb_path: string;
  has_thumbnail: boolean;
  updated_at: Date | string;
}

function rowToRepostEntry(row: RepostRow): RepostMetadataEntry {
  return {
    shortcode: row.shortcode,
    title: row.title,
    caption: row.caption,
    twitterDraft: row.twitter_draft,
    threadsDraft: row.threads_draft,
    mediaUrl: row.media_url,
    isVideo: row.is_video,
    type: row.type,
    localFilePath: row.local_file_path,
    fileName: row.file_name,
    fileSize: Number(row.file_size || 0),
    localThumbPath: row.local_thumb_path,
    hasThumbnail: row.has_thumbnail,
    updatedAt:
      row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
  };
}

export async function listRepostDrafts(): Promise<RepostMetadataEntry[]> {
  const res = await queryDb<RepostRow>(
    `SELECT shortcode, title, caption, twitter_draft, threads_draft, media_url,
            is_video, type, local_file_path, file_name, file_size,
            local_thumb_path, has_thumbnail, updated_at
     FROM repost_drafts
     ORDER BY updated_at DESC`
  );
  return res.rows.map(rowToRepostEntry);
}

export async function getRepostDraftByCode(
  code: string
): Promise<RepostMetadataEntry | undefined> {
  if (code === "latest") {
    const res = await queryDb<RepostRow>(
      `SELECT shortcode, title, caption, twitter_draft, threads_draft, media_url,
              is_video, type, local_file_path, file_name, file_size,
              local_thumb_path, has_thumbnail, updated_at
       FROM repost_drafts
       ORDER BY updated_at DESC
       LIMIT 1`
    );
    return res.rows[0] ? rowToRepostEntry(res.rows[0]) : undefined;
  }

  const safeCode = sanitizeStorageCode(code);
  if (!safeCode) return undefined;
  const res = await queryDb<RepostRow>(
    `SELECT shortcode, title, caption, twitter_draft, threads_draft, media_url,
            is_video, type, local_file_path, file_name, file_size,
            local_thumb_path, has_thumbnail, updated_at
     FROM repost_drafts
     WHERE shortcode = $1`,
    [safeCode]
  );
  return res.rows[0] ? rowToRepostEntry(res.rows[0]) : undefined;
}

export async function upsertRepostDraft(entry: RepostMetadataEntry): Promise<void> {
  await queryDb(
    `INSERT INTO repost_drafts (
      shortcode, title, caption, twitter_draft, threads_draft, media_url,
      is_video, type, local_file_path, file_name, file_size,
      local_thumb_path, has_thumbnail, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW())
    ON CONFLICT (shortcode) DO UPDATE SET
      title = EXCLUDED.title,
      caption = EXCLUDED.caption,
      twitter_draft = EXCLUDED.twitter_draft,
      threads_draft = EXCLUDED.threads_draft,
      media_url = EXCLUDED.media_url,
      is_video = EXCLUDED.is_video,
      type = EXCLUDED.type,
      local_file_path = EXCLUDED.local_file_path,
      file_name = EXCLUDED.file_name,
      file_size = EXCLUDED.file_size,
      local_thumb_path = EXCLUDED.local_thumb_path,
      has_thumbnail = EXCLUDED.has_thumbnail,
      updated_at = NOW()`,
    [
      entry.shortcode,
      entry.title,
      entry.caption,
      entry.twitterDraft,
      entry.threadsDraft,
      entry.mediaUrl,
      entry.isVideo,
      entry.type,
      entry.localFilePath,
      entry.fileName,
      entry.fileSize,
      entry.localThumbPath,
      entry.hasThumbnail,
    ]
  );
}

export async function deleteRepostDraft(
  code: string
): Promise<RepostMetadataEntry | null> {
  const safeCode = sanitizeStorageCode(code);
  if (!safeCode) return null;
  const res = await queryDb<RepostRow>(
    `DELETE FROM repost_drafts
     WHERE shortcode = $1
     RETURNING shortcode, title, caption, twitter_draft, threads_draft, media_url,
               is_video, type, local_file_path, file_name, file_size,
               local_thumb_path, has_thumbnail, updated_at`,
    [safeCode]
  );
  return res.rows[0] ? rowToRepostEntry(res.rows[0]) : null;
}

export async function loadLocalInstagramArchive(limit = 12): Promise<InstagramPostItem[]> {
  try {
    const entries = await listRepostDrafts();
    const items: InstagramPostItem[] = [];

    for (const entry of entries) {
      const code = sanitizeStorageCode(entry.shortcode);
      if (!code) continue;
      const isRealIgShortcode =
        /^[A-Za-z0-9_-]{8,20}$/.test(code) &&
        !code.startsWith("test_") &&
        !code.startsWith("kabtang_") &&
        !code.startsWith("kemen_");
      if (!isRealIgShortcode) continue;

      const isVideo = Boolean(entry.isVideo || entry.type === "video");
      const thumbExists = Boolean(resolveRepostThumbFile(code));
      const permalink =
        sanitizeExternalHttpUrl(
          `https://www.instagram.com/${isVideo ? "reel" : "p"}/${code}/`
        ) || "https://www.instagram.com/kantahtangsel/";

      items.push({
        id: `archive_${code}`,
        caption: (entry.caption || entry.title || "(Arsip konten @kantahtangsel)").trim(),
        mediaType: isVideo ? "REEL" : "IMAGE",
        thumbnail: thumbExists ? `/api/instagram?thumb=${encodeURIComponent(code)}` : "",
        permalink,
        publishedAt: formatWibDateTime(entry.updatedAt),
        likeCount: 0,
        commentCount: 0,
        isArchive: true,
      });

      if (items.length >= limit) break;
    }

    return items;
  } catch {
    return [];
  }
}

// =============================================================================
// MULTI-KANAL LAINNYA (Facebook Page, Threads, TikTok, X/Twitter)
// =============================================================================

export type OtherSocialPlatform = "facebook" | "tiktok" | "twitter" | "threads";
export type TrackedSentiment = "Positif" | "Netral" | "Negatif";

export interface TrackedSocialPost {
  id: string;
  platform: OtherSocialPlatform;
  url: string;
  authorName: string;
  authorHandle: string;
  title: string;
  caption: string;
  thumbnail: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  sentiment: TrackedSentiment;
  isAlert: boolean;
  note: string;
  source: "oembed" | "manual";
  createdAt: string;
}

export interface OtherChannelsConfig {
  threadsToken?: string;
  threadsRefreshedAt?: string;
  threadsExpiresIn?: number;
  fbPageToken?: string;
  fbPageId?: string;
  fbProfileUrl?: string;
  updatedAt: string;
}

function normalizeFbProfileUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== "string") return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isFb =
      host === "facebook.com" ||
      host.endsWith(".facebook.com") ||
      host === "fb.com" ||
      host.endsWith(".fb.com");
    if ((parsed.protocol === "https:" || parsed.protocol === "http:") && isFb) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export async function loadOtherChannelsConfig(): Promise<OtherChannelsConfig | null> {
  try {
    const raw = await getKvJson<Partial<OtherChannelsConfig>>(KV_OTHER_CONFIG);
    if (!raw || typeof raw !== "object") return null;
    return {
      threadsToken: decryptTokenAtRest(raw.threadsToken),
      threadsRefreshedAt:
        typeof raw.threadsRefreshedAt === "string" ? raw.threadsRefreshedAt : undefined,
      threadsExpiresIn:
        typeof raw.threadsExpiresIn === "number" ? raw.threadsExpiresIn : undefined,
      fbPageToken: decryptTokenAtRest(raw.fbPageToken),
      fbPageId:
        typeof raw.fbPageId === "string" && /^\d{5,30}$/.test(raw.fbPageId.trim())
          ? raw.fbPageId.trim()
          : undefined,
      fbProfileUrl: normalizeFbProfileUrl(raw.fbProfileUrl),
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function updateOtherChannelsConfig(
  patch: Partial<Omit<OtherChannelsConfig, "updatedAt">> & {
    clearThreads?: boolean;
    clearFb?: boolean;
    clearFbProfileUrl?: boolean;
  }
): Promise<void> {
  await withDbTransaction(async (client) => {
    const prevRes = await client.query<{ value: Partial<OtherChannelsConfig> }>(
      "SELECT value FROM app_kv WHERE key = $1 FOR UPDATE",
      [KV_OTHER_CONFIG]
    );
    const prev = prevRes.rows[0]?.value || {};
    const rawThreads = patch.clearThreads
      ? undefined
      : patch.threadsToken !== undefined
        ? patch.threadsToken
        : prev.threadsToken;
    const rawFbToken = patch.clearFb
      ? undefined
      : patch.fbPageToken !== undefined
        ? patch.fbPageToken
        : prev.fbPageToken;
    const next: OtherChannelsConfig = {
      threadsToken: rawThreads?.trim() ? encryptTokenAtRest(rawThreads) : undefined,
      threadsRefreshedAt: patch.clearThreads
        ? undefined
        : patch.threadsRefreshedAt !== undefined
          ? patch.threadsRefreshedAt
          : prev.threadsRefreshedAt,
      threadsExpiresIn: patch.clearThreads
        ? undefined
        : patch.threadsExpiresIn !== undefined
          ? patch.threadsExpiresIn
          : prev.threadsExpiresIn,
      fbPageToken: rawFbToken?.trim() ? encryptTokenAtRest(rawFbToken) : undefined,
      fbPageId: patch.clearFb
        ? undefined
        : patch.fbPageId !== undefined
          ? patch.fbPageId
          : prev.fbPageId,
      fbProfileUrl: patch.clearFbProfileUrl
        ? undefined
        : patch.fbProfileUrl !== undefined
          ? normalizeFbProfileUrl(patch.fbProfileUrl)
          : normalizeFbProfileUrl(prev.fbProfileUrl),
      updatedAt: new Date().toISOString(),
    };
    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [KV_OTHER_CONFIG, JSON.stringify(next)]
    );
  });
}

interface TrackedPostRow {
  id: string;
  platform: OtherSocialPlatform;
  url: string;
  author_name: string;
  author_handle: string;
  title: string;
  caption: string;
  thumbnail: string;
  published_at: string;
  views: number;
  likes: number;
  comments: number;
  sentiment: TrackedSentiment;
  is_alert: boolean;
  note: string;
  source: "oembed" | "manual";
  created_at: Date | string;
}

function rowToTrackedPost(row: TrackedPostRow): TrackedSocialPost {
  return {
    id: row.id,
    platform: row.platform,
    url: row.url,
    authorName: row.author_name,
    authorHandle: row.author_handle,
    title: row.title,
    caption: row.caption,
    thumbnail: row.thumbnail,
    publishedAt: row.published_at,
    views: Number(row.views || 0),
    likes: Number(row.likes || 0),
    comments: Number(row.comments || 0),
    sentiment: row.sentiment,
    isAlert: row.is_alert,
    note: row.note,
    source: row.source,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

async function ensureTrackedSeeded(seedItems: TrackedSocialPost[]): Promise<void> {
  const seeded = await getKvJson<boolean>(KV_TRACKED_SEEDED);
  if (seeded) return;

  await withDbTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM tracked_social_posts"
    );
    if (Number(cntRes.rows[0]?.cnt || 0) === 0 && seedItems.length > 0) {
      for (const item of seedItems) {
        await client.query(
          `INSERT INTO tracked_social_posts (
            id, platform, url, author_name, author_handle, title, caption,
            thumbnail, published_at, views, likes, comments, sentiment,
            is_alert, note, source
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
          ON CONFLICT (id) DO NOTHING`,
          [
            item.id,
            item.platform,
            item.url,
            item.authorName,
            item.authorHandle,
            item.title,
            item.caption,
            item.thumbnail,
            item.publishedAt,
            item.views,
            item.likes,
            item.comments,
            item.sentiment,
            item.isAlert,
            item.note,
            item.source,
          ]
        );
      }
    }
    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, 'true'::jsonb, NOW())
       ON CONFLICT (key) DO NOTHING`,
      [KV_TRACKED_SEEDED]
    );
  });
}

export async function loadTrackedSocialPosts(
  seedItems: TrackedSocialPost[] = []
): Promise<TrackedSocialPost[]> {
  try {
    await ensureTrackedSeeded(seedItems);
    const res = await queryDb<TrackedPostRow>(
      `SELECT id, platform, url, author_name, author_handle, title, caption,
              thumbnail, published_at, views, likes, comments, sentiment,
              is_alert, note, source, created_at
       FROM tracked_social_posts
       ORDER BY created_at DESC
       LIMIT 120`
    );
    return res.rows.map(rowToTrackedPost);
  } catch {
    return seedItems;
  }
}

export async function addTrackedSocialPost(
  entry: TrackedSocialPost,
  seedItems: TrackedSocialPost[] = []
): Promise<TrackedSocialPost[]> {
  await ensureTrackedSeeded(seedItems);
  await withDbTransaction(async (client) => {
    await client.query(
      "DELETE FROM tracked_social_posts WHERE id = $1 OR url = $2",
      [entry.id, entry.url]
    );
    await client.query(
      `INSERT INTO tracked_social_posts (
        id, platform, url, author_name, author_handle, title, caption,
        thumbnail, published_at, views, likes, comments, sentiment,
        is_alert, note, source
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
      [
        entry.id,
        entry.platform,
        entry.url,
        entry.authorName,
        entry.authorHandle,
        entry.title,
        entry.caption,
        entry.thumbnail,
        entry.publishedAt,
        entry.views,
        entry.likes,
        entry.comments,
        entry.sentiment,
        entry.isAlert,
        entry.note,
        entry.source,
      ]
    );
  });
  return loadTrackedSocialPosts(seedItems);
}

export async function deleteTrackedSocialPost(
  id: string,
  seedItems: TrackedSocialPost[] = []
): Promise<{ deleted: boolean; items: TrackedSocialPost[] }> {
  await ensureTrackedSeeded(seedItems);
  const del = await queryDb("DELETE FROM tracked_social_posts WHERE id = $1", [id]);
  const deleted = (del.rowCount ?? 0) > 0;
  return { deleted, items: await loadTrackedSocialPosts(seedItems) };
}

interface StoredActivityBaseline {
  followers: Partial<Record<"instagram" | "threads" | "youtube", number>>;
  postLikes: Record<string, number>;
  events: SocialActivityEvent[];
  updatedAt: string;
}

function formatNowWibShort(nowMs: number): string {
  const wib = new Date(nowMs + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16).replace("T", " ");
}

function normalizeBaseline(raw: Partial<StoredActivityBaseline> | null | undefined): StoredActivityBaseline {
  return {
    followers: raw?.followers && typeof raw.followers === "object" ? raw.followers : {},
    postLikes: raw?.postLikes && typeof raw.postLikes === "object" ? raw.postLikes : {},
    events: Array.isArray(raw?.events) ? raw.events : [],
    updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
  };
}

export async function loadSocialActivityEvents(
  platform?: "instagram" | "threads" | "youtube"
): Promise<SocialActivityEvent[]> {
  try {
    const baseline = normalizeBaseline(
      await getKvJson<Partial<StoredActivityBaseline>>(KV_ACTIVITY_BASELINE)
    );
    const list = platform
      ? baseline.events.filter((e) => e.platform === platform)
      : baseline.events;
    return list.slice(0, 45);
  } catch {
    return [];
  }
}

export async function recordPlatformActivityDeltas(input: {
  platform: "instagram" | "threads" | "youtube";
  followersCount: number | null;
  profileUrl: string;
  items: Array<{ id: string; title: string; likes: number; targetUrl: string }>;
}): Promise<SocialActivityEvent[]> {
  const safeProfileUrl =
    sanitizeExternalHttpUrl(input.profileUrl) || "https://www.instagram.com/kantahtangsel/";
  const nowMs = Date.now();
  const nowWib = formatNowWibShort(nowMs);

  return withDbTransaction(async (client) => {
    const res = await client.query<{ value: Partial<StoredActivityBaseline> }>(
      "SELECT value FROM app_kv WHERE key = $1 FOR UPDATE",
      [KV_ACTIVITY_BASELINE]
    );
    const baseline = normalizeBaseline(res.rows[0]?.value);
    const newEvents: SocialActivityEvent[] = [];

    if (typeof input.followersCount === "number" && input.followersCount >= 0) {
      const prevF = baseline.followers[input.platform];
      if (typeof prevF === "number" && input.followersCount > prevF) {
        const delta = input.followersCount - prevF;
        const unitLabel = input.platform === "youtube" ? "Subscriber" : "Pengikut";
        newEvents.push({
          id: `follow:${input.platform}:${nowMs}`,
          kind: "follow",
          platform: input.platform,
          title: `+${delta} ${unitLabel} Baru`,
          detail: `Total kini ${input.followersCount.toLocaleString("id-ID")} ${unitLabel.toLowerCase()}`,
          targetUrl: safeProfileUrl,
          delta,
          totalCount: input.followersCount,
          timestampWib: nowWib,
          createdAtMs: nowMs,
        });
      }
      baseline.followers[input.platform] = input.followersCount;
    }

    for (const item of input.items) {
      if (!item.id || typeof item.likes !== "number" || item.likes < 0) continue;
      const key = `${input.platform}:${item.id}`;
      const prevL = baseline.postLikes[key];
      const safeTarget = sanitizeExternalHttpUrl(item.targetUrl) || safeProfileUrl;
      if (typeof prevL === "number" && item.likes > prevL) {
        const delta = item.likes - prevL;
        newEvents.push({
          id: `like:${key}:${nowMs}`,
          kind: "like",
          platform: input.platform,
          title: `+${delta} Like Baru`,
          detail: item.title || "Postingan media sosial",
          targetUrl: safeTarget,
          delta,
          totalCount: item.likes,
          timestampWib: nowWib,
          createdAtMs: nowMs,
        });
      }
      baseline.postLikes[key] = item.likes;
    }

    const merged = [...newEvents, ...baseline.events]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 60);

    baseline.events = merged;
    baseline.updatedAt = new Date().toISOString();

    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [KV_ACTIVITY_BASELINE, JSON.stringify(baseline)]
    );

    return merged.filter((e) => e.platform === input.platform);
  });
}
