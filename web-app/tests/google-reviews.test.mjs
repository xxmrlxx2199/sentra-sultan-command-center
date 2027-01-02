import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyGoogleReviewCategory,
  parseSerperReviewItem,
  syncGoogleReviewsFromSerper,
} from "../src/lib/google-reviews-serper.ts";
import { estimateFiveStarReviewsForNextRating } from "../src/types/news.ts";

test("classifyGoogleReviewCategory maps complaints to the right categories", () => {
  assert.equal(classifyGoogleReviewCategory("Banyak calo dan pungli di luar"), "Oknum / Calo");
  assert.equal(classifyGoogleReviewCategory("Sertipikat PTSL tumpang tindih batas"), "PTSL & Sengketa");
  assert.equal(classifyGoogleReviewCategory("Proses roya lama banget 4 bulan"), "Waktu Berkas (Roya/Balik Nama)");
  assert.equal(classifyGoogleReviewCategory("Antrean loket penuh dan parkir sempit"), "Antrean & Loket");
  assert.equal(classifyGoogleReviewCategory("Petugas judes dan WA tidak dibalas"), "Petugas & Komunikasi");
  assert.equal(classifyGoogleReviewCategory("Kurang memuaskan secara keseluruhan"), "Pelayanan Umum");
});

test("parseSerperReviewItem handles owner replies, empty snippets, and unsafe URLs", () => {
  const replied = parseSerperReviewItem(
    {
      id: "rev_001",
      rating: 1,
      isoDate: "2026-10-23T08:06:55.766Z",
      date: "2 bulan lalu",
      snippet: "Proses balik nama sangat lambat.",
      likes: 3,
      user: { name: "Budi", reviews: 12, photos: 4 },
      response: { date: "1 bulan lalu", snippet: "Terima kasih atas masukannya." },
      link: "javascript:alert(1)",
    },
    "https://www.google.com/maps/place/?q=place_id:ChIJ8SMKvi3laS4RwBG2VQKfr6I"
  );
  assert.ok(replied);
  assert.equal(replied.rating, 1);
  assert.equal(replied.item.id, "serper-rev_001");
  assert.equal(replied.item.year, 2026);
  assert.equal(replied.item.authorDetails, "12 ulasan · 4 foto");
  assert.equal(replied.item.hasOwnerReply, true);
  assert.equal(replied.item.status, "selesai");
  assert.equal(replied.item.officialReply, "Terima kasih atas masukannya.");
  assert.equal(
    replied.item.reviewUrl,
    "https://www.google.com/maps/place/?q=place_id:ChIJ8SMKvi3laS4RwBG2VQKfr6I"
  );

  const bare = parseSerperReviewItem({
    rating: 1,
    isoDate: "2025-02-10T01:00:00.000Z",
    user: { name: "Sari" },
    link: "https://www.google.com/maps/contrib/123",
  });
  assert.ok(bare);
  assert.equal(bare.item.reviewText, "(Ulasan bintang 1 tanpa komentar tertulis)");
  assert.equal(bare.item.hasOwnerReply, false);
  assert.equal(bare.item.status, "perlu_tindak_lanjut");
  assert.ok(bare.item.officialReply?.includes("Sari"));
  assert.equal(bare.item.reviewUrl, "https://www.google.com/maps/contrib/123");
});

