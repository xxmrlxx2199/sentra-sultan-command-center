import {
  getKvJson,
  hasDatabaseConfig,
  queryDb,
  setKvJson,
  withDbTransaction,
} from "@/lib/db";
import { KASWIL_DEFINITIONS, normalizeKaswilOverride } from "@/lib/kaswil-classification";
import { decryptTokenAtRest, encryptTokenAtRest } from "@/lib/token-crypto";
import { formatWibDateKey } from "@/lib/wib-time";
import type { KaswilOverrideValue, SentimentType, SeverityType } from "@/types/news";

const GEMINI_RUNTIME_KV_KEY = "gemini_runtime_config";
const AI_QUEUE_STATE_KV_KEY = "ai_queue_state";

export const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
export const RECOMMENDED_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
] as const;

export function getFallbackGeminiModel(primaryModel: string): string {
  return primaryModel === "gemini-3.5-flash-lite"
    ? "gemini-2.5-flash-lite"
    : "gemini-3.5-flash-lite";
}

interface StoredGeminiConfig {
  apiKey?: string;
  model?: string;
  enabled?: boolean;
  updatedAt?: string;
}

export interface AiQueueState {
  lastRunAt?: string;
  lastScoredCount?: number;
  lastError?: string;
  rateLimitedUntil?: string;
  dayKey?: string;
  dayRequests?: number;
  dayTotalTokens?: number;
  totalRequests?: number;
  totalTokens?: number;
}

export interface EffectiveGeminiConfig {
  apiKey: string;
  model: string;
  enabled: boolean;
  source: "runtime" | "env" | "none";
}

export interface AiQueueItemInput {
  id: string;
  table: "news" | "social";
  platform: string;
  text: string;
}

export interface AiScoredItemResult {
  id: string;
  sentiment: SentimentType;
  severity: SeverityType;
  kaswil: KaswilOverrideValue;
  isAlert: boolean;
  reason: string;
  followUpNote: string;
}

export interface AiQueueRunSummary {
  ran: boolean;
  ok: boolean;
  skippedReason?: string;
  model?: string;
  queuedBefore?: number;
  scoredCount: number;
  scoredNews: number;
  scoredSocial: number;
  pendingRemaining: number;
  error?: string;
}

export interface AiQueueStatusPayload {
  configured: boolean;
  enabled: boolean;
  source: "runtime" | "env" | "none";
  model: string;
  pendingNews: number;
  scoredNews: number;
  pendingSocial: number;
  scoredSocial: number;
  pendingTotal: number;
  scoredTotal: number;
  running: boolean;
  state: AiQueueState;
}

const VALID_MODEL_RE = /^[a-z0-9._-]{4,64}$/i;
let isAiQueueRunning = false;

export function sanitizeGeminiModel(raw: unknown): string {
  const clean = typeof raw === "string" ? raw.trim() : "";
  if (clean && VALID_MODEL_RE.test(clean)) return clean;
  return DEFAULT_GEMINI_MODEL;
}

export async function getEffectiveGeminiConfig(): Promise<EffectiveGeminiConfig> {
  const runtime = hasDatabaseConfig()
    ? await getKvJson<StoredGeminiConfig>(GEMINI_RUNTIME_KV_KEY).catch(() => null)
    : null;
  const runtimeKey = decryptTokenAtRest(runtime?.apiKey) || "";
  const envKey = process.env.GEMINI_API_KEY?.trim() || "";
  const model = sanitizeGeminiModel(runtime?.model || process.env.GEMINI_MODEL);

  if (runtimeKey) {
    return {
      apiKey: runtimeKey,
      model,
      enabled: runtime?.enabled !== false,
      source: "runtime",
    };
  }
  if (envKey) {
    return {
      apiKey: envKey,
      model,
      enabled: runtime?.enabled !== false,
      source: "env",
    };
  }
  return {
    apiKey: "",
    model,
    enabled: false,
    source: "none",
  };
}

