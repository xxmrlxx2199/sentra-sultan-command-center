import test from "node:test";
import assert from "node:assert/strict";

import { analyzeIntelDocuments } from "../src/lib/intel-analytics.ts";
import { searchNewsItems } from "../src/lib/news-store.ts";

test("analyzeIntelDocuments extracts unigrams, bigrams, daily WIB buckets, and triggers spike alerts", () => {
  // 2026-12-02 10:00 WIB -> epoch ms
  const nowMs = Date.parse("2026-12-02T10:00:00+07:00");

  const docs = [
    {
      id: "s-1",
      sourceGroup: "social",
      platform: "instagram",
      text: "Berkas balik nama sertipikat lama bet di loket Ciputat",
      publishedAt: "2026-12-02 09:00",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "s-2",
      sourceGroup: "social",
      platform: "youtube",
      text: "Proses balik nama dan ukur ulang tanah mandek di loket Ciputat",
      publishedAt: "2026-12-02 08:30",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "s-3",
      sourceGroup: "social",
      platform: "threads",
      text: "Kenapa berkas balik nama di Ciputat belum selesai juga?",
      publishedAt: "2026-12-01 21:00",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "n-1",
      sourceGroup: "news",
      platform: "Portal Berita",
      text: "Kantah Tangsel Serahkan Sertipikat Elektronik dan Layanan Mandiri",
      publishedAt: "2026-11-28 11:00",
      sentiment: "positif",
      isAlert: false,
    },
    {
      id: "n-2",
      sourceGroup: "news",
      platform: "Portal Berita",
      text: "Penanganan residu PTSL berjalan tertib di Serpong",
      publishedAt: "2026-11-27 14:00",
      sentiment: "positif",
      isAlert: false,
    },
  ];

  const res = analyzeIntelDocuments(docs, { days: 7, nowMs });

  assert.equal(res.totalAnalyzed, 5);
  assert.equal(res.breakdown.news, 2);
  assert.equal(res.breakdown.social, 3);
  assert.equal(res.breakdown.negative, 3);
  assert.equal(res.breakdown.positive, 2);
  assert.equal(res.breakdown.alerts, 3);

  assert.equal(res.dailySeries.length, 7);
  assert.equal(res.dailySeries[res.dailySeries.length - 1].date, "2026-12-02");
  assert.equal(res.dailySeries[res.dailySeries.length - 1].negative, 2);

  assert.equal(res.spike.isSpike, true);
  assert.equal(res.spike.severity, "warning");
  assert.equal(res.spike.recent24hCount, 3);
  assert.ok(res.spike.topIssues.includes("ciputat"));

  const balikNama = res.topBigrams.find((b) => b.term === "balik nama");
  assert.ok(balikNama);
  assert.equal(balikNama.count, 3);
  assert.equal(balikNama.dominantSentiment, "negatif");

  const normalOnly = analyzeIntelDocuments(docs.slice(3), { days: 7, nowMs });
  assert.equal(normalOnly.spike.isSpike, false);
  assert.equal(normalOnly.spike.severity, "normal");

  // Jendela 1 hari: memfilter ringkasan & topik ke 24 jam terakhir sambil mempertahankan baseline spike
  const oneDay = analyzeIntelDocuments(docs, { days: 1, nowMs });
  assert.equal(oneDay.days, 1);
  assert.equal(oneDay.dailySeries.length, 1);
  assert.equal(oneDay.totalAnalyzed, 3);
  assert.equal(oneDay.breakdown.negative, 3);
  assert.equal(oneDay.breakdown.positive, 0);
  assert.equal(oneDay.spike.isSpike, true);
});

test("searchNewsItems queries news_items using Indonesian plainto_tsquery and sentiment filter", async () => {
  const recorded = [];
  const sampleRows = [
    {
      id: "news-1",
      title: "Penyerahan Sertipikat PTSL di Ciputat",
      summary: "Program PTSL berjalan lancar di Ciputat.",
      source_name: "TangselPos",
      source_url: "https://tangselpos.id/ptsl",
      platform: "Portal Berita",
      media_scope: "lokal",
      sentiment: "positif",
      severity: "none",
      published_at: "2026-12-01 09:00",
      detected_at: "2026-12-01 09:10",
      likes: 0,
      shares: 0,
      comments: 0,
      status: "active",
      follow_up_note: null,
      kaswil_override: null,
    },
    {
      id: "news-2",
      title: "Sengketa Lahan Situ Rompong",
      summary: "Warga menuntut penyelesaian sengketa.",
      source_name: "Media",
      source_url: "https://tangselpos.id/sengketa",
      platform: "Portal Berita",
      media_scope: "lokal",
      sentiment: "negatif",
      severity: "tinggi",
      published_at: "2026-11-30 09:00",
      detected_at: "2026-11-30 09:10",
      likes: 0,
      shares: 0,
      comments: 0,
      status: "active",
      follow_up_note: "Atensi",
      kaswil_override: null,
    },
  ];

  globalThis.__ccSchemaReady = Promise.resolve();
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";
  globalThis.__ccPgPool = {
    async query(sql, params = []) {
      const text = String(sql);
      recorded.push({ text, params });
      if (text.includes("FROM app_kv")) {
        return { rows: [{ value: true }], rowCount: 1 };
      }
      if (text.includes("FROM news_items")) {
        let out = [...sampleRows];
        if (text.includes("sentiment = $")) {
          const sIdx = Number(text.match(/sentiment = \$(\d+)/)[1]) - 1;
          out = out.filter((r) => r.sentiment === params[sIdx]);
        }
        if (text.includes("plainto_tsquery('indonesian'")) {
          const qIdx = Number(text.match(/plainto_tsquery\('indonesian', \$(\d+)\)/)[1]) - 1;
          const needle = String(params[qIdx] || "").toLowerCase();
          out = out.filter((r) => `${r.title} ${r.summary}`.toLowerCase().includes(needle));
        }
        return { rows: out, rowCount: out.length };
      }
      return { rows: [], rowCount: 0 };
    },
  };

  const results = await searchNewsItems({ sentiment: "positif", query: "ptsl", limit: 20 });
  assert.equal(results.length, 1);
  assert.equal(results[0].id, "news-1");
  const selectQuery = recorded.find((r) => r.text.includes("plainto_tsquery('indonesian'"));
  assert.ok(selectQuery);
});
