import test from "node:test";
import assert from "node:assert/strict";

import {
  clearSocialSearchConfig,
  detectSocialSearchHostPlatform,
  extractSocialAuthorHandle,
  getEffectiveSocialSearchConfig,
  getSocialSearchStatus,
  isRelevantPublicSocialHit,
  parseSearchProviderItems,
  parseSearchResultDateWib,
  sanitizeSearchProvider,
  saveSocialSearchConfig,
  setSerperBaselineCredits,
  syncPublicSocialWebSearch,
} from "../src/lib/social-web-search.ts";

test("social-web-search parses Serper hits, detects social hosts safely, and filters BPN Tangsel hits", () => {
  assert.equal(sanitizeSearchProvider("serper"), "serper");
  assert.equal(sanitizeSearchProvider("brave"), "serper");
  assert.equal(sanitizeSearchProvider("invalid"), "serper");

  assert.equal(
    detectSocialSearchHostPlatform("https://www.threads.com/@warga_tangsel/post/C123abc"),
    "threads"
  );
  assert.equal(
    detectSocialSearchHostPlatform("https://threads.net/@warga/post/C999"),
    "threads"
  );
  assert.equal(
    detectSocialSearchHostPlatform("https://www.threads.com/@warga/video/V123"),
    "threads"
  );
  assert.equal(detectSocialSearchHostPlatform("https://x.com/warga/status/12345"), "twitter");
  assert.equal(detectSocialSearchHostPlatform("https://www.tiktok.com/@warga/video/740000123"), "tiktok");
  assert.equal(detectSocialSearchHostPlatform("https://www.instagram.com/p/D123abc/"), "instagram");
  assert.equal(detectSocialSearchHostPlatform("https://www.instagram.com/reel/D999xyz/"), "instagram");
  assert.equal(detectSocialSearchHostPlatform("https://www.facebook.com/warga.tangsel/posts/123456"), "facebook");
  assert.equal(detectSocialSearchHostPlatform("https://www.facebook.com/groups/tangsel/posts/98765"), "facebook");
  assert.equal(detectSocialSearchHostPlatform("https://www.facebook.com/watch/?v=112233"), "facebook");
  assert.equal(detectSocialSearchHostPlatform("https://fb.watch/abcXYZ/"), "facebook");
  assert.equal(detectSocialSearchHostPlatform("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "youtube");
  assert.equal(detectSocialSearchHostPlatform("https://www.youtube.com/shorts/abc123"), "youtube");
  assert.equal(detectSocialSearchHostPlatform("https://youtu.be/dQw4w9WgXcQ"), "youtube");

  // Reject profile roots, utility pages, and directory pages
  assert.equal(detectSocialSearchHostPlatform("https://www.threads.com/explore"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.threads.com/@kantahtangsel"), null);
  assert.equal(detectSocialSearchHostPlatform("https://x.com/KantahTangsel"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.instagram.com/kantahtangsel/"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.instagram.com/popular/bpn-tangsel/"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.tiktok.com/discover/bpn-tangsel"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.facebook.com/kantahtangsel/"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.facebook.com/watch/"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.youtube.com/@kantahtangsel"), null);
  assert.equal(detectSocialSearchHostPlatform("https://www.youtube.com/watch"), null);
  assert.equal(detectSocialSearchHostPlatform("https://kompas.com/berita/1"), null);

  // Expanded Tangsel keywords capture citizen posts mentioning local areas without false positives
  assert.equal(
    isRelevantPublicSocialHit("Tanya proses sertifikat tanah di kawasan BSD lancar nggak ya?"),
    true
  );
  assert.equal(
    isRelevantPublicSocialHit("Pengukuran BPN di Pondok Cabe dan Alam Sutera pagi ini"),
    true
  );
  assert.equal(isRelevantPublicSocialHit("Muncul sengketa tanah di Bandung Barat"), false);
  assert.equal(isRelevantPublicSocialHit("Urus sertifikat tanah di Jombang Jawa Timur"), false);

  assert.equal(
    extractSocialAuthorHandle("threads", "https://www.threads.com/@citra_bsd/post/ABC"),
    "@citra_bsd"
  );
  assert.equal(
    extractSocialAuthorHandle("twitter", "https://x.com/agus_pamulang/status/123"),
    "@agus_pamulang"
  );
  assert.equal(
    extractSocialAuthorHandle("facebook", "https://www.facebook.com/warga.tangsel/posts/123"),
    "@warga.tangsel"
  );
  assert.equal(
    extractSocialAuthorHandle("facebook", "https://www.facebook.com/groups/tangsel/posts/123"),
    "@warga_facebook"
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
      if (String(url) === "https://www.google.com/goto?url=CAES_WRAPPED") {
        assert.equal(init.method, "HEAD");
        assert.equal(init.redirect, "manual");
        return new Response(null, {
          status: 302,
          headers: { location: "https://x.com/warga_serpong/status/999888" },
        });
      }
      assert.equal(String(url), "https://google.serper.dev/search");
      assert.equal(init.headers?.["X-API-KEY"], "serper_secret_key_1234567890");
      const reqBody = JSON.parse(String(init.body || "{}"));
      assert.equal("hl" in reqBody, false);
      assert.equal("gl" in reqBody, false);
      assert.equal(reqBody.tbs, "qdr:m");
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
              title: "Direktori populer Instagram",
              link: "https://www.instagram.com/popular/bpn-tangsel/",
              snippet: "BPN Tangsel terpopuler",
            },
            {
              title: "Post resmi kantahtangsel",
              link: "https://www.threads.com/@kantahtangsel/post/OFF123",
              snippet: "Info layanan Kantah Tangsel hari ini",
            },
            {
              title: "Post resmi FB Kantah Tangsel",
              link: "https://www.facebook.com/kantah.bpntangsel/posts/999",
              snippet: "Pelayanan pertanahan BPN Tangsel hari ini",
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
              link: "https://www.google.com/goto?url=CAES_WRAPPED",
              snippet: "Terima kasih Kantah Tangsel pelayanan di Serpong sangat terbantu!",
              date: "2026-12-01T08:00:00Z",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    await setSerperBaselineCredits(1047);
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
    assert.equal(status.usage.baselineRemaining, 1047);
    assert.equal(status.usage.dayUsed, 4);
    assert.equal(status.usage.estimatedRemaining, 1043);
  } finally {
    globalThis.fetch = origFetch;
    await clearSocialSearchConfig();
    delete process.env.TOKEN_ENCRYPTION_KEY;
  }
});
