import { getKvJson, queryDb, setKvJson, toSqlContainsPattern, withDbTransaction } from "@/lib/db";
import {
  DEFAULT_LOCAL_DOMAINS,
  DOMAIN_REGEX,
  isNewsPublishedInAllowedRange,
  MAX_CUSTOM_DOMAINS,
} from "@/lib/news-classification";
import { normalizeKaswilOverride } from "@/lib/kaswil-classification";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import {
  INITIAL_NEWS_DATA,
  type KaswilOverrideValue,
  type MediaScopeType,
  type NewsItem,
  type PlatformType,
  type SentimentSourceType,
  type SentimentType,
  type SeverityType,
} from "@/types/news";

export { DEFAULT_LOCAL_DOMAINS, DOMAIN_REGEX, MAX_CUSTOM_DOMAINS };

interface NewsRow {
  id: string;
  title: string;
  summary: string;
  source_name: string;
  source_url: string;
  platform: PlatformType;
  media_scope: MediaScopeType;
  sentiment: SentimentType;
  severity: SeverityType;
  published_at: string;
  detected_at: string;
  likes: number;
  shares: number;
  comments: number;
  status: "active" | "resolved" | "dismissed";
  follow_up_note: string | null;
  kaswil_override: string | null;
  ai_kaswil?: string | null;
  sentiment_source?: SentimentSourceType | null;
  ai_reason?: string | null;
}

function rowToNewsItem(row: NewsRow): NewsItem {
  const kaswilOverride = normalizeKaswilOverride(row.kaswil_override);
  const aiKaswil = normalizeKaswilOverride(row.ai_kaswil);
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    sourceName: row.source_name,
    sourceUrl: row.source_url,
    platform: row.platform,
    mediaScope: row.media_scope,
    sentiment: row.sentiment,
    severity: row.severity,
    publishedAt: row.published_at,
    detectedAt: row.detected_at,
    metrics: {
      likes: Number(row.likes || 0),
      shares: Number(row.shares || 0),
      comments: Number(row.comments || 0),
    },
    status: row.status,
    ...(row.follow_up_note ? { followUpNote: row.follow_up_note } : {}),
    ...(kaswilOverride ? { kaswilOverride } : {}),
    ...(aiKaswil ? { aiKaswil } : {}),
    ...(row.sentiment_source ? { sentimentSource: row.sentiment_source } : {}),
    ...(row.ai_reason ? { aiReason: row.ai_reason } : {}),
  };
}

let seedPromise: Promise<void> | null = null;

async function ensureNewsAndDomainsSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const [newsSeeded, domainsSeeded] = await Promise.all([
        getKvJson<boolean>("news_seeded"),
        getKvJson<boolean>("domains_seeded"),
      ]);
      if (newsSeeded && domainsSeeded) return;

      await withDbTransaction(async (client) => {
        if (!newsSeeded) {
          const existingCount = await client.query<{ cnt: string }>(
            "SELECT COUNT(*)::text AS cnt FROM news_items"
          );
          if (Number(existingCount.rows[0]?.cnt || 0) === 0) {
            for (const item of INITIAL_NEWS_DATA) {
              await client.query(
                `INSERT INTO news_items (
                  id, title, summary, source_name, source_url, platform, media_scope,
                  sentiment, severity, published_at, detected_at, likes, shares, comments,
                  status, follow_up_note
                ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
                ON CONFLICT (id) DO NOTHING`,
                [
                  item.id,
                  item.title,
                  item.summary,
                  item.sourceName,
                  item.sourceUrl,
                  item.platform,
                  item.mediaScope || "lokal",
                  item.sentiment,
                  item.severity,
                  item.publishedAt,
                  item.detectedAt,
                  item.metrics.likes,
                  item.metrics.shares,
                  item.metrics.comments,
                  item.status,
                  item.followUpNote || null,
                ]
              );
            }
          }
          await client.query(
            `INSERT INTO app_kv (key, value, updated_at)
             VALUES ('news_seeded', 'true'::jsonb, NOW())
             ON CONFLICT (key) DO NOTHING`
          );
        }

        if (!domainsSeeded) {
          const existingDomains = await client.query<{ cnt: string }>(
            "SELECT COUNT(*)::text AS cnt FROM portal_domains"
          );
          if (Number(existingDomains.rows[0]?.cnt || 0) === 0) {
            for (const domain of DEFAULT_LOCAL_DOMAINS) {
              await client.query(
                `INSERT INTO portal_domains (domain, is_default)
                 VALUES ($1, TRUE)
                 ON CONFLICT (domain) DO NOTHING`,
                [domain]
              );
            }
          }
          await client.query(
            `INSERT INTO app_kv (key, value, updated_at)
             VALUES ('domains_seeded', 'true'::jsonb, NOW())
             ON CONFLICT (key) DO NOTHING`
          );
        }
      });
    })().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  await seedPromise;
}

