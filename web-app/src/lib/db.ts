import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";

const globalForDb = globalThis as unknown as {
  __ccPgPool?: Pool;
  __ccSchemaReady?: Promise<void>;
};

export function hasDatabaseConfig(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getDbPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL belum dikonfigurasi. Atur koneksi PostgreSQL di .env.local atau environment container."
    );
  }

  if (!globalForDb.__ccPgPool) {
    globalForDb.__ccPgPool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX || 10),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });
  }
  return globalForDb.__ccPgPool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  username TEXT,
  email TEXT UNIQUE,
  phone TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'operator', 'viewer')),
  password_hash TEXT NOT NULL,
  session_version TEXT NOT NULL,
  created_by TEXT NOT NULL CHECK (created_by IN ('self-register', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS username TEXT;
ALTER TABLE accounts ALTER COLUMN email DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_username_lower
  ON accounts (LOWER(username))
  WHERE username IS NOT NULL AND username <> '';

CREATE TABLE IF NOT EXISTS news_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  source_name TEXT NOT NULL,
  source_url TEXT NOT NULL,
  platform TEXT NOT NULL,
  media_scope TEXT NOT NULL DEFAULT 'lokal',
  sentiment TEXT NOT NULL CHECK (sentiment IN ('negatif', 'netral', 'positif')),
  severity TEXT NOT NULL CHECK (severity IN ('tinggi', 'sedang', 'rendah', 'none')),
  published_at TEXT NOT NULL,
  detected_at TEXT NOT NULL,
  likes INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'dismissed')),
  follow_up_note TEXT,
  kaswil_override TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE news_items ADD COLUMN IF NOT EXISTS kaswil_override TEXT;

CREATE INDEX IF NOT EXISTS idx_news_items_status_pub ON news_items (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_items_source_url ON news_items (LOWER(source_url));

CREATE TABLE IF NOT EXISTS portal_domains (
  domain TEXT PRIMARY KEY,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tracked_social_posts (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  author_name TEXT NOT NULL,
  author_handle TEXT NOT NULL,
  title TEXT NOT NULL,
  caption TEXT NOT NULL,
  thumbnail TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  sentiment TEXT NOT NULL,
  is_alert BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS repost_drafts (
  shortcode TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  twitter_draft TEXT NOT NULL DEFAULT '',
  threads_draft TEXT NOT NULL DEFAULT '',
  media_url TEXT NOT NULL DEFAULT '',
  is_video BOOLEAN NOT NULL DEFAULT FALSE,
  type TEXT NOT NULL DEFAULT 'photo',
  local_file_path TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  file_size INTEGER NOT NULL DEFAULT 0,
  local_thumb_path TEXT NOT NULL DEFAULT '',
  has_thumbnail BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS app_kv (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNLOGGED TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_reset_at ON rate_limits (reset_at);

CREATE TABLE IF NOT EXISTS social_mentions (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL CHECK (platform IN ('youtube', 'instagram', 'threads', 'facebook', 'tiktok', 'twitter')),
  item_kind TEXT NOT NULL CHECK (item_kind IN ('post', 'comment', 'reply', 'mention', 'search_hit')),
  external_id TEXT NOT NULL,
  parent_external_id TEXT NOT NULL DEFAULT '',
  author_name TEXT NOT NULL DEFAULT '',
  author_handle TEXT NOT NULL DEFAULT '',
  reply_to_handle TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at TEXT NOT NULL,
  source_type TEXT NOT NULL DEFAULT 'official' CHECK (source_type IN ('official', 'public', 'manual')),
  sentiment TEXT NOT NULL CHECK (sentiment IN ('negatif', 'netral', 'positif')),
  severity TEXT NOT NULL CHECK (severity IN ('tinggi', 'sedang', 'rendah', 'none')),
  is_alert BOOLEAN NOT NULL DEFAULT FALSE,
  likes INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  kaswil_override TEXT,
  first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_mentions_pub ON social_mentions (published_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_mentions_plat_kind ON social_mentions (platform, item_kind, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_social_mentions_author ON social_mentions (LOWER(author_handle)) WHERE author_handle <> '';
CREATE INDEX IF NOT EXISTS idx_social_mentions_parent ON social_mentions (platform, parent_external_id) WHERE parent_external_id <> '';
CREATE INDEX IF NOT EXISTS idx_social_mentions_fts ON social_mentions USING GIN (to_tsvector('indonesian', COALESCE(author_handle, '') || ' ' || text));
CREATE INDEX IF NOT EXISTS idx_news_items_fts ON news_items USING GIN (to_tsvector('indonesian', title || ' ' || summary));

ALTER TABLE news_items ADD COLUMN IF NOT EXISTS sentiment_source TEXT NOT NULL DEFAULT 'rule';
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS ai_reason TEXT;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS ai_scored_at TIMESTAMPTZ;
ALTER TABLE news_items ADD COLUMN IF NOT EXISTS ai_kaswil TEXT;

ALTER TABLE social_mentions ADD COLUMN IF NOT EXISTS sentiment_source TEXT NOT NULL DEFAULT 'rule';
ALTER TABLE social_mentions ADD COLUMN IF NOT EXISTS ai_reason TEXT;
ALTER TABLE social_mentions ADD COLUMN IF NOT EXISTS ai_scored_at TIMESTAMPTZ;
ALTER TABLE social_mentions ADD COLUMN IF NOT EXISTS ai_kaswil TEXT;

CREATE INDEX IF NOT EXISTS idx_news_items_ai_queue ON news_items (published_at DESC) WHERE (ai_scored_at IS NULL OR ai_kaswil IS NULL) AND sentiment_source <> 'manual';
CREATE INDEX IF NOT EXISTS idx_social_mentions_ai_queue ON social_mentions (published_at DESC) WHERE (ai_scored_at IS NULL OR ai_kaswil IS NULL) AND sentiment_source <> 'manual';
`;

export async function ensureDbSchema(): Promise<void> {
  if (!globalForDb.__ccSchemaReady) {
    const pool = getDbPool();
    globalForDb.__ccSchemaReady = pool
      .query(SCHEMA_SQL)
      .then(() => undefined)
      .catch((err) => {
        globalForDb.__ccSchemaReady = undefined;
        throw err;
      });
  }
  await globalForDb.__ccSchemaReady;
}

export async function queryDb<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  await ensureDbSchema();
  return getDbPool().query<T>(text, params);
}

export async function withDbTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  await ensureDbSchema();
  const client = await getDbPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function getKvJson<T>(key: string): Promise<T | null> {
  const res = await queryDb<{ value: T }>(
    "SELECT value FROM app_kv WHERE key = $1",
    [key]
  );
  return res.rows[0]?.value ?? null;
}

export async function setKvJson(key: string, value: unknown): Promise<void> {
  await queryDb(
    `INSERT INTO app_kv (key, value, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
}

export function toSqlContainsPattern(raw: string): string {
  return `%${raw.trim().replace(/[%_\\]/g, "\\$&")}%`;
}

export async function deleteKvKey(key: string): Promise<void> {
  await queryDb("DELETE FROM app_kv WHERE key = $1", [key]);
}