export async function saveGeminiRuntimeConfig(input: {
  apiKey?: string;
  model?: string;
  enabled?: boolean;
}): Promise<void> {
  const existing = (await getKvJson<StoredGeminiConfig>(GEMINI_RUNTIME_KV_KEY).catch(() => null)) || {};
  const next: StoredGeminiConfig = {
    ...existing,
    model: input.model ? sanitizeGeminiModel(input.model) : existing.model,
    enabled: typeof input.enabled === "boolean" ? input.enabled : existing.enabled ?? true,
    updatedAt: new Date().toISOString(),
  };
  if (typeof input.apiKey === "string" && input.apiKey.trim()) {
    next.apiKey = encryptTokenAtRest(input.apiKey.trim());
  }
  await setKvJson(GEMINI_RUNTIME_KV_KEY, next);
  await setKvJson(AI_QUEUE_STATE_KV_KEY, {
    lastRunAt: new Date().toISOString(),
    lastError: "",
    rateLimitedUntil: "",
  }).catch(() => {});
}

export async function clearGeminiRuntimeConfig(): Promise<void> {
  await setKvJson(GEMINI_RUNTIME_KV_KEY, { updatedAt: new Date().toISOString() });
}

export async function testGeminiConnection(
  apiKey: string,
  model: string
): Promise<{ ok: boolean; status: number; message: string }> {
  const cleanKey = apiKey.trim();
  const safeModel = sanitizeGeminiModel(model);
  if (!cleanKey) {
    return { ok: false, status: 400, message: "API key Google AI Studio wajib diisi." };
  }
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(safeModel)}`,
      {
        headers: { "x-goog-api-key": cleanKey },
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      }
    );
    const body = (await res.json().catch(() => null)) as {
      displayName?: string;
      name?: string;
      error?: { message?: string };
    } | null;
    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        message: body?.error?.message || `Google AI Studio mengembalikan HTTP ${res.status}.`,
      };
    }
    return {
      ok: true,
      status: 200,
      message: `Terhubung ke model ${body?.displayName || safeModel}.`,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: err instanceof Error ? err.message : "Gagal menghubungi Google AI Studio.",
    };
  }
}

export function buildGeminiSentimentPrompt(items: AiQueueItemInput[]): string {
  const serialized = items.map((item) => ({
    id: item.id,
    jenis: item.table === "news" ? "berita" : `sosmed_${item.platform}`,
    teks: item.text.replace(/\s+/g, " ").trim().slice(0, 650),
  }));

  const kaswilGuide = KASWIL_DEFINITIONS.map(
    (d) => `   - "${d.id}" (${d.code} - ${d.shortLabel}): Kel. ${d.kelurahans.join(", ")}.`
  );

  return [
    "Anda adalah analis Media Intelligence Humas Kantor Pertanahan Kota Tangerang Selatan (ATR/BPN).",
    "Tugas: nilai sentimen DAN kriteria wilayah Kaswil (1-6) setiap item secara akurat berdasarkan konteks kalimat bahasa Indonesia (termasuk sarkasme, negasi, pemberantasan pungli/mafia tanah, dan bahasa gaul media sosial).",
    "",
    "Aturan klasifikasi sentimen ketat:",
    "1. 'positif': apresiasi warga, capaian/inovasi/penghargaan Kantah Tangsel, penyerahan sertipikat/PTSL/wakaf, ATAU pemberitaan penindakan/pencegahan/sosialisasi anti-pungli, anti-calo, ungkap kasus mafia tanah (mitigasi positif). Severity WAJIB 'none', is_alert=false.",
    "2. 'netral': informasi jadwal/prosedur/pengumuman tanpa pujian maupun keluhan/konflik. Severity WAJIB 'none', is_alert=false.",
    "3. 'negatif': keluhan layanan lambat/antre/dipersulit/sarkasme/negasi pujian ('tidak cepat', 'kurang ramah', 'lama bet'), demo, gugatan pengadilan/PTUN, tumpang tindih/sertifikat ganda, dugaan pungli/calo/oknum/mafia tanah.",
    "   - severity 'tinggi': unjuk rasa/demo/geruduk, dugaan pungli/calo/korupsi/suap, sertifikat ganda, gugatan PN/PTUN, sengketa Situ Rompong, berkas mandek lama.",
    "   - severity 'sedang': keluhan antrean/lambat/ombudsman/kecewa layanan.",
    "   - severity 'rendah': keluhan ringan atau pertanyaan bernada kecewa.",
    "   - is_alert=true jika perlu atensi humas (negatif sedang/tinggi atau keluhan mendesak).",
    "4. Aturan penentuan kriteria 'kaswil' ('1'..'6' atau 'umum') sesuai daftar 54 kelurahan Kantah Tangsel:",
    ...kaswilGuide,
    "   - Jika teks menyebut kelurahan/kawasan tertentu (misal Pondok Ranji/Situ Rompong -> '6', Bakti Jaya -> '1', Pondok Pucung -> '6', Pondok Cabe Udik -> '5', Jalupang/Jelupang -> '5'), wajib pilih tepat satu kode '1'..'6'.",
    "   - Abaikan alamat Kantor BPN/Kejari di Jl. Letnan Sutopo BSD/Serpong bila lokasi perkara utamanya di kelurahan lain.",
    "   - Jika hanya menyebut Tangsel secara umum tanpa kelurahan/wilayah spesifik (atau konteks 'muncul'/'sawah' bukan nama kelurahan), isi 'umum'.",
    "5. Sertakan 'reason' singkat (maks 120 karakter, bahasa Indonesia) dan 'follow_up_note' singkat bila negatif (kosongkan bila positif/netral).",
    "6. Kembalikan JSON array sesuai skema dengan tepat satu objek untuk setiap 'id' input.",
    "",
    `DATA (${serialized.length} item):`,
    JSON.stringify(serialized),
  ].join("\n");
}

export function parseGeminiBatchResponse(
  rawText: string,
  expectedIds: Set<string>
): AiScoredItemResult[] {
  const parsed = JSON.parse(rawText) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error("Respons AI bukan JSON array.");
  }

  const out: AiScoredItemResult[] = [];
  const seen = new Set<string>();

  for (const row of parsed) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    if (!id || !expectedIds.has(id) || seen.has(id)) continue;
    seen.add(id);

    const rawSent = typeof rec.sentiment === "string" ? rec.sentiment.trim().toLowerCase() : "netral";
    const sentiment: SentimentType =
      rawSent === "positif" || rawSent === "negatif" ? rawSent : "netral";

    const rawSev = typeof rec.severity === "string" ? rec.severity.trim().toLowerCase() : "none";
    const severity: SeverityType =
      sentiment !== "negatif"
        ? "none"
        : rawSev === "tinggi" || rawSev === "sedang" || rawSev === "rendah"
          ? rawSev
          : "sedang";

    const kaswil: KaswilOverrideValue = normalizeKaswilOverride(rec.kaswil) || "umum";

    const isAlert =
      sentiment === "negatif"
        ? Boolean(rec.is_alert) || severity === "tinggi" || severity === "sedang"
        : false;
    const reason =
      typeof rec.reason === "string" ? rec.reason.replace(/\s+/g, " ").trim().slice(0, 160) : "";
    const followUpNote =
      sentiment === "negatif" && typeof rec.follow_up_note === "string"
        ? rec.follow_up_note.replace(/\s+/g, " ").trim().slice(0, 260)
        : "";

    out.push({ id, sentiment, severity, kaswil, isAlert, reason, followUpNote });
  }

  return out;
}

async function fetchPendingQueueBatch(batchSize: number): Promise<AiQueueItemInput[]> {
  const newsLimit = Math.max(1, Math.ceil(batchSize * 0.65));
  const [newsRes, socialRes] = await Promise.all([
    queryDb<{ id: string; platform: string; title: string; summary: string }>(
      `SELECT id, platform, title, summary
       FROM news_items
       WHERE (ai_scored_at IS NULL OR ai_kaswil IS NULL)
         AND sentiment_source <> 'manual'
         AND published_at >= '2026-01-01'
       ORDER BY (ai_scored_at IS NULL) DESC, published_at DESC, created_at DESC
       LIMIT $1`,
      [batchSize]
    ),
    queryDb<{ id: string; platform: string; text: string }>(
      `SELECT id, platform, text
       FROM social_mentions
       WHERE (ai_scored_at IS NULL OR ai_kaswil IS NULL)
         AND sentiment_source <> 'manual'
       ORDER BY (ai_scored_at IS NULL) DESC, published_at DESC, last_synced_at DESC
       LIMIT $1`,
      [batchSize]
    ),
  ]);

  const newsItems: AiQueueItemInput[] = newsRes.rows.map((r) => ({
    id: r.id,
    table: "news",
    platform: r.platform,
    text: r.summary && r.summary !== r.title ? `${r.title} — ${r.summary}` : r.title,
  }));
  const socialItems: AiQueueItemInput[] = socialRes.rows.map((r) => ({
    id: r.id,
    table: "social",
    platform: r.platform,
    text: r.text,
  }));

  const selected: AiQueueItemInput[] = newsItems.slice(0, newsLimit);
  for (const s of socialItems) {
    if (selected.length >= batchSize) break;
    selected.push(s);
  }
  for (const n of newsItems.slice(newsLimit)) {
    if (selected.length >= batchSize) break;
    selected.push(n);
  }
  return selected;
}

async function callGeminiSentimentBatch(
  apiKey: string,
  model: string,
  items: AiQueueItemInput[]
): Promise<{
  ok: true;
  results: AiScoredItemResult[];
  safetyBlocked: boolean;
  usage: { promptTokens: number; outputTokens: number; totalTokens: number };
} | {
  ok: false;
  status: number;
  retryAfterSeconds?: number;
  error: string;
}> {
  const prompt = buildGeminiSentimentPrompt(items);
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          response_mime_type: "application/json",
          response_schema: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                id: { type: "STRING" },
                sentiment: { type: "STRING", enum: ["positif", "netral", "negatif"] },
                severity: { type: "STRING", enum: ["tinggi", "sedang", "rendah", "none"] },
                kaswil: { type: "STRING", enum: ["1", "2", "3", "4", "5", "6", "umum"] },
                is_alert: { type: "BOOLEAN" },
                reason: { type: "STRING" },
                follow_up_note: { type: "STRING" },
              },
              required: [
                "id",
                "sentiment",
                "severity",
                "kaswil",
                "is_alert",
                "reason",
                "follow_up_note",
              ],
            },
          },
        },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    }
  );

  const json = (await res.json().catch(() => null)) as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string }> };
    }>;
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
      totalTokenCount?: number;
    };
    error?: { message?: string };
  } | null;

  if (!res.ok) {
    const retryHdr = Number(res.headers.get("retry-after") || 0);
    return {
      ok: false,
      status: res.status,
      retryAfterSeconds: Number.isFinite(retryHdr) && retryHdr > 0 ? retryHdr : undefined,
      error: json?.error?.message || `Gemini API HTTP ${res.status}`,
    };
  }

  const usage = {
    promptTokens: Math.max(0, Number(json?.usageMetadata?.promptTokenCount || 0)),
    outputTokens: Math.max(0, Number(json?.usageMetadata?.candidatesTokenCount || 0)),
    totalTokens: Math.max(0, Number(json?.usageMetadata?.totalTokenCount || 0)),
  };

  const candidate = json?.candidates?.[0];
  const rawText = candidate?.content?.parts?.[0]?.text || "";
  if (!rawText) {
    if (candidate?.finishReason === "SAFETY") {
      return { ok: true, results: [], safetyBlocked: true, usage };
    }
    return {
      ok: false,
      status: 502,
      error: `Respons Gemini kosong (finishReason=${candidate?.finishReason || "unknown"})`,
    };
  }

  const expectedIds = new Set(items.map((i) => i.id));
  return {
    ok: true,
    results: parseGeminiBatchResponse(rawText, expectedIds),
    safetyBlocked: false,
    usage,
  };
}

export async function recordGeminiUsage(tokens: number, ok: boolean, error?: string): Promise<void> {
  if (!hasDatabaseConfig()) return;
  const prevState = (await getKvJson<AiQueueState>(AI_QUEUE_STATE_KV_KEY).catch(() => null)) || {};
  const todayKey = formatWibDateKey();
  const addedTokens = Math.max(0, Math.round(tokens || 0));
  await setKvJson(AI_QUEUE_STATE_KV_KEY, {
    ...prevState,
    dayKey: todayKey,
    dayRequests: (prevState.dayKey === todayKey ? Number(prevState.dayRequests || 0) : 0) + 1,
    dayTotalTokens:
      (prevState.dayKey === todayKey ? Number(prevState.dayTotalTokens || 0) : 0) + addedTokens,
    totalRequests: Number(prevState.totalRequests || 0) + 1,
    totalTokens: Number(prevState.totalTokens || 0) + addedTokens,
    ...(!ok && error ? { lastError: error.slice(0, 220) } : {}),
  }).catch(() => {});
}

export async function getAiQueueStatus(): Promise<AiQueueStatusPayload> {
  const cfg = await getEffectiveGeminiConfig();
  if (!hasDatabaseConfig()) {
    return {
      configured: Boolean(cfg.apiKey),
      enabled: cfg.enabled,
      source: cfg.source,
      model: cfg.model,
      pendingNews: 0,
      scoredNews: 0,
      pendingSocial: 0,
      scoredSocial: 0,
      pendingTotal: 0,
      scoredTotal: 0,
      running: isAiQueueRunning,
      state: {},
    };
  }

  const [newsCounts, socialCounts, state] = await Promise.all([
    queryDb<{ pending: string; scored: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE (ai_scored_at IS NULL OR ai_kaswil IS NULL) AND sentiment_source <> 'manual' AND published_at >= '2026-01-01')::text AS pending,
         COUNT(*) FILTER (WHERE sentiment_source = 'ai' AND ai_kaswil IS NOT NULL AND published_at >= '2026-01-01')::text AS scored
       FROM news_items`
    ),
    queryDb<{ pending: string; scored: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE (ai_scored_at IS NULL OR ai_kaswil IS NULL) AND sentiment_source <> 'manual')::text AS pending,
         COUNT(*) FILTER (WHERE sentiment_source = 'ai' AND ai_kaswil IS NOT NULL)::text AS scored
       FROM social_mentions`
    ),
    getKvJson<AiQueueState>(AI_QUEUE_STATE_KV_KEY).catch(() => null),
  ]);

  const pendingNews = Number(newsCounts.rows[0]?.pending || 0);
  const scoredNews = Number(newsCounts.rows[0]?.scored || 0);
  const pendingSocial = Number(socialCounts.rows[0]?.pending || 0);
  const scoredSocial = Number(socialCounts.rows[0]?.scored || 0);

  const todayKey = formatWibDateKey();
  const rawState = state || {};
  const normalizedState: AiQueueState = {
    ...rawState,
    dayKey: todayKey,
    dayRequests: rawState.dayKey === todayKey ? Number(rawState.dayRequests || 0) : 0,
    dayTotalTokens: rawState.dayKey === todayKey ? Number(rawState.dayTotalTokens || 0) : 0,
    totalRequests: Number(rawState.totalRequests || 0),
    totalTokens: Number(rawState.totalTokens || 0),
  };

  return {
    configured: Boolean(cfg.apiKey),
    enabled: cfg.enabled,
    source: cfg.source,
    model: cfg.model,
    pendingNews,
    scoredNews,
    pendingSocial,
    scoredSocial,
    pendingTotal: pendingNews + pendingSocial,
    scoredTotal: scoredNews + scoredSocial,
    running: isAiQueueRunning,
    state: normalizedState,
  };
}

/** Proses antrean penilaian sentimen AI via Google AI Studio secara berurutan (batched). */
export async function processAiSentimentQueue(options: {
  batchSize?: number;
  force?: boolean;
} = {}): Promise<AiQueueRunSummary> {
  if (!hasDatabaseConfig()) {
    return { ran: false, ok: true, skippedReason: "no_database", scoredCount: 0, scoredNews: 0, scoredSocial: 0, pendingRemaining: 0 };
  }

  const cfg = await getEffectiveGeminiConfig();
  if (!cfg.apiKey || !cfg.enabled) {
    const status = await getAiQueueStatus();
    return {
      ran: false,
      ok: true,
      skippedReason: cfg.apiKey ? "disabled" : "unconfigured",
      model: cfg.model,
      scoredCount: 0,
      scoredNews: 0,
      scoredSocial: 0,
      pendingRemaining: status.pendingTotal,
    };
  }

  if (isAiQueueRunning) {
    const status = await getAiQueueStatus();
    return {
      ran: false,
      ok: true,
      skippedReason: "already_running",
      model: cfg.model,
      scoredCount: 0,
      scoredNews: 0,
      scoredSocial: 0,
      pendingRemaining: status.pendingTotal,
    };
  }

  const prevState = (await getKvJson<AiQueueState>(AI_QUEUE_STATE_KV_KEY).catch(() => null)) || {};
  if (!options.force && prevState.rateLimitedUntil) {
    const untilMs = Date.parse(prevState.rateLimitedUntil);
    if (Number.isFinite(untilMs) && Date.now() < untilMs) {
      const status = await getAiQueueStatus();
      return {
        ran: false,
        ok: true,
        skippedReason: "rate_limited",
        model: cfg.model,
        scoredCount: 0,
        scoredNews: 0,
        scoredSocial: 0,
        pendingRemaining: status.pendingTotal,
      };
    }
  }

  const batchSize = Math.max(1, Math.min(20, Math.round(options.batchSize || 10)));
  isAiQueueRunning = true;

  try {
    const beforeStatus = await getAiQueueStatus();
    if (beforeStatus.pendingTotal === 0) {
      return {
        ran: false,
        ok: true,
        skippedReason: "queue_empty",
        model: cfg.model,
        queuedBefore: 0,
        scoredCount: 0,
        scoredNews: 0,
        scoredSocial: 0,
        pendingRemaining: 0,
      };
    }

    const batch = await fetchPendingQueueBatch(batchSize);
    if (batch.length === 0) {
      return {
        ran: false,
        ok: true,
        skippedReason: "queue_empty",
        model: cfg.model,
        queuedBefore: 0,
        scoredCount: 0,
        scoredNews: 0,
        scoredSocial: 0,
        pendingRemaining: 0,
      };
    }

    const itemById = new Map(batch.map((it) => [it.id, it]));
    let activeModel = cfg.model;
    let callRes = await callGeminiSentimentBatch(cfg.apiKey, activeModel, batch);
    if (
      !callRes.ok &&
      (callRes.status === 503 || callRes.status === 502 || callRes.status === 429 || callRes.status === 0)
    ) {
      const fallbackModel = getFallbackGeminiModel(activeModel);
      if (fallbackModel !== activeModel) {
        const retryRes = await callGeminiSentimentBatch(cfg.apiKey, fallbackModel, batch);
        if (retryRes.ok) {
          activeModel = fallbackModel;
          callRes = retryRes;
        }
      }
    }
    const nowIso = new Date().toISOString();

    if (!callRes.ok) {
      const backoffSec =
        callRes.status === 429
          ? Math.max(300, callRes.retryAfterSeconds || 900)
          : callRes.status === 401 || callRes.status === 403
            ? 1800
            : callRes.status === 503 || callRes.status === 502
              ? 60
              : 180;
      const prevState = beforeStatus.state || {};
      const todayKey = formatWibDateKey();
      await setKvJson(AI_QUEUE_STATE_KV_KEY, {
        ...prevState,
        dayKey: todayKey,
        dayRequests: (prevState.dayKey === todayKey ? Number(prevState.dayRequests || 0) : 0) + 1,
        dayTotalTokens: prevState.dayKey === todayKey ? Number(prevState.dayTotalTokens || 0) : 0,
        totalRequests: Number(prevState.totalRequests || 0) + 1,
        lastRunAt: nowIso,
        lastScoredCount: 0,
        lastError: callRes.error.slice(0, 220),
        rateLimitedUntil: new Date(Date.now() + backoffSec * 1000).toISOString(),
      });
      return {
        ran: true,
        ok: false,
        skippedReason: callRes.status === 429 ? "rate_limited" : "api_error",
        model: activeModel,
        queuedBefore: beforeStatus.pendingTotal,
        scoredCount: 0,
        scoredNews: 0,
        scoredSocial: 0,
        pendingRemaining: beforeStatus.pendingTotal,
        error: callRes.error,
      };
    }

    let scoredNews = 0;
    let scoredSocial = 0;

    await withDbTransaction(async (client) => {
      if (callRes.safetyBlocked && callRes.results.length === 0) {
        for (const item of batch) {
          if (item.table === "news") {
            await client.query(
              `UPDATE news_items
               SET ai_reason = COALESCE(ai_reason, 'Tetap rule-based (filter keamanan API)'),
                   ai_kaswil = COALESCE(ai_kaswil, 'umum'),
                   ai_scored_at = NOW(),
                   updated_at = NOW()
               WHERE id = $1 AND sentiment_source <> 'manual'`,
              [item.id]
            );
          } else {
            await client.query(
              `UPDATE social_mentions
               SET ai_reason = COALESCE(ai_reason, 'Tetap rule-based (filter keamanan API)'),
                   ai_kaswil = COALESCE(ai_kaswil, 'umum'),
                   ai_scored_at = NOW(),
                   last_synced_at = NOW()
               WHERE id = $1 AND sentiment_source <> 'manual'`,
              [item.id]
            );
          }
        }
        return;
      }

      for (const resItem of callRes.results) {
        const meta = itemById.get(resItem.id);
        if (!meta) continue;
        if (meta.table === "news") {
          const upd = await client.query(
            `UPDATE news_items
             SET sentiment = $2,
                 severity = $3,
                 follow_up_note = CASE
                   WHEN $2 = 'negatif' THEN COALESCE(NULLIF($4, ''), follow_up_note)
                   ELSE NULL
                 END,
                 sentiment_source = 'ai',
                 ai_reason = $5,
                 ai_kaswil = $6,
                 ai_scored_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1 AND sentiment_source <> 'manual'`,
            [
              resItem.id,
              resItem.sentiment,
              resItem.severity,
              resItem.followUpNote,
              resItem.reason,
              resItem.kaswil,
            ]
          );
          if ((upd.rowCount ?? 0) > 0) scoredNews += 1;
        } else {
          const upd = await client.query(
            `UPDATE social_mentions
             SET sentiment = $2,
                 severity = $3,
                 is_alert = $4,
                 sentiment_source = 'ai',
                 ai_reason = $5,
                 ai_kaswil = $6,
                 ai_scored_at = NOW(),
                 last_synced_at = NOW()
             WHERE id = $1 AND sentiment_source <> 'manual'`,
            [
              resItem.id,
              resItem.sentiment,
              resItem.severity,
              resItem.isAlert,
              resItem.reason,
              resItem.kaswil,
            ]
          );
          if ((upd.rowCount ?? 0) > 0) scoredSocial += 1;
        }
      }
    });

    const scoredCount = scoredNews + scoredSocial;
    const prevState = beforeStatus.state || {};
    const todayKey = formatWibDateKey();
    const addedTokens = callRes.usage.totalTokens || 0;
    await setKvJson(AI_QUEUE_STATE_KV_KEY, {
      ...prevState,
      dayKey: todayKey,
      dayRequests: (prevState.dayKey === todayKey ? Number(prevState.dayRequests || 0) : 0) + 1,
      dayTotalTokens:
        (prevState.dayKey === todayKey ? Number(prevState.dayTotalTokens || 0) : 0) + addedTokens,
      totalRequests: Number(prevState.totalRequests || 0) + 1,
      totalTokens: Number(prevState.totalTokens || 0) + addedTokens,
      lastRunAt: nowIso,
      lastScoredCount: scoredCount,
      lastError: "",
      rateLimitedUntil: "",
    });
    const afterStatus = await getAiQueueStatus();

    return {
      ran: true,
      ok: true,
      model: activeModel,
      queuedBefore: beforeStatus.pendingTotal,
      scoredCount,
      scoredNews,
      scoredSocial,
      pendingRemaining: afterStatus.pendingTotal,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Gagal memproses antrean AI";
    await setKvJson(AI_QUEUE_STATE_KV_KEY, {
      lastRunAt: new Date().toISOString(),
      lastScoredCount: 0,
      lastError: msg.slice(0, 220),
    }).catch(() => {});
    const status = await getAiQueueStatus().catch(() => ({ pendingTotal: 0 }));
    return {
      ran: true,
      ok: false,
      model: cfg.model,
      scoredCount: 0,
      scoredNews: 0,
      scoredSocial: 0,
      pendingRemaining: status.pendingTotal,
      error: msg,
    };
  } finally {
    isAiQueueRunning = false;
  }
}