export function normalizePortalDomain(raw: string): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
  if (cleaned.length < 3 || cleaned.length > 120 || !DOMAIN_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export async function listNewsItems(): Promise<NewsItem[]> {
  await ensureNewsAndDomainsSeeded();
  const res = await queryDb<NewsRow>(
    `SELECT id, title, summary, source_name, source_url, platform, media_scope,
            sentiment, severity, published_at, detected_at, likes, shares, comments,
            status, follow_up_note, kaswil_override, ai_kaswil, sentiment_source, ai_reason
     FROM news_items
     WHERE published_at >= '2026-01-01'
     ORDER BY published_at DESC, created_at DESC`
  );
  return res.rows.map(rowToNewsItem);
}

/** Cari arsip berita memakai indeks Full-Text Search bahasa Indonesia (`idx_news_items_fts`). */
export async function searchNewsItems(options: {
  sentiment?: SentimentType;
  query?: string;
  limit?: number;
} = {}): Promise<NewsItem[]> {
  await ensureNewsAndDomainsSeeded();
  const clauses: string[] = ["published_at >= '2026-01-01'"];
  const params: unknown[] = [];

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
      `(to_tsvector('indonesian', title || ' ' || summary) @@ plainto_tsquery('indonesian', ${ftsParam}) OR source_name ILIKE ${likeParam} ESCAPE '\\')`
    );
  }

  const limit = Math.max(1, Math.min(200, Math.round(options.limit || 50)));
  params.push(limit);

  const res = await queryDb<NewsRow>(
    `SELECT id, title, summary, source_name, source_url, platform, media_scope,
            sentiment, severity, published_at, detected_at, likes, shares, comments,
            status, follow_up_note, kaswil_override, ai_kaswil, sentiment_source, ai_reason
     FROM news_items
     WHERE ${clauses.join(" AND ")}
     ORDER BY published_at DESC, created_at DESC
     LIMIT $${params.length}`,
    params
  );
  return res.rows.map(rowToNewsItem);
}

export async function listPortalDomains(): Promise<string[]> {
  await ensureNewsAndDomainsSeeded();
  const res = await queryDb<{ domain: string }>(
    "SELECT domain FROM portal_domains ORDER BY created_at ASC, domain ASC"
  );
  return res.rows.map((r) => r.domain);
}

export async function addManualNewsItem(item: NewsItem): Promise<NewsItem> {
  await ensureNewsAndDomainsSeeded();
  const safeUrl = sanitizeExternalHttpUrl(item.sourceUrl) || "https://kantahtangsel.atrbpn.go.id";
  const res = await queryDb<NewsRow>(
    `INSERT INTO news_items (
      id, title, summary, source_name, source_url, platform, media_scope,
      sentiment, severity, published_at, detected_at, likes, shares, comments,
      status, follow_up_note, kaswil_override, sentiment_source
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,'manual')
    RETURNING id, title, summary, source_name, source_url, platform, media_scope,
              sentiment, severity, published_at, detected_at, likes, shares, comments,
              status, follow_up_note, kaswil_override, ai_kaswil, sentiment_source, ai_reason`,
    [
      item.id,
      item.title,
      item.summary,
      item.sourceName,
      safeUrl,
      item.platform,
      item.mediaScope || "lokal",
      item.sentiment,
      item.severity,
      item.publishedAt,
      item.detectedAt,
      item.metrics.likes,
      item.metrics.shares,
      item.metrics.comments,
      item.status,
      item.followUpNote || null,
      normalizeKaswilOverride(item.kaswilOverride) || null,
    ]
  );
  return rowToNewsItem(res.rows[0]);
}

