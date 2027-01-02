import test from "node:test";
import assert from "node:assert/strict";

import {
  buildGeminiSentimentPrompt,
  clearGeminiRuntimeConfig,
  getAiQueueStatus,
  getEffectiveGeminiConfig,
  parseGeminiBatchResponse,
  processAiSentimentQueue,
  sanitizeGeminiModel,
  saveGeminiRuntimeConfig,
} from "../src/lib/gemini-sentiment.ts";
import {
  classifyNewsKaswil,
  resolveSelectedKaswilValue,
} from "../src/lib/kaswil-classification.ts";
import { sanitizeNewsFeedItem } from "../src/lib/news-classification.ts";

test("gemini-sentiment normalizes models, parses batch JSON + Kaswil 1-6 safely, and preserves AI fields", () => {
  assert.equal(sanitizeGeminiModel("gemini-2.5-flash-lite"), "gemini-2.5-flash-lite");
  assert.equal(sanitizeGeminiModel("../../bad/model?x=1"), "gemini-3.5-flash-lite");

  const prompt = buildGeminiSentimentPrompt([
    { id: "p-1", source: "news", platform: "Portal Berita", text: "Penyerahan sertipikat di Kelurahan Rawa Buntu" },
  ]);
  assert.equal(prompt.includes("Kaswil 1") && prompt.includes("Kaswil 6"), true);
  assert.equal(prompt.includes("Lengkong Karya") && prompt.includes("Pondok Aren"), true);
  assert.equal(prompt.includes("Letnan Sutopo"), true);

  const parsed = parseGeminiBatchResponse(
    JSON.stringify([
      {
        id: "n-1",
        sentiment: "positif",
        severity: "tinggi",
        is_alert: true,
        kaswil: "4",
        reason: "Berita pengungkapan kasus mafia tanah bermakna apresiasi.",
        follow_up_note: "Seharusnya dikosongkan",
      },
      {
        id: "s-1",
        sentiment: "negatif",
        severity: "sedang",
        is_alert: true,
        kaswil: "6",
        reason: "Komentar sarkas mengenai antrean lama.",
        follow_up_note: "Tindak lanjuti keluhan antrean loket.",
      },
      {
        id: "s-2",
        sentiment: "netral",
        severity: "none",
        is_alert: false,
        kaswil: "tidak-valid",
        reason: "Komentar umum.",
        follow_up_note: "",
      },
      { id: "unknown-id", sentiment: "negatif", severity: "tinggi", is_alert: true, kaswil: "1", reason: "skip", follow_up_note: "" },
    ]),
    new Set(["n-1", "s-1", "s-2"])
  );

  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].severity, "none");
  assert.equal(parsed[0].isAlert, false);
  assert.equal(parsed[0].followUpNote, "");
  assert.equal(parsed[0].kaswil, "4");
  assert.equal(parsed[1].sentiment, "negatif");
  assert.equal(parsed[1].isAlert, true);
  assert.equal(parsed[1].kaswil, "6");
  assert.equal(parsed[2].kaswil, "umum");

  const preservedAi = sanitizeNewsFeedItem({
    id: "crawled-ai-keep",
    title: "Kantah Tangsel Serahkan Sertifikat Namun Diprotes Tidak Kunjung Rampung",
    summary: "Warga mengeluhkan penundaan penyerahan di lapangan.",
    sourceName: "Media",
    sourceUrl: "https://tangselpos.id/berita/test-ai",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "sedang",
    sentimentSource: "ai",
    aiKaswil: "2",
    publishedAt: "2026-12-01 10:00",
    detectedAt: "2026-12-01 10:05",
    metrics: { likes: 0, shares: 0, comments: 0 },
    status: "active",
  });
  assert.ok(preservedAi);
  assert.equal(preservedAi.sentiment, "negatif");
  assert.equal(preservedAi.sentimentSource, "ai");
  assert.equal(preservedAi.aiKaswil, "2");

  // Precedence: manual override > exact kelurahan rule > AI kaswil > umum
  const manualWins = classifyNewsKaswil({
    title: "Sengketa di Pondok Betung",
    summary: "",
    kaswilOverride: "1",
    aiKaswil: "4",
  });
  assert.deepEqual(manualWins.kaswils, [1]);
  assert.equal(manualWins.isManualOverride, true);

  const exactWinsOverAi = classifyNewsKaswil({
    title: "Warga Pondok Betung apresiasi PTSL",
    summary: "",
    aiKaswil: "1",
  });
  assert.deepEqual(exactWinsOverAi.kaswils, [2]);
  assert.equal(exactWinsOverAi.isAiAssigned, undefined);

  const aiFallback = classifyNewsKaswil({
    title: "Keluhan layanan di Kecamatan Pamulang",
    summary: "Pemohon meminta percepatan di area sekitar Jl. Letnan Sutopo",
    aiKaswil: "5",
  });
  assert.deepEqual(aiFallback.kaswils, [5]);
  assert.equal(aiFallback.badgeLabel, "Kaswil 5");
  assert.equal(aiFallback.isAiAssigned, true);

  const aiNoRuleMatch = classifyNewsKaswil({
    title: "Keluhan antrean loket Jl. Letnan Sutopo",
    summary: "Pemohon menunggu lama",
    aiKaswil: "4",
  });
  assert.deepEqual(aiNoRuleMatch.kaswils, [4]);
  assert.equal(aiNoRuleMatch.isAiAssigned, true);

  const umumFallback = classifyNewsKaswil({
    title: "Evaluasi kinerja BPN se-Tangerang Selatan",
    summary: "",
    aiKaswil: "umum",
  });
  assert.equal(umumFallback.isGeneralCity, true);
  assert.equal(umumFallback.badgeLabel, "Umum / Kota Tangsel");

  // Auto/AI-detected single Kaswil or Umum maps directly to that unified option instead of "(Otomatis)"
  assert.equal(resolveSelectedKaswilValue({}, aiNoRuleMatch), "4");
  assert.equal(resolveSelectedKaswilValue({}, umumFallback), "umum");
  assert.equal(resolveSelectedKaswilValue({ kaswilOverride: "6" }, aiNoRuleMatch), "6");
  assert.equal(
    resolveSelectedKaswilValue({}, { kaswils: [2, 4], isGeneralCity: false, badgeLabel: "Kaswil 2, Kaswil 4", matchedLocations: [] }),
    "auto"
  );
});