test("syncGoogleReviewsFromSerper paginates lowestRating, stops at rating 5, dedupes, builds starBreakdown, and sorts newest-first", async () => {
  const prevKey = process.env.SERPER_API_KEY;
  const prevDb = process.env.DATABASE_URL;
  const prevFetch = globalThis.fetch;
  const calls = [];

  try {
    process.env.SERPER_API_KEY = "test-serper-key-123456";
    delete process.env.DATABASE_URL;

    globalThis.fetch = async (url, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url: String(url), apiKey: init?.headers?.["X-API-KEY"], body });

      if (String(url).endsWith("/maps")) {
        return new Response(
          JSON.stringify({
            places: [
              {
                title: "Kantor Pertanahan Kota Tangerang Selatan",
                cid: "11722763187445436864",
                placeId: "ChIJ8SMKvi3laS4RwBG2VQKfr6I",
                rating: 4.4,
                ratingCount: 474,
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (body?.sortBy === "newest") {
        return new Response(JSON.stringify({ reviews: [] }), { status: 200 });
      }
      if (!body?.nextPageToken) {
        return new Response(
          JSON.stringify({
            reviews: [
              { id: "r1", rating: 1, isoDate: "2024-06-01T00:00:00Z", snippet: "Antrean penuh", user: { name: "A" } },
              { id: "r2", rating: 1, isoDate: "2026-10-01T00:00:00Z", snippet: "WA tidak dibalas", user: { name: "B" } },
            ],
            nextPageToken: "PAGE_2",
          }),
          { status: 200 }
        );
      }

      return new Response(
        JSON.stringify({
          reviews: [
            { id: "r2", rating: 1, isoDate: "2026-10-01T00:00:00Z", snippet: "WA tidak dibalas", user: { name: "B" } },
            { id: "r3", rating: 1, isoDate: "2025-03-01T00:00:00Z", snippet: "Lama proses roya", user: { name: "C" } },
            { id: "r4", rating: 2, isoDate: "2026-11-01T00:00:00Z", snippet: "Lumayan", user: { name: "D" } },
            { id: "r5", rating: 3, isoDate: "2026-11-02T00:00:00Z", snippet: "Cukup", user: { name: "E" } },
            { id: "r6", rating: 4, isoDate: "2026-11-03T00:00:00Z", snippet: "Bagus", user: { name: "F" } },
            { id: "r7", rating: 5, isoDate: "2026-11-04T00:00:00Z", snippet: "Mantap", user: { name: "G" } },
          ],
          nextPageToken: "PAGE_3_SHOULD_NOT_FETCH",
        }),
        { status: 200 }
      );
    };

    const result = await syncGoogleReviewsFromSerper({ force: true });
    assert.equal(result.mode, "live");
    assert.equal(result.configured, true);
    assert.equal(result.place.rating, 4.4);
    assert.equal(result.place.ratingCount, 474);
    // 1 /maps + 2 /reviews (lowestRating, stopped at rating 5) + 1 /reviews (newest, empty)
    assert.equal(calls.length, 4);
    assert.equal(calls[1].body.sortBy, "lowestRating");
    assert.equal(calls[1].apiKey, "test-serper-key-123456");
    assert.equal(calls[2].body.nextPageToken, "PAGE_2");
    assert.equal(calls[3].body.sortBy, "newest");
    assert.deepEqual(
      result.reviews.map((r) => r.id),
      ["serper-r2", "serper-r3", "serper-r1"]
    );
    assert.equal(result.allReviews?.length, 7);
    const fiveStar = result.allReviews?.find((r) => r.id === "serper-r7");
    assert.ok(fiveStar);
    assert.equal(fiveStar.rating, 5);
    assert.match(fiveStar.officialReply || "", /penilaian bintang 5/i);
    assert.deepEqual(result.starBreakdown, {
      star1: 3,
      star2: 1,
      star3: 1,
      star4: 1,
      star5: 468,
      totalCount: 474,
      exactAvg: 4.962,
      isComplete: true,
    });
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.SERPER_API_KEY;
    else process.env.SERPER_API_KEY = prevKey;
    if (prevDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = prevDb;
  }
});

test("estimateFiveStarReviewsForNextRating computes midpoint and rounded range accurately", () => {
  const est = estimateFiveStarReviewsForNextRating(4.4, 474);
  assert.ok(est);
  assert.equal(est.targetRating, 4.5);
  assert.equal(est.thresholdAvg, 4.45);
  assert.equal(est.estimate, 44);
  assert.equal(est.min, 1);
  assert.equal(est.max, 87);
  assert.equal(est.label, "~44 ulasan ★5 ke 4.5");

  const next = estimateFiveStarReviewsForNextRating(4.5, 500);
  assert.ok(next);
  assert.equal(next.targetRating, 4.6);

  assert.equal(estimateFiveStarReviewsForNextRating(4.95, 100), null);
  assert.equal(estimateFiveStarReviewsForNextRating(null, 474), null);
  assert.equal(estimateFiveStarReviewsForNextRating(4.4, 0), null);

  // Exact calculation when trusted histogram matches displayed rating
  const exact = estimateFiveStarReviewsForNextRating(4.4, 474, {
    star1: 46,
    star2: 10,
    star3: 20,
    star4: 40,
    star5: 358,
    totalCount: 474,
    exactAvg: Number(((46 * 1 + 10 * 2 + 20 * 3 + 40 * 4 + 358 * 5) / 474).toFixed(3)),
    isComplete: true,
  });
  assert.ok(exact);
  assert.equal(exact.isExact, true);
  assert.equal(exact.targetRating, 4.5);
  assert.equal(exact.label, `${exact.estimate} ulasan ★5 ke 4.5`);
  assert.equal(exact.min, exact.max);
});