export async function upsertCrawledNewsItems(items: NewsItem[]): Promise<void> {
  if (items.length === 0) return;
  await ensureNewsAndDomainsSeeded();

  await withDbTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      source_url: string;
      title: string;
    }>("SELECT id, source_url, title FROM news_items");

    const byId = new Set<string>();
    const byUrl = new Map<string, string>();
    const byTitle = new Map<string, string>();

    for (const row of existingRes.rows) {
      byId.add(row.id);
      byUrl.set(row.source_url.trim().toLowerCase().replace(/\/+$/, ""), row.id);
      byTitle.set(row.title.trim().toLowerCase(), row.id);
    }

    for (const item of items) {
      if (!isNewsPublishedInAllowedRange(item.publishedAt)) {
        continue;
      }
      const normUrl = item.sourceUrl.trim().toLowerCase().replace(/\/+$/, "");
      const normTitle = item.title.trim().toLowerCase();
      const matchedId =
        (byId.has(item.id) ? item.id : undefined) ||
        byUrl.get(normUrl) ||
        byTitle.get(normTitle);

      if (matchedId) {
        if (matchedId.startsWith("crawled-")) {
          await client.query(
            `UPDATE news_items
             SET title = $2,
                 summary = $3,
                 sentiment = CASE WHEN sentiment_source IN ('ai', 'manual') THEN sentiment ELSE $4 END,
                 severity = CASE WHEN sentiment_source IN ('ai', 'manual') THEN severity ELSE $5 END,
                 follow_up_note = CASE WHEN sentiment_source IN ('ai', 'manual') THEN follow_up_note ELSE $6 END,
                 updated_at = NOW()
             WHERE id = $1`,
            [
              matchedId,
              item.title,
              item.summary,
              item.sentiment,
              item.severity,
              item.followUpNote || null,
            ]
          );
        }
        continue;
      }

      await client.query(
        `INSERT INTO news_items (
          id, title, summary, source_name, source_url, platform, media_scope,
          sentiment, severity, published_at, detected_at, likes, shares, comments,
          status, follow_up_note, sentiment_source
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'active',$15,'rule')
        ON CONFLICT (id) DO NOTHING`,
        [
          item.id,
          item.title,
          item.summary,
          item.sourceName,
          item.sourceUrl,
          item.platform,
          item.mediaScope || "lokal",
          item.sentiment,
          item.severity,
          item.publishedAt,
          item.detectedAt,
          item.metrics.likes,
          item.metrics.shares,
          item.metrics.comments,
          item.followUpNote || null,
        ]
      );

      byId.add(item.id);
      byUrl.set(normUrl, item.id);
      byTitle.set(normTitle, item.id);
    }
  });
}

export async function updateNewsStatus(
  id: string,
  status: "active" | "resolved" | "dismissed"
): Promise<boolean> {
  await ensureNewsAndDomainsSeeded();
  const res = await queryDb(
    "UPDATE news_items SET status = $2, updated_at = NOW() WHERE id = $1",
    [id, status]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function updateNewsKaswilOverride(
  id: string,
  kaswilOverride: KaswilOverrideValue | null
): Promise<boolean> {
  await ensureNewsAndDomainsSeeded();
  const normalized = kaswilOverride ? normalizeKaswilOverride(kaswilOverride) : null;
  const res = await queryDb(
    "UPDATE news_items SET kaswil_override = $2, updated_at = NOW() WHERE id = $1",
    [id, normalized]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function deleteNewsItem(id: string): Promise<boolean> {
  await ensureNewsAndDomainsSeeded();
  const res = await queryDb("DELETE FROM news_items WHERE id = $1", [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function resetNewsItemsToInitial(): Promise<NewsItem[]> {
  await ensureNewsAndDomainsSeeded();
  await withDbTransaction(async (client) => {
    await client.query("DELETE FROM news_items");
    for (const item of INITIAL_NEWS_DATA) {
      await client.query(
        `INSERT INTO news_items (
          id, title, summary, source_name, source_url, platform, media_scope,
          sentiment, severity, published_at, detected_at, likes, shares, comments,
          status, follow_up_note
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          item.id,
          item.title,
          item.summary,
          item.sourceName,
          item.sourceUrl,
          item.platform,
          item.mediaScope || "lokal",
          item.sentiment,
          item.severity,
          item.publishedAt,
          item.detectedAt,
          item.metrics.likes,
          item.metrics.shares,
          item.metrics.comments,
          item.status,
          item.followUpNote || null,
        ]
      );
    }
  });
  await setKvJson("news_seeded", true);
  return listNewsItems();
}

export async function addPortalDomain(
  rawDomain: string
): Promise<{ status: "added" | "duplicate" | "invalid" | "limit"; domains: string[] }> {
  const domain = normalizePortalDomain(rawDomain);
  if (!domain) {
    return { status: "invalid", domains: await listPortalDomains() };
  }

  await ensureNewsAndDomainsSeeded();
  const result = await withDbTransaction(async (client) => {
    const existing = await client.query<{ domain: string }>(
      "SELECT domain FROM portal_domains ORDER BY created_at ASC, domain ASC"
    );
    const current = existing.rows.map((r) => r.domain);
    if (current.includes(domain)) {
      return { status: "duplicate" as const, domains: current };
    }
    if (current.length >= MAX_CUSTOM_DOMAINS) {
      return { status: "limit" as const, domains: current };
    }
    await client.query(
      "INSERT INTO portal_domains (domain, is_default) VALUES ($1, FALSE)",
      [domain]
    );
    return { status: "added" as const, domains: [...current, domain] };
  });

  return result;
}

export async function removePortalDomain(domain: string): Promise<string[]> {
  await ensureNewsAndDomainsSeeded();
  const normalized = normalizePortalDomain(domain) || domain.trim().toLowerCase();
  await queryDb("DELETE FROM portal_domains WHERE domain = $1", [normalized]);
  return listPortalDomains();
}
