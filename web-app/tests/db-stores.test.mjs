import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";

import { hasDatabaseConfig, getDbPool, ensureDbSchema } from "../src/lib/db.ts";
import {
  AccountValidationError,
  authenticateStoredAccount,
  createAccount,
  deleteAccountById,
  hashPasswordScrypt,
  listPublicAccounts,
  normalizeEmail,
  normalizePhone,
  normalizeUsername,
  updateAccountById,
  verifyPasswordScrypt,
} from "../src/lib/accounts-store.ts";
import {
  addPortalDomain,
  DEFAULT_LOCAL_DOMAINS,
  normalizePortalDomain,
  upsertCrawledNewsItems,
} from "../src/lib/news-store.ts";
import {
  getRepostStorageDirs,
  loadInstagramRuntimeConfig,
  loadOtherChannelsConfig,
  recordPlatformActivityDeltas,
  saveInstagramRuntimeConfig,
  updateOtherChannelsConfig,
} from "../src/lib/social-storage.ts";
import {
  formatDmyDate,
  formatDmyDateTime,
  formatWibClockLabel,
  formatWibDateKey,
  formatWibDateTime,
  formatWibLongDate,
  formatWibMonthKey,
  parseWibTimestampMs,
} from "../src/lib/wib-time.ts";
import { decryptTokenAtRest, encryptTokenAtRest, isEncryptedToken } from "../src/lib/token-crypto.ts";
import { signSessionToken } from "../src/lib/auth.ts";
import { checkRateLimitAsync, getClientIp } from "../src/lib/rate-limit.ts";

