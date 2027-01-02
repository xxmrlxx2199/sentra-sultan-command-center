import test from "node:test";
import assert from "node:assert/strict";

import {
  approvePortalCandidate,
  DEFAULT_NATIONAL_HOSTS,
  extractCandidateDomain,
  guessPortalScope,
  listPortalDiscoveryState,
  recordPortalCandidatesFromArticles,
  rejectPortalCandidate,
  removeCustomNationalDomain,
} from "../src/lib/portal-discovery.ts";

function setupFakeDb() {
  const kv = new Map();
  const domains = new Set(["tangselpos.id"]);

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
    if (text.startsWith("SELECT COUNT(*)::text AS cnt FROM portal_domains")) {
      return { rows: [{ cnt: String(domains.size) }], rowCount: 1 };
    }
    if (text.startsWith("SELECT domain FROM portal_domains")) {
      return { rows: Array.from(domains).map((domain) => ({ domain })), rowCount: domains.size };
    }
    if (text.startsWith("INSERT INTO portal_domains")) {
      domains.add(params[0]);
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`Unhandled SQL in portal-discovery test: ${text}`);
  }

  kv.set("domains_seeded", true);
  kv.set("news_seeded", true);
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
  return { kv, domains };
}

test("portal-discovery extracts news domains safely and classifies local vs national", () => {
  assert.equal(extractCandidateDomain("https://www.MediaTangsel.id/berita/123"), "mediatangsel.id");
  assert.equal(extractCandidateDomain("https://news.detik.com/berita/d-1"), "news.detik.com");

  // Reject social, search, gov/edu/org, free blogs, and unsafe schemes
  assert.equal(extractCandidateDomain("https://www.instagram.com/p/abc/"), null);
  assert.equal(extractCandidateDomain("https://tangselkota.go.id/berita"), null);
  assert.equal(extractCandidateDomain("https://unpam.ac.id/info"), null);
  assert.equal(extractCandidateDomain("https://foo.blogspot.com/2026/01/post.html"), null);
  assert.equal(extractCandidateDomain("https://news.google.com/rss/articles/1"), null);
  assert.equal(extractCandidateDomain("javascript:alert(1)"), null);

  assert.equal(guessPortalScope("news.detik.com", "detikNews"), "nasional");
  assert.equal(guessPortalScope("suaranasional.id", "CNBC Indonesia"), "nasional");
  assert.equal(guessPortalScope("mediatangsel.id", "Media Tangsel"), "lokal");
  assert.equal(guessPortalScope("wargabanten.co.id", "Warga Banten"), "lokal");
});

test("portal-discovery records candidates, approves local/national, and remembers rejections", async () => {
  const { domains } = setupFakeDb();

  const recorded = await recordPortalCandidatesFromArticles(
    [
      {
        sourceUrl: "https://www.mediatangsel.id/berita/ptsl-1",
        sourceName: "Media Tangsel",
        title: "PTSL Tangsel berjalan lancar",
        platform: "Portal Berita",
      },
      {
        sourceUrl: "https://www.mediatangsel.id/berita/ptsl-2",
        sourceName: "Media Tangsel",
        title: "BPN Tangsel buka loket tambahan",
        platform: "Portal Berita",
      },
      {
        sourceUrl: "https://cnbcindonesia.com/news/lahan-bsd",
        sourceName: "CNBC Indonesia",
        title: "Sengketa lahan BSD sorotan nasional",
        platform: "Portal Berita",
      },
      {
        sourceUrl: "https://blogspam.id/artikel",
        sourceName: "Blog Spam",
        title: "Info tanah Tangsel",
        platform: "Portal Berita",
      },
      {
        sourceUrl: "https://tangselpos.id/sudah-ada",
        sourceName: "Tangsel Pos",
        title: "Sudah terdaftar",
        platform: "Portal Berita",
      },
      {
        sourceUrl: "https://news.kompas.com/read/1",
        sourceName: "Kompas",
        title: "Sudah di default national",
        platform: "Portal Berita",
      },
      {
        sourceUrl: "https://www.instagram.com/p/skip/",
        sourceName: "Instagram",
        title: "Bukan portal",
        platform: "Instagram",
      },
    ],
    ["tangselpos.id"]
  );
  assert.equal(recorded, 4);

  const state1 = await listPortalDiscoveryState();
  assert.equal(state1.pending.length, 3);
  assert.equal(state1.pending[0].domain, "mediatangsel.id");
  assert.equal(state1.pending[0].hitCount, 2);
  assert.equal(state1.pending[0].suggestedScope, "lokal");
  const cnbc = state1.pending.find((c) => c.domain === "cnbcindonesia.com");
  assert.equal(cnbc.suggestedScope, "nasional");

  // Approve local candidate -> inserted into portal_domains
  const appLocal = await approvePortalCandidate("mediatangsel.id", "lokal");
  assert.equal(appLocal.status, "approved");
  assert.equal(domains.has("mediatangsel.id"), true);
  assert.equal(appLocal.discovery.pending.some((c) => c.domain === "mediatangsel.id"), false);

  // Approve national candidate -> added to customNationalDomains & nationalDomains
  const appNat = await approvePortalCandidate("cnbcindonesia.com", "nasional");
  assert.equal(appNat.status, "approved");
  assert.equal(appNat.discovery.customNationalDomains.includes("cnbcindonesia.com"), true);
  assert.equal(
    appNat.discovery.nationalDomains.length,
    DEFAULT_NATIONAL_HOSTS.length + 1
  );

  // Reject blogspam.id -> remembered so re-crawling does not re-add it
  const afterReject = await rejectPortalCandidate("blogspam.id");
  assert.equal(afterReject.pending.length, 0);

  const reRecorded = await recordPortalCandidatesFromArticles(
    [
      {
        sourceUrl: "https://blogspam.id/artikel-2",
        sourceName: "Blog Spam",
        title: "Info tanah Tangsel lagi",
        platform: "Portal Berita",
      },
    ],
    Array.from(domains)
  );
  assert.equal(reRecorded, 0);
  assert.equal((await listPortalDiscoveryState()).pending.length, 0);

  // Remove custom national domain
  const afterRemoveNat = await removeCustomNationalDomain("cnbcindonesia.com");
  assert.equal(afterRemoveNat.customNationalDomains.includes("cnbcindonesia.com"), false);
});
