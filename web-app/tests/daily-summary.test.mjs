import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCombinedWaBriefing,
  buildDailySummarySnapshot,
  buildFallbackNarrative,
  isSummaryCacheValid,
  parseExecutiveNarrativeJson,
  SUMMARY_CACHE_TTL_MS,
} from "../src/lib/daily-summary.ts";

test("daily-summary aggregates active news, social alerts, and unreplied reviews cleanly", () => {
  const now = new Date("2027-01-02T05:00:00.000Z"); // 2027-01-02 12:00 WIB
  const snapshot = buildDailySummarySnapshot({
    now,
    includeAdminMeta: true,
    pendingDomainsCount: 4,
    news: [
      {
        id: "n1",
        title: "PTSL Kedaung dikeluhkan warga",
        summary: "Warga Pamulang minta kepastian",
        sourceName: "media-a.id",
        sourceUrl: "https://media-a.id/ptsl",
        publishedAt: "2026-12-29 10:00",
        platform: "Portal Berita",
        mediaScope: "lokal",
        sentiment: "negatif",
        severity: "tinggi",
        status: "active",
        metrics: { likes: 0, comments: 0 },
      },
      {
        id: "n2",
        title: "Penyerahan sertipikat selesai",
        summary: "Program berjalan baik",
        sourceName: "media-b.id",
        sourceUrl: "javascript:alert(1)",
        publishedAt: "2027-01-01 12:00",
        platform: "Portal Berita",
        mediaScope: "lokal",
        sentiment: "positif",
        severity: "none",
        status: "resolved",
        metrics: { likes: 0, comments: 0 },
      },
    ],
    publicMentions: [
      {
        id: "m1",
        platform: "threads",
        itemKind: "search_hit",
        sourceType: "public",
        externalId: "e1",
        authorHandle: "@warga1",
        authorName: "Warga 1",
        replyToHandle: "",
        text: "Mohon info status berkas roya di Kantah Tangsel",
        url: "https://www.threads.net/@warga1/post/1",
        publishedAt: "2027-01-02 09:30",
        sentiment: "negatif",
        severity: "sedang",
        isAlert: true,
        likes: 2,
        comments: 1,
        matchedQuery: "q1",
        lastSyncedAt: "2027-01-02T03:00:00Z",
      },
    ],
    mentionStats: {
      total: 10,
      byPlatform: { threads: 10 },
      byKind: { search_hit: 10 },
      bySourceType: { public: 7, official: 3 },
      byPlatformSource: {
        threads: { publicCount: 7, officialCount: 3, alertPublicCount: 2 },
      },
    },
    reviewsPayload: {
      mode: "live",
      configured: true,
      place: {
        title: "Kantah Tangsel",
        cid: "1",
        placeId: "p",
        rating: 4.4,
        ratingCount: 474,
        mapsUrl: "https://maps.google.com/?cid=1",
      },
      reviews: [
        {
          id: "r1",
          author: "Budi",
          rating: 1,
          dateStr: "1 hari lalu",
          isoDate: "2027-01-01T00:00:00Z",
          year: 2027,
          category: "Antrean & Loket",
          reviewText: "Antrean lama sejak pagi",
          recommendedAction: "Cek loket",
          hasOwnerReply: false,
          reviewUrl: "https://maps.google.com/?cid=1&r=1",
        },
        {
          id: "r2",
          author: "Siti",
          rating: 1,
          dateStr: "1 bulan lalu",
          isoDate: "2026-12-01T00:00:00Z",
          year: 2026,
          category: "Pelayanan Umum",
          reviewText: "Sudah dibalas",
          recommendedAction: "Arsip",
          hasOwnerReply: true,
          officialReply: "Terima kasih",
        },
      ],
      allReviews: [
        {
          id: "r3",
          author: "Andi",
          rating: 2,
          dateStr: "2 jam lalu",
          isoDate: "2027-01-02T03:00:00Z",
          year: 2027,
          category: "Antrean & Loket",
          reviewText: "Masih agak lambat",
          recommendedAction: "Cek loket",
          hasOwnerReply: false,
          reviewUrl: "https://maps.google.com/?cid=1&r=3",
        },
        {
          id: "r1",
          author: "Budi",
          rating: 1,
          dateStr: "1 hari lalu",
          isoDate: "2027-01-01T00:00:00Z",
          year: 2027,
          category: "Antrean & Loket",
          reviewText: "Antrean lama sejak pagi",
          recommendedAction: "Cek loket",
          hasOwnerReply: false,
          reviewUrl: "https://maps.google.com/?cid=1&r=1",
        },
      ],
      lastSyncedAt: "2027-01-02T03:00:00Z",
      lastSyncedAtWib: "2027-01-02 10:00",
    },
    serperStatus: {
      configured: true,
      enabled: true,
      provider: "serper",
      source: "runtime",
      state: { lastRunAt: "2027-01-02T03:00:00Z" },
      usage: { estimatedRemaining: 1043, usedSinceBaseline: 4, dayUsed: 4, monthUsed: 4, totalUsed: 4 },
    },
  });

  assert.equal(snapshot.todayKey, "2027-01-02");
  assert.equal(snapshot.news.activeCount, 1);
  assert.equal(snapshot.news.hasToday, false);
  assert.equal(snapshot.news.highCount, 1);
  assert.equal(snapshot.socmed.todayCount, 1);
  assert.equal(snapshot.socmed.publicAlertCount, 2);
  assert.equal(snapshot.reviews.unrepliedOneStar, 1);
  assert.equal(snapshot.reviews.totalTwoStar, 1);
  assert.equal(snapshot.reviews.lowRatingUnreplied, 2);
  assert.equal(snapshot.reviews.highlights[0].author, "Andi");
  assert.equal(snapshot.reviews.highlights[0].rating, 2);
  assert.equal(snapshot.reviews.highlights[1].author, "Budi");
  assert.equal(snapshot.reviews.highlights[1].rating, 1);
  assert.equal(snapshot.radar.serperEstimatedRemaining, 1043);
  assert.equal(snapshot.radar.pendingDomainsCount, 4);

  const fallback = buildFallbackNarrative(snapshot);
  assert.equal(fallback.source, "fallback");
  assert.match(fallback.summary, /Belum ada berita baru bertanggal hari ini/);
  assert.doesNotMatch(fallback.summary, /\u2014/);

  const parsed = parseExecutiveNarrativeJson(
    JSON.stringify({
      headline: "Fokus utama hari ini — cek Kedaung",
      summary: "Ringkasan padat tanpa error.",
      priorities: ["Aksi 1", "Aksi 2", "Aksi 3", "Aksi 4"],
    })
  );
  assert.equal(parsed.priorities.length, 3);
  assert.doesNotMatch(parsed.headline, /\u2014/);

  const brief = buildCombinedWaBriefing(snapshot, fallback);
  assert.match(brief, /RINGKASAN HARIAN SENTRA SULTAN/);
  assert.match(brief, /Ulasan bintang 1: 2 \(1 belum dibalas\)/);
});

test("isSummaryCacheValid respects WIB day boundary and TTL", () => {
  const nowMs = Date.parse("2027-01-02T10:00:00Z");
  const valid = {
    dayKey: "2027-01-02",
    headline: "OK",
    summary: "Ringkas",
    priorities: ["A"],
    model: "gemini-3.5-flash-lite",
    generatedAt: new Date(nowMs - SUMMARY_CACHE_TTL_MS + 60_000).toISOString(),
  };
  assert.equal(isSummaryCacheValid(valid, "2027-01-02", nowMs), true);
  assert.equal(isSummaryCacheValid(valid, "2027-01-03", nowMs), false);
  assert.equal(
    isSummaryCacheValid(
      { ...valid, generatedAt: new Date(nowMs - SUMMARY_CACHE_TTL_MS - 1000).toISOString() },
      "2027-01-02",
      nowMs
    ),
    false
  );
});