function createFakePgPool() {
  const accounts = new Map();
  const news = new Map();
  const domains = new Map();
  const kv = new Map();
  const rateLimits = new Map();
  const queries = [];

  async function runQuery(sql, params = []) {
    queries.push({ sql, params });
    const text = sql.trim();

    if (text.startsWith("BEGIN") || text.startsWith("COMMIT") || text.startsWith("ROLLBACK")) {
      return { rows: [], rowCount: 0 };
    }
    if (text.includes("CREATE TABLE IF NOT EXISTS") || text.includes("CREATE UNLOGGED TABLE IF NOT EXISTS")) {
      return { rows: [], rowCount: 0 };
    }
    if (text.startsWith("SELECT value FROM app_kv")) {
      const val = kv.get(params[0]);
      return { rows: val === undefined ? [] : [{ value: val }], rowCount: val === undefined ? 0 : 1 };
    }
    if (text.startsWith("INSERT INTO app_kv")) {
      const key = params[0];
      const val = params.length > 1 ? JSON.parse(params[1]) : true;
      if (text.includes("ON CONFLICT (key) DO NOTHING") && kv.has(key)) {
        return { rows: [], rowCount: 0 };
      }
      kv.set(key, val);
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("SELECT COUNT(*)::text AS cnt FROM accounts")) {
      return { rows: [{ cnt: String(accounts.size) }], rowCount: 1 };
    }
    if (text.startsWith("INSERT INTO accounts")) {
      const [id, name, username, email, phone, role, password_hash, session_version, created_by] = params;
      for (const acc of accounts.values()) {
        if (username && acc.username && acc.username.toLowerCase() === username.toLowerCase()) {
          const err = new Error("duplicate username");
          err.code = "23505";
          err.constraint = "idx_accounts_username_lower";
          throw err;
        }
        if (email && acc.email === email) {
          const err = new Error("duplicate email");
          err.code = "23505";
          throw err;
        }
      }
      const now = new Date();
      const row = {
        id,
        name,
        username,
        email,
        phone,
        role,
        password_hash,
        session_version,
        created_by,
        created_at: now,
        updated_at: now,
      };
      accounts.set(id, row);
      return { rows: [row], rowCount: 1 };
    }
    if (text.startsWith("SELECT") && text.includes("FROM accounts") && text.includes("WHERE id = $1")) {
      const row = accounts.get(params[0]);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (
      text.startsWith("SELECT") &&
      text.includes("FROM accounts") &&
      (text.includes("WHERE LOWER(username) = $1") || text.includes("WHERE email = $1"))
    ) {
      const key = String(params[0]).replace(/\s+/g, " ").trim().toLowerCase();
      const matched = Array.from(accounts.values()).filter(
        (a) =>
          (a.username && a.username.toLowerCase() === key) ||
          (a.email && a.email.toLowerCase() === key) ||
          (a.name && a.name.replace(/\s+/g, " ").trim().toLowerCase() === key)
      );
      return { rows: matched, rowCount: matched.length };
    }
    if (text.startsWith("SELECT") && text.includes("FROM accounts") && text.includes("ORDER BY created_at DESC")) {
      const rows = Array.from(accounts.values()).sort((a, b) => b.created_at - a.created_at);
      return { rows, rowCount: rows.length };
    }
    if (text.startsWith("UPDATE accounts")) {
      const [id, name, username, email, phone, role, password_hash, session_version] = params;
      const cur = accounts.get(id);
      if (!cur) return { rows: [], rowCount: 0 };
      for (const acc of accounts.values()) {
        if (acc.id !== id && username && acc.username && acc.username.toLowerCase() === username.toLowerCase()) {
          const err = new Error("duplicate username");
          err.code = "23505";
          err.constraint = "idx_accounts_username_lower";
          throw err;
        }
        if (acc.id !== id && email && acc.email === email) {
          const err = new Error("duplicate email");
          err.code = "23505";
          throw err;
        }
      }
      const updated = {
        ...cur,
        name,
        username,
        email,
        phone,
        role,
        password_hash,
        session_version,
        updated_at: new Date(),
      };
      accounts.set(id, updated);
      return { rows: [updated], rowCount: 1 };
    }
    if (text.startsWith("DELETE FROM accounts")) {
      const deleted = accounts.delete(params[0]);
      return { rows: [], rowCount: deleted ? 1 : 0 };
    }
    if (text.startsWith("SELECT COUNT(*)::text AS cnt FROM news_items")) {
      return { rows: [{ cnt: String(news.size) }], rowCount: 1 };
    }
    if (text.startsWith("SELECT COUNT(*)::text AS cnt FROM portal_domains")) {
      return { rows: [{ cnt: String(domains.size) }], rowCount: 1 };
    }
    if (text.startsWith("INSERT INTO portal_domains")) {
      const domain = params[0];
      if (!domains.has(domain)) {
        domains.set(domain, { domain });
      }
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("SELECT domain FROM portal_domains")) {
      return { rows: Array.from(domains.values()), rowCount: domains.size };
    }
    if (text.startsWith("SELECT id, source_url, title FROM news_items")) {
      return { rows: Array.from(news.values()), rowCount: news.size };
    }
    if (text.startsWith("INSERT INTO news_items")) {
      const [id, title, summary, source_name, source_url, platform, media_scope, sentiment, severity, published_at, detected_at, likes, shares, comments, statusOrNote, maybeNote] = params;
      const status = text.includes("'active'") ? "active" : statusOrNote;
      const follow_up_note = text.includes("'active'") ? statusOrNote : maybeNote;
      if (!news.has(id)) {
        news.set(id, {
          id,
          title,
          summary,
          source_name,
          source_url,
          platform,
          media_scope,
          sentiment,
          severity,
          published_at,
          detected_at,
          likes,
          shares,
          comments,
          status,
          follow_up_note,
        });
      }
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("UPDATE news_items")) {
      const [id, title, summary, sentiment, severity, follow_up_note] = params;
      const cur = news.get(id);
      if (!cur) return { rows: [], rowCount: 0 };
      news.set(id, { ...cur, title, summary, sentiment, severity, follow_up_note });
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("INSERT INTO rate_limits")) {
      const [key, windowMs] = params;
      const nowMs = Date.now();
      const cur = rateLimits.get(key);
      const expired = !cur || cur.resetAt <= nowMs;
      const count = expired ? 1 : cur.count + 1;
      const resetAt = expired ? nowMs + Number(windowMs) : cur.resetAt;
      rateLimits.set(key, { count, resetAt });
      const retry_after = Math.max(1, Math.ceil((resetAt - nowMs) / 1000));
      return { rows: [{ count, retry_after }], rowCount: 1 };
    }
    if (text.startsWith("DELETE FROM rate_limits")) {
      const nowMs = Date.now();
      for (const [k, v] of rateLimits.entries()) {
        if (v.resetAt <= nowMs) rateLimits.delete(k);
      }
      return { rows: [], rowCount: 0 };
    }
    throw new Error(`Unhandled SQL in fake pg pool: ${text}`);
  }

  return {
    accounts,
    news,
    domains,
    kv,
    rateLimits,
    queries,
    async query(sql, params) {
      return runQuery(sql, params);
    },
    async connect() {
      return {
        query: runQuery,
        release() {},
      };
    },
  };
}

test("db config and schema initialization recovery", async () => {
  delete process.env.DATABASE_URL;
  assert.equal(hasDatabaseConfig(), false);
  assert.throws(() => getDbPool(), /DATABASE_URL belum dikonfigurasi/);

  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";
  assert.equal(hasDatabaseConfig(), true);

  let attempt = 0;
  globalThis.__ccPgPool = {
    async query() {
      attempt += 1;
      if (attempt === 1) throw new Error("db booting");
      return { rows: [], rowCount: 0 };
    },
  };
  globalThis.__ccSchemaReady = undefined;

  await assert.rejects(() => ensureDbSchema(), /db booting/);
  await ensureDbSchema();
  assert.equal(attempt, 2);
});

test("accounts-store PostgreSQL CRUD, scrypt, and sessionVersion rotation", async () => {
  const pool = createFakePgPool();
  globalThis.__ccPgPool = pool;
  globalThis.__ccSchemaReady = Promise.resolve();
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";

  const hash = await hashPasswordScrypt("SandiKuat123!");
  assert.equal(await verifyPasswordScrypt("SandiKuat123!", hash), true);
  assert.equal(await verifyPasswordScrypt("Salah!", hash), false);
  assert.equal(normalizeEmail("  Budi@Kantah.go.id "), "budi@kantah.go.id");
  assert.equal(normalizePhone("0812-3456-7890"), "081234567890");

  const created = await createAccount({
    name: "Budi Santoso",
    email: "budi@kantah.go.id",
    phone: "081234567890",
    password: "PasswordAman123",
    role: "operator",
    createdBy: "admin",
  });
  assert.equal(created.role, "operator");

  await assert.rejects(
    () =>
      createAccount({
        name: "Budi Lain",
        email: "budi@kantah.go.id",
        phone: "081234567891",
        password: "PasswordAman123",
        createdBy: "admin",
      }),
    (err) => err instanceof AccountValidationError && err.status === 409
  );

  const auth1 = await authenticateStoredAccount({
    email: "budi@kantah.go.id",
    password: "PasswordAman123",
  });
  assert.ok(auth1);
  const authByLegacyName = await authenticateStoredAccount({
    username: "  Budi   Santoso ",
    password: "PasswordAman123",
  });
  assert.ok(authByLegacyName);
  assert.equal(authByLegacyName.account.id, created.id);
  const oldSv = auth1.sessionVersion;

  const updated = await updateAccountById(created.id, { role: "admin" });
  assert.equal(updated?.role, "admin");
  const storedAfter = pool.accounts.get(created.id);
  assert.notEqual(storedAfter.session_version, oldSv);

  const list = await listPublicAccounts();
  assert.equal(list.length, 1);
  assert.equal("passwordHash" in list[0], false);

  assert.equal(normalizeUsername("  @Budi.Humas "), "budi.humas");
  const userOnly = await createAccount({
    name: "Sari Humas",
    username: "@Sari_Humas",
    phone: "081299988877",
    password: "PasswordAman123",
    role: "operator",
    createdBy: "admin",
  });
  assert.equal(userOnly.username, "sari_humas");
  assert.equal(userOnly.email, "");
  const authByUsername = await authenticateStoredAccount({
    username: "sari_humas",
    password: "PasswordAman123",
  });
  assert.ok(authByUsername);
  assert.equal(authByUsername.account.username, "sari_humas");
  assert.equal(await deleteAccountById(userOnly.id), true);

  assert.equal(await deleteAccountById(created.id), true);
  assert.equal(await deleteAccountById(created.id), false);
});

test("news-store seeding, crawl upsert preservation, and portal domain checks", async () => {
  const pool = createFakePgPool();
  globalThis.__ccPgPool = pool;
  globalThis.__ccSchemaReady = Promise.resolve();
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";

  assert.equal(normalizePortalDomain("https://www.TangselPos.id/berita/123"), "tangselpos.id");
  assert.equal(normalizePortalDomain("invalid domain"), null);

  const resAdd = await addPortalDomain("https://www.portalbaru.id/");
  assert.equal(resAdd.status, "added");
  assert.equal(resAdd.domains.length, DEFAULT_LOCAL_DOMAINS.length + 1);

  const resDup = await addPortalDomain("portalbaru.id");
  assert.equal(resDup.status, "duplicate");

  // Seed manually + verify resolved status survives crawl upsert
  pool.kv.set("news_seeded", true);
  pool.news.set("crawled-abc", {
    id: "crawled-abc",
    title: "Berita Sengketa",
    summary: "Ringkasan lama",
    source_name: "TangselPos",
    source_url: "https://tangselpos.id/berita-1",
    platform: "Portal Berita",
    media_scope: "lokal",
    sentiment: "negatif",
    severity: "sedang",
    published_at: "2026-11-28 10:00",
    detected_at: "2026-11-28 10:00",
    likes: 0,
    shares: 0,
    comments: 0,
    status: "resolved",
    follow_up_note: null,
  });

  await upsertCrawledNewsItems([
    {
      id: "crawled-abc",
      title: "Berita Sengketa Updated",
      summary: "Ringkasan baru",
      sourceName: "TangselPos",
      sourceUrl: "https://tangselpos.id/berita-1",
      platform: "Portal Berita",
      mediaScope: "lokal",
      sentiment: "negatif",
      severity: "tinggi",
      publishedAt: "2026-11-28 10:00",
      detectedAt: "2026-11-28 10:00",
      metrics: { likes: 0, shares: 0, comments: 0 },
      status: "active",
    },
  ]);

  const savedRow = pool.news.get("crawled-abc");
  assert.equal(savedRow.status, "resolved");
  assert.equal(savedRow.severity, "tinggi");
});

test("social-storage repost directory resolution and delta tracking", async () => {
  const pool = createFakePgPool();
  globalThis.__ccPgPool = pool;
  globalThis.__ccSchemaReady = Promise.resolve();
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";

  process.env.REPOST_STORAGE_DIR = "/tmp/custom-repost-dir";
  assert.equal(
    getRepostStorageDirs().storageDir,
    path.resolve("/tmp/custom-repost-dir")
  );
  delete process.env.REPOST_STORAGE_DIR;

  const first = await recordPlatformActivityDeltas({
    platform: "instagram",
    followersCount: 1000,
    profileUrl: "https://www.instagram.com/kantahtangsel/",
    items: [{ id: "post1", title: "Post 1", likes: 50, targetUrl: "https://www.instagram.com/p/abc/" }],
  });
  assert.equal(first.length, 0);

  const second = await recordPlatformActivityDeltas({
    platform: "instagram",
    followersCount: 1007,
    profileUrl: "https://www.instagram.com/kantahtangsel/",
    items: [{ id: "post1", title: "Post 1", likes: 54, targetUrl: "https://www.instagram.com/p/abc/" }],
  });
  assert.equal(second.length, 2);
  assert.equal(second.some((e) => e.kind === "follow" && e.delta === 7), true);
  assert.equal(second.some((e) => e.kind === "like" && e.delta === 4), true);
});

test("wib-time formats and parses UTC+7 dates consistently across midnight", () => {
  const utcLateNight = Date.parse("2026-11-28T22:30:00.000Z");
  assert.equal(formatWibDateKey(utcLateNight), "2026-11-29");
  assert.equal(formatWibMonthKey(utcLateNight), "2026-11");
  assert.equal(formatWibDateTime("2026-11-28T22:30:00.000Z"), "2026-11-29 05:30");
  assert.equal(formatWibDateTime("2026-11-29 05:30"), "2026-11-29 05:30");
  assert.equal(parseWibTimestampMs("2026-11-29 05:30"), utcLateNight);
  assert.equal(formatDmyDate("2026-11-28T22:30:00.000Z"), "29/11/2026");
  assert.equal(formatDmyDate("2026-11-29 05:30"), "29/11/2026");
  assert.equal(formatDmyDate("2 bulan lalu"), "2 bulan lalu");
  assert.equal(formatDmyDateTime("2026-11-28T22:30:00.000Z"), "29/11/2026 05:30");
  assert.equal(formatDmyDateTime("2026-11-29 05:30"), "29/11/2026 05:30");
  assert.equal(formatDmyDateTime("2026-11-29"), "29/11/2026");
  assert.equal(formatDmyDateTime("2 bulan lalu"), "2 bulan lalu");
  assert.equal(formatWibLongDate(new Date(utcLateNight)), "29/11/2026");
  assert.equal(formatWibClockLabel(new Date(utcLateNight)), "29/11/2026 05:30");
});

test("token-crypto encrypts API tokens at-rest in PostgreSQL and preserves roundtrip", async () => {
  const pool = createFakePgPool();
  globalThis.__ccPgPool = pool;
  globalThis.__ccSchemaReady = Promise.resolve();
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";
  process.env.TOKEN_ENCRYPTION_KEY = "super-secret-token-encryption-key-2026";

  const cipher = encryptTokenAtRest("EAAG_secret_meta_token");
  assert.equal(isEncryptedToken(cipher), true);
  assert.equal(cipher.includes("EAAG_secret_meta_token"), false);
  assert.equal(encryptTokenAtRest(cipher), cipher);
  assert.equal(decryptTokenAtRest(cipher), "EAAG_secret_meta_token");
  assert.equal(decryptTokenAtRest("enc:v1:invalid.payload.data"), undefined);
  assert.equal(decryptTokenAtRest("legacy_plaintext_token"), "legacy_plaintext_token");

  await saveInstagramRuntimeConfig({ token: "IGQWRP_token_baru", igAccountId: "17841401972636003" });
  const storedIg = pool.kv.get("instagram_runtime_config");
  assert.equal(isEncryptedToken(storedIg.token), true);
  assert.equal(storedIg.token.includes("IGQWRP_token_baru"), false);
  assert.equal((await loadInstagramRuntimeConfig())?.token, "IGQWRP_token_baru");

  await updateOtherChannelsConfig({ threadsToken: "TH_tok_123", fbPageToken: "FB_tok_456" });
  const storedOther = pool.kv.get("other_channels_config");
  assert.equal(isEncryptedToken(storedOther.threadsToken), true);
  assert.equal(isEncryptedToken(storedOther.fbPageToken), true);
  const loadedOther = await loadOtherChannelsConfig();
  assert.equal(loadedOther?.threadsToken, "TH_tok_123");
  assert.equal(loadedOther?.fbPageToken, "FB_tok_456");

  delete process.env.TOKEN_ENCRYPTION_KEY;
});

test("rate-limit isolates LAN sessions via signed cookies and uses PostgreSQL store with fallback", async () => {
  const pool = createFakePgPool();
  globalThis.__ccPgPool = pool;
  globalThis.__ccSchemaReady = Promise.resolve();
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";
  process.env.AUTH_SESSION_SECRET = "test-session-secret-minimum-32-chars!!";
  delete process.env.TRUST_PROXY_HEADERS;

  const cookieToken = await signSessionToken("operator", process.env.AUTH_SESSION_SECRET, {
    uid: "usr_intranet_42",
  });
  const authedReq = new Request("http://192.168.1.50:3000/api/crawl", {
    headers: { cookie: `cc_session=${cookieToken}` },
  });
  assert.equal(getClientIp(authedReq), "sess:usr_intranet_42");

  const tamperedReq = new Request("http://192.168.1.50:3000/api/crawl", {
    headers: { cookie: `cc_session=${cookieToken}tampered` },
  });
  assert.equal(getClientIp(tamperedReq), "direct-client");

  process.env.TRUST_PROXY_HEADERS = "1";
  const proxyReq = new Request("https://command.example.go.id/api/crawl", {
    headers: { "cf-connecting-ip": "203.0.113.10" },
  });
  assert.equal(getClientIp(proxyReq), "203.0.113.10");
  delete process.env.TRUST_PROXY_HEADERS;

  const r1 = await checkRateLimitAsync("rl-test", "sess:usr_intranet_42", 2, 60_000);
  const r2 = await checkRateLimitAsync("rl-test", "sess:usr_intranet_42", 2, 60_000);
  const r3 = await checkRateLimitAsync("rl-test", "sess:usr_intranet_42", 2, 60_000);
  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);

  // Graceful fallback to in-memory limiter if DB throws
  globalThis.__ccPgPool = {
    async query() {
      throw new Error("db temporary disconnect");
    },
  };
  const fallbackRes = await checkRateLimitAsync("rl-fallback", "sess:usr_intranet_42", 2, 60_000);
  assert.equal(fallbackRes.allowed, true);
});
