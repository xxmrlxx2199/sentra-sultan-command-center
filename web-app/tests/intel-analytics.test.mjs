import test from "node:test";
import assert from "node:assert/strict";

import { analyzeIntelDocuments } from "../src/lib/intel-analytics.ts";
import { computeSnaLayout } from "../src/lib/sna-layout.ts";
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
  assert.ok(selectQuery.text.includes("source_name ILIKE"));
});

test("Fase 3 analyzeIntelDocuments ranks Top Media, Top Voices, duplicate clusters, and frequency anomalies", () => {
  const nowMs = Date.parse("2026-12-02T15:00:00+07:00");
  const docs = [
    // News portals
    {
      id: "n-1",
      sourceGroup: "news",
      platform: "Portal Berita",
      actorName: "TangselPos",
      text: "Sengketa Lahan Situ Rompong Menunggu Penyelesaian",
      publishedAt: "2026-12-02 10:00",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "n-2",
      sourceGroup: "news",
      platform: "Portal Berita",
      actorName: "TangselPos",
      text: "Warga Protes Proses Sertifikat Lambat di Ciputat",
      publishedAt: "2026-12-01 11:00",
      sentiment: "negatif",
      isAlert: false,
    },
    {
      id: "n-3",
      sourceGroup: "news",
      platform: "Portal Berita",
      actorName: "SatelitNews",
      text: "Kantah Tangsel Serahkan Sertipikat Wakaf",
      publishedAt: "2026-12-02 09:00",
      sentiment: "positif",
      isAlert: false,
    },
    // Official Kantah cross-posts (must be ignored in topVoices and duplicate copy-paste spam)
    {
      id: "s-off-1",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "post",
      sourceType: "official",
      actorName: "@kantahtangsel",
      text: "Halo Sobat Tangsel simak layanan Pelataran weekend BPN Tangerang Selatan hari ini",
      publishedAt: "2026-12-02 08:00",
      sentiment: "positif",
    },
    {
      id: "s-off-2",
      sourceGroup: "social",
      platform: "threads",
      itemKind: "post",
      sourceType: "official",
      actorName: "@kantahtangsel",
      text: "Halo Sobat Tangsel simak layanan Pelataran weekend BPN Tangerang Selatan hari ini",
      publishedAt: "2026-12-02 08:05",
      sentiment: "positif",
    },
    // Placeholder handle repeats must NOT trigger frequency spike; @popular directories must NOT trigger copy-paste
    {
      id: "s-pop-1",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "mention",
      sourceType: "public",
      actorName: "@popular",
      url: "https://www.instagram.com/popular/bpn-tangsel/",
      text: "Watch short videos about bpn tangsel from people around the world on Instagram",
      publishedAt: "2026-12-02 10:50",
      sentiment: "netral",
    },
    {
      id: "s-pop-2",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "mention",
      sourceType: "public",
      actorName: "@popular",
      url: "https://www.instagram.com/popular/tangsel/",
      text: "Watch short videos about tangsel from people around the world on Instagram",
      publishedAt: "2026-12-02 10:55",
      sentiment: "netral",
    },
    {
      id: "s-ph-1",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "mention",
      sourceType: "public",
      actorName: "@warga_instagram",
      text: "Acara peresmian loket baru",
      publishedAt: "2026-12-02 11:00",
      sentiment: "positif",
    },
    {
      id: "s-ph-2",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "mention",
      sourceType: "public",
      actorName: "@warga_instagram",
      text: "Pelatihan pertanahan di Serpong",
      publishedAt: "2026-12-02 11:10",
      sentiment: "netral",
    },
    {
      id: "s-ph-3",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "mention",
      sourceType: "public",
      actorName: "@warga_instagram",
      text: "Pelayanan keliling BPN Tangsel",
      publishedAt: "2026-12-02 11:20",
      sentiment: "positif",
    },
    // Burst account (3 negative comments within 2h) + copy-paste cluster across 2 accounts
    {
      id: "s-bot-1",
      sourceGroup: "social",
      platform: "youtube",
      itemKind: "comment",
      sourceType: "public",
      actorName: "@akun_spam",
      targetHandle: "@kantahtangsel",
      text: "Berkas balik nama sertifikat di Ciputat lama sekali diproses belum selesai",
      publishedAt: "2026-12-02 13:00",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "s-bot-2",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "comment",
      sourceType: "official",
      actorName: "@akun_spam",
      targetHandle: "@kantahtangsel",
      text: "Tolong cek antrian berkas PTSL kenapa mandek terus setiap hari",
      publishedAt: "2026-12-02 13:40",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "s-bot-3",
      sourceGroup: "social",
      platform: "threads",
      itemKind: "mention",
      sourceType: "public",
      actorName: "@akun_spam",
      targetHandle: "@kantahtangsel",
      text: "Sudah berbulan bulan berkas di loket tidak kunjung selesai juga",
      publishedAt: "2026-12-02 14:20",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "s-copy-2",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "comment",
      sourceType: "official",
      actorName: "@akun_kedua",
      targetHandle: "@kantahtangsel",
      text: "Berkas balik nama sertipikat di Ciputat sangat lama diproses tidak selesai",
      publishedAt: "2026-12-02 14:30",
      sentiment: "negatif",
      isAlert: true,
    },
  ];

  const res = analyzeIntelDocuments(docs, { days: 7, nowMs });

  assert.equal(res.contributors.topPortals.length, 2);
  assert.equal(res.contributors.topPortals[0].actor, "TangselPos");
  assert.equal(res.contributors.topPortals[0].count, 2);
  assert.equal(res.contributors.topPortals[0].negativeShare, 100);

  // @kantahtangsel posts and @warga_instagram placeholders excluded from topVoices
  assert.equal(res.contributors.topVoices[0].actor, "@akun_spam");
  assert.equal(res.contributors.topVoices[0].count, 3);
  assert.equal(
    res.contributors.topVoices.some((v) => v.actor === "@kantahtangsel" || v.actor === "@warga_instagram"),
    false
  );
  assert.equal(res.contributors.topTargets[0].target, "@kantahtangsel");
  assert.equal(res.contributors.topTargets[0].count, 4);

  // Copy-paste cluster matches @akun_spam & @akun_kedua, skips official cross-posts
  assert.equal(res.anomalies.duplicateClusters.length, 1);
  assert.equal(res.anomalies.duplicateClusters[0].count, 2);
  assert.equal(res.anomalies.duplicateClusters[0].distinctActors, 2);
  assert.ok(res.anomalies.duplicateClusters[0].similarityPct >= 68);

  // Frequency anomaly flags @akun_spam (3 within 2h), skips @warga_instagram
  assert.equal(res.anomalies.frequencySpikes.length, 1);
  assert.equal(res.anomalies.frequencySpikes[0].actor, "@akun_spam");
  assert.equal(res.anomalies.frequencySpikes[0].burst2hMax, 3);
});

