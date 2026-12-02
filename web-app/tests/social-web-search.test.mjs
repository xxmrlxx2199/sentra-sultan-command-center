import test from "node:test";
import assert from "node:assert/strict";

import {
  clearSocialSearchConfig,
  detectSocialSearchHostPlatform,
  extractSocialAuthorHandle,
  getEffectiveSocialSearchConfig,
  getSocialSearchStatus,
  parseSearchProviderItems,
  parseSearchResultDateWib,
  sanitizeGoogleCseId,
  sanitizeSearchProvider,
  saveSocialSearchConfig,
  syncPublicSocialWebSearch,
} from "../src/lib/social-web-search.ts";

test("social-web-search parses providers, detects social hosts safely, and filters BPN Tangsel hits", () => {
  assert.equal(sanitizeSearchProvider("brave"), "brave");
  assert.equal(sanitizeSearchProvider("google_cse"), "google_cse");
  assert.equal(sanitizeSearchProvider("invalid"), "serper");

  assert.equal(sanitizeGoogleCseId("a1b2c3d4:xyz_99"), "a1b2c3d4:xyz_99");
  assert.equal(sanitizeGoogleCseId("bad cx with space"), "");

  assert.equal(
    detectSocialSearchHostPlatform("https://www.threads.com/@warga_tangsel/post/C123abc"),
    "threads"
  );
  assert.equal(
    detectSocialSearchHostPlatform("https://threads.net/@warga/post/C999"),
    "threads"
  );
  assert.equal(detectSocialSearchHostPlatform("https://x.com/warga/status/12345"), "twitter");
  assert.equal(detectSocialSearchHostPlatform("https://www.threads.com/explore"), null);
  assert.equal(detectSocialSearchHostPlatform("https://kompas.com/berita/1"), null);

  assert.equal(
    extractSocialAuthorHandle("threads", "https://www.threads.com/@citra_bsd/post/ABC"),
    "@citra_bsd"
  );
  assert.equal(
    extractSocialAuthorHandle("twitter", "https://x.com/agus_pamulang/status/123"),
    "@agus_pamulang"
  );

  const serperHits = parseSearchProviderItems(
    "serper",
    {
      organic: [
        {
          title: "@citra on Threads: Layanan BPN Tangsel",
          link: "https://www.threads.com/@citra/post/X1",
          snippet: "Urus sertipikat di Rawa Buntu cepat.",
          date: "2 days ago",
        },
      ],
    },
    "threads"
  );
  assert.equal(serperHits.length, 1);
  assert.equal(serperHits[0].publishedAtRaw, "2 days ago");

  const braveHits = parseSearchProviderItems(
    "brave",
    {
      web: {
        results: [
          {
            title: "Budi on X",
            url: "https://x.com/budi/status/9",
            description: "Kantah Tangsel",
            page_age: "2026-12-01T10:00:00Z",
          },
        ],
      },
    },
    "x"
  );
  assert.equal(braveHits.length, 1);
  assert.equal(parseSearchResultDateWib("2026-12-01T03:00:00Z").startsWith("2026-12-01"), true);
});

test("syncPublicSocialWebSearch encrypts API key at-rest and persists only relevant public social mentions", async () => {
  const kv = new Map();
  const savedRows = [];

  async function runQuery(sql, params = []) {
    const text = String(sql).trim();
    if (text === "BEGIN" || text === "COMMIT" || text === "ROLLBACK") {
      return { rows: [], rowCount: 0 };
    }
    if (text.startsWith("SELECT value FROM app_kv WHERE key = $1")) {
      const val = kv.get(params[0]);
      return val === undefined ? { rows: [], rowCount: 0 } : { rows: [{ value: val }], rowCount: 1 };
    }
    if (text.startsWith("INSERT INTO app_kv")) {
      kv.set(params[0], JSON.parse(params[1]));
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("DELETE FROM app_kv")) {
      for (const k of params[0] || []) kv.delete(k);
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("INSERT INTO social_mentions")) {
      savedRows.push({
        id: params[0],
        platform: params[1],
        itemKind: params[2],
        externalId: params[3],
        authorHandle: params[6],
        text: params[8],
        url: params[9],
        sourceType: params[11],
        sentiment: params[12],
        isAlert: params[14],
      });
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`Unhandled SQL in social-web-search test: ${text}`);
  }

  globalThis.__ccSchemaReady = Promise.resolve();
  globalThis.__ccPgPool = {
    async query(sql, params) {
      return runQuery(sql, params);
    },
    async connect() {
      return { query: runQuery, release() {} };
    },
  };
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";
  process.env.TOKEN_ENCRYPTION_KEY = "test-token-crypto-key-32-chars!!";
  delete process.env.SERPER_API_KEY;

  const skipped = await syncPublicSocialWebSearch();
  assert.equal(skipped.ran, false);
  assert.equal(skipped.skippedReason, "unconfigured");

  await saveSocialSearchConfig({
    provider: "serper",
    apiKey: "serper_secret_key_1234567890",
  });
  const storedRaw = kv.get("social_web_search_config");
  assert.equal(String(storedRaw.apiKey).startsWith("enc:v1:"), true);
  assert.equal(String(storedRaw.apiKey).includes("serper_secret"), false);
  assert.equal((await getEffectiveSocialSearchConfig()).apiKey, "serper_secret_key_1234567890");

  const origFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init = {}) => {
      assert.equal(String(url), "https://google.serper.dev/search");
      assert.equal(init.headers?.["X-API-KEY"], "serper_secret_key_1234567890");
      return new Response(
        JSON.stringify({
          organic: [
            {
              title: "Keluhan berkas BPN Tangsel (@warga_ciputat)",
              link: "https://www.threads.com/@warga_ciputat/post/TH123",
              snippet: "Sudah lama antri sertipikat di Ciputat BPN Tangsel masih mandek",
              date: "1 day ago",
            },
            {
              title: "Kuliner enak Jakarta (@foodie)",
              link: "https://www.threads.com/@foodie/post/FOOD1",
              snippet: "Bakso terdekat di Kemang",
              date: "2 days ago",
            },
            {
              title: "Portal internal",
              link: "http://127.0.0.1/secret",
              snippet: "BPN Tangsel",
            },
            {
              title: "Apresiasi PTSL",
              link: "https://x.com/warga_serpong/status/999888",
              snippet: "Terima kasih Kantah Tangsel pelayanan di Serpong sangat terbantu!",
              date: "2026-12-01T08:00:00Z",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const run = await syncPublicSocialWebSearch({ force: true });
    assert.equal(run.ran, true);
    assert.equal(run.ok, true);
    assert.equal(run.threadsCount, 1);
    assert.equal(run.savedCount, 2);

    assert.equal(savedRows.length, 2);
    assert.equal(savedRows[0].platform, "threads");
    assert.equal(savedRows[0].itemKind, "mention");
    assert.equal(savedRows[0].sourceType, "public");
    assert.equal(savedRows[0].authorHandle, "@warga_ciputat");
    assert.equal(savedRows[0].sentiment, "negatif");
    assert.equal(savedRows[0].isAlert, true);

    assert.equal(savedRows[1].platform, "twitter");
    assert.equal(savedRows[1].authorHandle, "@warga_serpong");
    assert.equal(savedRows[1].sentiment, "positif");

    const status = await getSocialSearchStatus();
    assert.equal(status.configured, true);
    assert.equal(status.state.lastThreadsCount, 1);
    assert.equal(status.state.lastSavedCount, 2);
  } finally {
    globalThis.fetch = origFetch;
    await clearSocialSearchConfig();
    delete process.env.TOKEN_ENCRYPTION_KEY;
  }
});