test("processAiSentimentQueue encrypts key at-rest, calls Google AI Studio via x-goog-api-key header, and handles 429 backoff", async () => {
  const kv = new Map();
  const news = new Map([
    [
      "crawled-1",
      {
        id: "crawled-1",
        platform: "Portal Berita",
        title: "Mantap nunggu enam bulan sertipikat di Kelurahan Rawa Buntu belum jadi",
        summary: "Keluhan berkas lambat di Tangsel.",
        sentiment: "positif",
        severity: "none",
        follow_up_note: null,
        sentiment_source: "rule",
        ai_reason: null,
        ai_kaswil: null,
        ai_scored_at: null,
      },
    ],
  ]);
  const social = new Map([
    [
      "youtube:comment:c1",
      {
        id: "youtube:comment:c1",
        platform: "youtube",
        text: "Cepat apanya, dari subuh antri loket urus berkas Pondok Betung masih belum dipanggil",
        sentiment: "positif",
        severity: "none",
        is_alert: false,
        sentiment_source: "rule",
        ai_reason: null,
        ai_kaswil: null,
        ai_scored_at: null,
      },
    ],
  ]);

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
    if (text.includes("FROM news_items") && text.includes("COUNT(*) FILTER")) {
      let pending = 0;
      let scored = 0;
      for (const n of news.values()) {
        if ((!n.ai_scored_at || !n.ai_kaswil) && n.sentiment_source !== "manual") pending += 1;
        if (n.sentiment_source === "ai" && n.ai_kaswil) scored += 1;
      }
      return { rows: [{ pending: String(pending), scored: String(scored) }], rowCount: 1 };
    }
    if (text.includes("FROM social_mentions") && text.includes("COUNT(*) FILTER")) {
      let pending = 0;
      let scored = 0;
      for (const s of social.values()) {
        if ((!s.ai_scored_at || !s.ai_kaswil) && s.sentiment_source !== "manual") pending += 1;
        if (s.sentiment_source === "ai" && s.ai_kaswil) scored += 1;
      }
      return { rows: [{ pending: String(pending), scored: String(scored) }], rowCount: 1 };
    }
    if (text.includes("FROM news_items") && text.includes("ai_scored_at IS NULL")) {
      return {
        rows: Array.from(news.values())
          .filter((n) => (!n.ai_scored_at || !n.ai_kaswil) && n.sentiment_source !== "manual")
          .sort((a, b) => (a.ai_scored_at ? 1 : 0) - (b.ai_scored_at ? 1 : 0)),
        rowCount: 1,
      };
    }
    if (text.includes("FROM social_mentions") && text.includes("ai_scored_at IS NULL")) {
      return {
        rows: Array.from(social.values())
          .filter((s) => (!s.ai_scored_at || !s.ai_kaswil) && s.sentiment_source !== "manual")
          .sort((a, b) => (a.ai_scored_at ? 1 : 0) - (b.ai_scored_at ? 1 : 0)),
        rowCount: 1,
      };
    }
    if (text.startsWith("UPDATE news_items")) {
      const [id, sentiment, severity, followUpNote, reason, kaswil] = params;
      const cur = news.get(id);
      if (!cur || cur.sentiment_source === "manual") return { rows: [], rowCount: 0 };
      news.set(id, {
        ...cur,
        sentiment,
        severity,
        follow_up_note: sentiment === "negatif" ? followUpNote || cur.follow_up_note : null,
        sentiment_source: "ai",
        ai_reason: reason,
        ai_kaswil: kaswil ?? cur.ai_kaswil,
        ai_scored_at: new Date(),
      });
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("UPDATE social_mentions")) {
      const [id, sentiment, severity, isAlert, reason, kaswil] = params;
      const cur = social.get(id);
      if (!cur || cur.sentiment_source === "manual") return { rows: [], rowCount: 0 };
      social.set(id, {
        ...cur,
        sentiment,
        severity,
        is_alert: isAlert,
        sentiment_source: "ai",
        ai_reason: reason,
        ai_kaswil: kaswil ?? cur.ai_kaswil,
        ai_scored_at: new Date(),
      });
      return { rows: [], rowCount: 1 };
    }
    throw new Error(`Unhandled SQL in gemini fake pool: ${text}`);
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
  delete process.env.GEMINI_API_KEY;

  // Unconfigured skips safely
  const skipped = await processAiSentimentQueue();
  assert.equal(skipped.ran, false);
  assert.equal(skipped.skippedReason, "unconfigured");

  // Save runtime encrypted key
  await saveGeminiRuntimeConfig({
    apiKey: "AIzaSyTestFakeKey1234567890",
    model: "gemini-2.5-flash-lite",
  });
  const storedRaw = kv.get("gemini_runtime_config");
  assert.equal(String(storedRaw.apiKey).startsWith("enc:v1:"), true);
  assert.equal(String(storedRaw.apiKey).includes("AIzaSyTestFakeKey"), false);
  assert.equal((await getEffectiveGeminiConfig()).apiKey, "AIzaSyTestFakeKey1234567890");

  const origFetch = globalThis.fetch;
  let seenUrl = "";
  let seenHeaderKey = "";

  try {
    globalThis.fetch = async (url, init = {}) => {
      seenUrl = String(url);
      seenHeaderKey = init.headers?.["x-goog-api-key"] || "";
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify([
                      {
                        id: "crawled-1",
                        sentiment: "negatif",
                        severity: "tinggi",
                        is_alert: true,
                        kaswil: "4",
                        reason: "Keluhan berkas lambat bernada sarkasme.",
                        follow_up_note: "Cek nomor berkas pemohon di loket.",
                      },
                      {
                        id: "youtube:comment:c1",
                        sentiment: "negatif",
                        severity: "sedang",
                        is_alert: true,
                        kaswil: "6",
                        reason: "Keluhan antrean panjang sejak subuh.",
                        follow_up_note: "",
                      },
                    ]),
                  },
                ],
              },
            },
          ],
          usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 80, totalTokenCount: 200 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const run = await processAiSentimentQueue({ batchSize: 10 });
    assert.equal(run.ran, true);
    assert.equal(run.ok, true);
    assert.equal(run.scoredCount, 2);
    assert.equal(run.pendingRemaining, 0);
    assert.equal(seenUrl.includes("AIzaSy"), false);
    assert.equal(seenHeaderKey, "AIzaSyTestFakeKey1234567890");

    assert.equal(news.get("crawled-1").sentiment, "negatif");
    assert.equal(news.get("crawled-1").sentiment_source, "ai");
    assert.equal(news.get("crawled-1").ai_kaswil, "4");
    assert.equal(social.get("youtube:comment:c1").is_alert, true);
    assert.equal(social.get("youtube:comment:c1").ai_kaswil, "6");

    const status = await getAiQueueStatus();
    assert.equal(status.scoredTotal, 2);
    assert.equal(status.pendingTotal, 0);
    assert.equal(status.state.dayRequests, 1);
    assert.equal(status.state.dayTotalTokens, 200);
    assert.equal(status.state.totalTokens, 200);

    // Backfill item (already AI scored sentiment, missing ai_kaswil) + 503 fallback to secondary Flash-Lite
    news.set("crawled-2", {
      id: "crawled-2",
      platform: "Portal Berita",
      title: "Antrean kembali padat di Sawah Baru",
      summary: "Layanan pagi",
      sentiment: "negatif",
      severity: "sedang",
      follow_up_note: null,
      sentiment_source: "ai",
      ai_reason: "Alasan lama",
      ai_kaswil: null,
      ai_scored_at: new Date("2026-12-01T00:00:00Z"),
    });
    const calledModels = [];
    globalThis.fetch = async (url) => {
      calledModels.push(String(url));
      if (String(url).includes("gemini-2.5-flash-lite")) {
        return new Response(JSON.stringify({ error: { message: "High demand" } }), { status: 503 });
      }
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify([
                      {
                        id: "crawled-2",
                        sentiment: "negatif",
                        severity: "sedang",
                        is_alert: true,
                        kaswil: "5",
                        reason: "Antrean kembali padat pada jam layanan.",
                        follow_up_note: "Tambah loket antrean pagi.",
                      },
                    ]),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };
    const fallbackRun = await processAiSentimentQueue({ batchSize: 10 });
    assert.equal(fallbackRun.ok, true);
    assert.equal(fallbackRun.scoredCount, 1);
    assert.equal(calledModels.length, 2);
    assert.equal(news.get("crawled-2").ai_kaswil, "5");

    // Rate limit 429 test (both primary and fallback fail)
    news.set("crawled-3", {
      id: "crawled-3",
      platform: "Portal Berita",
      title: "Keluhan sistem terputus",
      summary: "Kendala loket",
      sentiment: "netral",
      severity: "none",
      follow_up_note: null,
      sentiment_source: "rule",
      ai_reason: null,
      ai_kaswil: null,
      ai_scored_at: null,
    });
    globalThis.fetch = async () =>
      new Response(JSON.stringify({ error: { message: "Quota exceeded" } }), {
        status: 429,
        headers: { "retry-after": "600" },
      });

    const rlRun = await processAiSentimentQueue({ batchSize: 10 });
    assert.equal(rlRun.ok, false);
    assert.equal(rlRun.skippedReason, "rate_limited");

    // Next immediate call obeys backoff window
    const skippedBackoff = await processAiSentimentQueue({ batchSize: 10 });
    assert.equal(skippedBackoff.ran, false);
    assert.equal(skippedBackoff.skippedReason, "rate_limited");
  } finally {
    globalThis.fetch = origFetch;
    await clearGeminiRuntimeConfig();
    delete process.env.TOKEN_ENCRYPTION_KEY;
  }
});