test("Fase 4 builds dual-mode SNA graphs with community clusters and deterministic layout", () => {
  const nowMs = Date.parse("2026-12-02T16:00:00+07:00");
  const docs = [
    {
      id: "news-ciputat",
      sourceGroup: "news",
      platform: "Portal Berita",
      actorName: "TangselPos",
      text: "Warga Cipayung Protes Sengketa Sertipikat Lahan Sawah Baru",
      publishedAt: "2026-12-02 10:00",
      sentiment: "negatif",
      isAlert: true,
    },
    {
      id: "news-serpong",
      sourceGroup: "news",
      platform: "Portal Berita",
      actorName: "SatelitNews",
      text: "Kantah Tangsel Serahkan Sertipikat PTSL di Rawa Buntu Serpong",
      publishedAt: "2026-12-02 11:00",
      sentiment: "positif",
      isAlert: false,
    },
    {
      id: "soc-1",
      sourceGroup: "social",
      platform: "instagram",
      itemKind: "comment",
      sourceType: "official",
      actorName: "@warga_ciputat",
      targetHandle: "@kantahtangsel",
      text: "Sertipikat di Ciputat kapan selesai ya min?",
      publishedAt: "2026-12-02 12:00",
      sentiment: "negatif",
    },
    {
      id: "soc-2",
      sourceGroup: "social",
      platform: "threads",
      itemKind: "mention",
      sourceType: "public",
      actorName: "@indopolitika",
      text: "Liputan sertipikat PTSL Rawa Buntu Serpong berjalan lancar",
      publishedAt: "2026-12-02 13:00",
      sentiment: "positif",
    },
  ];

  const res = analyzeIntelDocuments(docs, { days: 7, nowMs });

  // Social graph: @warga_ciputat -> @kantahtangsel, and @indopolitika -> #sertipikat/#serpong topic
  assert.ok(res.network.social.nodes.length >= 4);
  assert.ok(res.network.social.edges.length >= 2);
  assert.ok(res.network.social.clusterCount >= 1);
  const targetNode = res.network.social.nodes.find((n) => n.id === "social:@kantahtangsel");
  assert.ok(targetNode);
  assert.equal(targetNode.kind, "target");

  // Ecosystem graph: connects portal/channel -> Kaswil 1-6 -> topic
  assert.ok(res.network.ecosystem.nodes.some((n) => n.kind === "portal" && n.label === "TangselPos"));
  assert.ok(res.network.ecosystem.nodes.some((n) => n.kind === "kaswil" && n.id === "kaswil:4"));
  assert.ok(res.network.ecosystem.nodes.some((n) => n.kind === "kaswil" && n.id === "kaswil:1"));
  assert.ok(
    res.network.ecosystem.edges.some(
      (e) => e.source === "portal:tangselpos" && e.target === "kaswil:4" && e.dominantSentiment === "negatif"
    )
  );

  // Deterministic bounded layout
  const layoutA = computeSnaLayout(res.network.ecosystem.nodes, res.network.ecosystem.edges, 840, 430);
  const layoutB = computeSnaLayout(res.network.ecosystem.nodes, res.network.ecosystem.edges, 840, 430);
  assert.deepEqual(layoutA, layoutB);
  for (const n of layoutA) {
    assert.ok(Number.isFinite(n.x) && n.x >= 76 && n.x <= 764);
    assert.ok(Number.isFinite(n.y) && n.y >= 52 && n.y <= 378);
    assert.ok(n.radius >= 9);
  }
});
