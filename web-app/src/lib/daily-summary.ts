import { getKvJson, hasDatabaseConfig, setKvJson } from "@/lib/db";
import {
  getEffectiveGeminiConfig,
  getFallbackGeminiModel,
  recordGeminiUsage,
} from "@/lib/gemini-sentiment";
import { getGoogleReviewsPayload, type GoogleReviewsResponseData } from "@/lib/google-reviews-serper";
import { classifyNewsKaswil } from "@/lib/kaswil-classification";
import { listNewsItems } from "@/lib/news-store";
import { listPortalDiscoveryState } from "@/lib/portal-discovery";
import {
  getSocialMentionsStats,
  listSocialMentions,
  type SocialMentionsStats,
  type StoredSocialMention,
} from "@/lib/social-mentions-store";
import { getSocialSearchStatus, type SocialSearchStatusPayload } from "@/lib/social-web-search";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatWibDateKey, formatWibDateTime, formatWibLongDate } from "@/lib/wib-time";
import type { GoogleReviewStarBreakdown, NewsItem } from "@/types/news";

export const DAILY_SUMMARY_KV_KEY = "daily_executive_summary";
export const SUMMARY_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
export const SUMMARY_MANUAL_COOLDOWN_MS = 60 * 1000;

export interface SummaryNewsHighlight {
  id: string;
  title: string;
  sourceName: string;
  sourceUrl: string;
  publishedAt: string;
  sentiment: NewsItem["sentiment"];
  severity: NewsItem["severity"];
  kaswilBadge: string;
  isToday: boolean;
}

export interface SummaryMentionHighlight {
  id: string;
  platform: string;
  author: string;
  text: string;
  url: string;
  publishedAt: string;
  sentiment: StoredSocialMention["sentiment"];
  isAlert: boolean;
  isToday: boolean;
}

export interface SummaryReviewHighlight {
  id: string;
  author: string;
  rating: number;
  dateStr: string;
  year: number;
  category: string;
  reviewText: string;
  hasOwnerReply: boolean;
  reviewUrl: string;
}

export interface DailySummarySnapshot {
  todayKey: string;
  todayLabel: string;
  generatedAtWib: string;
  news: {
    todayCount: number;
    hasToday: boolean;
    activeCount: number;
    highCount: number;
    medCount: number;
    lowCount: number;
    posCount: number;
    netCount: number;
    topKaswil: string;
    highlights: SummaryNewsHighlight[];
  };
  socmed: {
    todayCount: number;
    hasToday: boolean;
    publicTotal: number;
    publicAlertCount: number;
    activePlatforms: number;
    highlights: SummaryMentionHighlight[];
  };
  reviews: {
    mode: "live" | "fallback";
    totalOneStar: number;
    unrepliedOneStar: number;
    totalTwoStar: number;
    lowRatingUnreplied: number;
    placeRating: number | null;
    placeRatingCount: number | null;
    starBreakdown: GoogleReviewStarBreakdown | null;
    lastSyncedAtWib: string | null;
    mapsUrl: string;
    highlights: SummaryReviewHighlight[];
  };
  radar: {
    lastSocialSyncWib: string | null;
    lastReviewSyncWib: string | null;
    serperEstimatedRemaining?: number;
    serperDayUsed?: number;
    pendingDomainsCount?: number;
  };
}

export interface DailyExecutiveNarrative {
  source: "ai" | "fallback";
  headline: string;
  summary: string;
  priorities: string[];
  model?: string;
  generatedAt: string;
  generatedAtWib: string;
  dayKey: string;
  cached: boolean;
  fallbackReason?: string;
}

interface StoredNarrativeCache {
  dayKey: string;
  headline: string;
  summary: string;
  priorities: string[];
  model: string;
  generatedAt: string;
}

export interface DailySummaryResponse {
  snapshot: DailySummarySnapshot;
  narrative: DailyExecutiveNarrative;
  waBriefing: string;
  aiConfigured: boolean;
  aiEnabled: boolean;
}

let inFlightNarrative: Promise<DailyExecutiveNarrative> | null = null;

function cleanText(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  return raw.replace(/\u2014/g, ", ").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function isDateKeyMatch(publishedAt: string, todayKey: string): boolean {
  return typeof publishedAt === "string" && publishedAt.trim().startsWith(todayKey);
}

export function buildDailySummarySnapshot(input: {
  news: NewsItem[];
  publicMentions: StoredSocialMention[];
  mentionStats: SocialMentionsStats;
  reviewsPayload: GoogleReviewsResponseData;
  serperStatus: SocialSearchStatusPayload;
  pendingDomainsCount: number;
  includeAdminMeta?: boolean;
  now?: Date;
}): DailySummarySnapshot {
  const now = input.now ?? new Date();
  const todayKey = formatWibDateKey(now);
  const todayLabel = formatWibLongDate(now);
  const generatedAtWib = formatWibDateTime(now);

  const activeNews = input.news.filter((n) => n.status !== "resolved");
  let todayNewsCount = 0;
  let highCount = 0;
  let medCount = 0;
  let lowCount = 0;
  let posCount = 0;
  let netCount = 0;
  const kaswilCounts = new Map<string, number>();

  for (const item of activeNews) {
    if (isDateKeyMatch(item.publishedAt, todayKey)) todayNewsCount += 1;
    if (item.sentiment === "negatif") {
      if (item.severity === "tinggi") highCount += 1;
      else if (item.severity === "sedang") medCount += 1;
      else lowCount += 1;
      const kw = classifyNewsKaswil(item).badgeLabel;
      if (kw && !/umum/i.test(kw)) {
        kaswilCounts.set(kw, (kaswilCounts.get(kw) || 0) + 1);
      }
    } else if (item.sentiment === "positif") {
      posCount += 1;
    } else {
      netCount += 1;
    }
  }

  let topKaswil = "";
  let topKaswilCount = 0;
  for (const [label, cnt] of kaswilCounts.entries()) {
    if (cnt > topKaswilCount) {
      topKaswil = label;
      topKaswilCount = cnt;
    }
  }

  const severityRank = (item: NewsItem): number => {
    if (item.sentiment === "negatif" && item.severity === "tinggi") return 0;
    if (item.sentiment === "negatif" && item.severity === "sedang") return 1;
    if (item.sentiment === "negatif") return 2;
    if (item.sentiment === "netral") return 3;
    return 4;
  };

  const newsHighlights: SummaryNewsHighlight[] = [...activeNews]
    .sort((a, b) => {
      const aToday = isDateKeyMatch(a.publishedAt, todayKey) ? 0 : 1;
      const bToday = isDateKeyMatch(b.publishedAt, todayKey) ? 0 : 1;
      if (todayNewsCount > 0 && aToday !== bToday) return aToday - bToday;
      const sevDiff = severityRank(a) - severityRank(b);
      if (sevDiff !== 0) return sevDiff;
      return b.publishedAt.localeCompare(a.publishedAt);
    })
    .slice(0, 5)
    .map((item) => ({
      id: item.id,
      title: item.title,
      sourceName: item.sourceName,
      sourceUrl: sanitizeExternalHttpUrl(item.sourceUrl) || "",
      publishedAt: item.publishedAt,
      sentiment: item.sentiment,
      severity: item.severity,
      kaswilBadge: classifyNewsKaswil(item).badgeLabel,
      isToday: isDateKeyMatch(item.publishedAt, todayKey),
    }));

  const publicTotal = Number(input.mentionStats.bySourceType?.public || 0) +
    Number(input.mentionStats.bySourceType?.manual || 0);
  let publicAlertCount = 0;
  let activePlatforms = 0;
  for (const stats of Object.values(input.mentionStats.byPlatformSource || {})) {
    publicAlertCount += Number(stats.alertPublicCount || 0);
    if (Number(stats.publicCount || 0) > 0) activePlatforms += 1;
  }

  let todayMentionsCount = 0;
  for (const m of input.publicMentions) {
    if (isDateKeyMatch(m.publishedAt, todayKey)) todayMentionsCount += 1;
  }

  const mentionHighlights: SummaryMentionHighlight[] = [...input.publicMentions]
    .sort((a, b) => {
      const aToday = isDateKeyMatch(a.publishedAt, todayKey) ? 0 : 1;
      const bToday = isDateKeyMatch(b.publishedAt, todayKey) ? 0 : 1;
      if (todayMentionsCount > 0 && aToday !== bToday) return aToday - bToday;
      if (a.isAlert !== b.isAlert) return a.isAlert ? -1 : 1;
      return b.publishedAt.localeCompare(a.publishedAt);
    })
    .slice(0, 4)
    .map((m) => ({
      id: m.id,
      platform: m.platform,
      author: m.authorHandle || m.authorName || "Warganet",
      text: cleanText(m.text, 200),
      url: sanitizeExternalHttpUrl(m.url) || "",
      publishedAt: m.publishedAt,
      sentiment: m.sentiment,
      isAlert: m.isAlert,
      isToday: isDateKeyMatch(m.publishedAt, todayKey),
    }));

  const oneStarReviews = input.reviewsPayload.reviews || [];
  const unrepliedOneStar = oneStarReviews.filter((r) => !r.hasOwnerReply).length;
  const fullReviewSource =
    input.reviewsPayload.allReviews && input.reviewsPayload.allReviews.length > 0
      ? input.reviewsPayload.allReviews
      : oneStarReviews;
  const lowRatingReviews = fullReviewSource.filter((r) => Math.round(r.rating || 1) <= 2);
  const totalTwoStar = lowRatingReviews.filter((r) => Math.round(r.rating || 1) === 2).length;
  const lowRatingUnrepliedList = lowRatingReviews.filter((r) => !r.hasOwnerReply);
  const reviewPool = [...(lowRatingUnrepliedList.length > 0 ? lowRatingUnrepliedList : lowRatingReviews)].sort(
    (a, b) => {
      const ams = a.isoDate ? Date.parse(a.isoDate) : 0;
      const bms = b.isoDate ? Date.parse(b.isoDate) : 0;
      if (ams !== bms) return bms - ams;
      return (a.rating || 1) - (b.rating || 1);
    }
  );
  const reviewHighlights: SummaryReviewHighlight[] = reviewPool.slice(0, 4).map((r) => ({
    id: r.id,
    author: r.author,
    rating: Math.round(r.rating || 1),
    dateStr: r.dateStr,
    year: r.year,
    category: r.category,
    reviewText: cleanText(r.reviewText, 200),
    hasOwnerReply: Boolean(r.hasOwnerReply),
    reviewUrl: sanitizeExternalHttpUrl(r.reviewUrl) || sanitizeExternalHttpUrl(input.reviewsPayload.place.mapsUrl) || "",
  }));

  const lastSocialSyncWib = input.serperStatus.state?.lastRunAt
    ? formatWibDateTime(input.serperStatus.state.lastRunAt)
    : null;

  return {
    todayKey,
    todayLabel,
    generatedAtWib,
    news: {
      todayCount: todayNewsCount,
      hasToday: todayNewsCount > 0,
      activeCount: activeNews.length,
      highCount,
      medCount,
      lowCount,
      posCount,
      netCount,
      topKaswil,
      highlights: newsHighlights,
    },
    socmed: {
      todayCount: todayMentionsCount,
      hasToday: todayMentionsCount > 0,
      publicTotal: publicTotal || input.publicMentions.length,
      publicAlertCount,
      activePlatforms,
      highlights: mentionHighlights,
    },
    reviews: {
      mode: input.reviewsPayload.mode,
      totalOneStar: oneStarReviews.length,
      unrepliedOneStar,
      totalTwoStar,
      lowRatingUnreplied: lowRatingUnrepliedList.length,
      placeRating: input.reviewsPayload.place.rating,
      placeRatingCount: input.reviewsPayload.place.ratingCount,
      starBreakdown: input.reviewsPayload.starBreakdown ?? null,
      lastSyncedAtWib: input.reviewsPayload.lastSyncedAtWib,
      mapsUrl: sanitizeExternalHttpUrl(input.reviewsPayload.place.mapsUrl) || "",
      highlights: reviewHighlights,
    },
    radar: {
      lastSocialSyncWib,
      lastReviewSyncWib: input.reviewsPayload.lastSyncedAtWib,
      ...(input.includeAdminMeta
        ? {
            serperEstimatedRemaining: input.serperStatus.usage?.estimatedRemaining,
            serperDayUsed: input.serperStatus.usage?.dayUsed ?? 0,
            pendingDomainsCount: input.pendingDomainsCount,
          }
        : {}),
    },
  };
}

export function buildFallbackNarrative(
  snapshot: DailySummarySnapshot,
  fallbackReason?: string
): DailyExecutiveNarrative {
  const { news, socmed, reviews, todayKey, generatedAtWib } = snapshot;

  const headline =
    news.highCount > 0
      ? `${news.highCount} isu berita prioritas tinggi & ${socmed.publicAlertCount} alert medsos perlu atensi`
      : socmed.publicAlertCount > 0 || reviews.unrepliedOneStar > 0
        ? `${socmed.publicAlertCount} alert medsos & ${reviews.unrepliedOneStar} ulasan bintang 1 menunggu tindak lanjut`
        : "Kondisi pantauan publik terpantau stabil hari ini";

  const newsPart = news.hasToday
    ? `Hari ini tercatat ${news.todayCount} berita baru dari total ${news.activeCount} pantauan aktif (${news.highCount} Tinggi, ${news.medCount} Sedang, ${news.lowCount} Rendah, ${news.posCount} Positif).`
    : `Belum ada berita baru bertanggal hari ini; dari total ${news.activeCount} pantauan aktif terdapat ${news.highCount} isu Tinggi, ${news.medCount} Sedang, ${news.lowCount} Rendah, dan ${news.posCount} Positif${news.topKaswil ? `, dengan sorotan terbanyak di ${news.topKaswil}` : ""}.`;

  const socmedPart = socmed.hasToday
    ? `Di media sosial, terpantau ${socmed.todayCount} mention publik baru (${socmed.publicAlertCount} total alert dari ${socmed.publicTotal} mention publik).`
    : `Di media sosial, tercatat ${socmed.publicTotal} mention publik lintas ${socmed.activePlatforms} platform aktif (${socmed.publicAlertCount} bertanda alert).`;

  const reviewPart = `Pada Google Maps, tercatat ${reviews.totalOneStar} ulasan bintang 1 dengan ${reviews.unrepliedOneStar} ulasan belum dibalas${reviews.placeRating !== null ? ` (rating ${reviews.placeRating.toFixed(1)})` : ""}.`;

  const priorities: string[] = [];
  if (news.highlights[0]) {
    priorities.push(
      `Tinjau isu berita "${cleanText(news.highlights[0].title, 95)}" (${news.highlights[0].sourceName}).`
    );
  }
  if (socmed.publicAlertCount > 0 && socmed.highlights[0]) {
    priorities.push(
      `Cek mention alert ${socmed.highlights[0].platform} dari ${socmed.highlights[0].author} untuk verifikasi respons humas.`
    );
  }
  if (reviews.unrepliedOneStar > 0) {
    priorities.push(
      `Siapkan balasan resmi untuk ${reviews.unrepliedOneStar} ulasan bintang 1 Google Maps yang belum dibalas.`
    );
  }
  if (priorities.length === 0) {
    priorities.push("Lanjutkan pemantauan berkala dan perbarui radar bila ada laporan lapangan baru.");
  }

  return {
    source: "fallback",
    headline,
    summary: `${newsPart} ${socmedPart} ${reviewPart}`,
    priorities: priorities.slice(0, 3),
    generatedAt: new Date().toISOString(),
    generatedAtWib,
    dayKey: todayKey,
    cached: false,
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}

export function parseExecutiveNarrativeJson(rawText: string): {
  headline: string;
  summary: string;
  priorities: string[];
} {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const headline = cleanText(parsed?.headline, 120);
  const summary = cleanText(parsed?.summary, 520);
  const rawPriorities = Array.isArray(parsed?.priorities) ? parsed.priorities : [];
  const priorities = rawPriorities
    .map((p) => cleanText(p, 160))
    .filter(Boolean)
    .slice(0, 3);

  if (!headline || !summary) {
    throw new Error("Struktur narasi AI tidak lengkap.");
  }
  return { headline, summary, priorities };
}

function buildExecutivePrompt(snapshot: DailySummarySnapshot): string {
  const compactData = {
    tanggal: snapshot.todayLabel,
    portal_web: {
      berita_hari_ini: snapshot.news.todayCount,
      total_aktif: snapshot.news.activeCount,
      tinggi: snapshot.news.highCount,
      sedang: snapshot.news.medCount,
      rendah: snapshot.news.lowCount,
      positif: snapshot.news.posCount,
      netral: snapshot.news.netCount,
      wilayah_dominan: snapshot.news.topKaswil || "Umum",
      sorotan: snapshot.news.highlights.map((h) => ({
        judul: h.title,
        sumber: h.sourceName,
        sentimen: h.sentiment,
        severity: h.severity,
        wilayah: h.kaswilBadge,
        hari_ini: h.isToday,
      })),
    },
    socmed_publik: {
      mention_hari_ini: snapshot.socmed.todayCount,
      total_publik: snapshot.socmed.publicTotal,
      total_alert: snapshot.socmed.publicAlertCount,
      sorotan: snapshot.socmed.highlights.map((m) => ({
        platform: m.platform,
        akun: m.author,
        alert: m.isAlert,
        sentimen: m.sentiment,
        cuplikan: m.text.slice(0, 140),
        hari_ini: m.isToday,
      })),
    },
    google_review: {
      rating: snapshot.reviews.placeRating,
      total_bintang_1: snapshot.reviews.totalOneStar,
      belum_dibalas: snapshot.reviews.unrepliedOneStar,
      contoh_ulasan: snapshot.reviews.highlights.map((r) => ({
        kategori: r.category,
        belum_dibalas: !r.hasOwnerReply,
        cuplikan: r.reviewText.slice(0, 120),
      })),
    },
  };

  return [
    "Anda adalah analis humas senior Kantor Pertanahan Kota Tangerang Selatan (ATR/BPN).",
    "Buat ringkasan eksekutif singkat berbahasa Indonesia berdasarkan DATA JSON berikut.",
    "Aturan wajib:",
    "1. Jangan mengarang angka atau fakta di luar DATA JSON.",
    "2. Jika berita_hari_ini = 0 atau mention_hari_ini = 0, sebutkan secara jujur dan fokuskan kesimpulan pada tunggakan isu aktif teratas.",
    "3. Jangan gunakan tanda em dash; gunakan koma atau titik.",
    "4. Kembalikan JSON dengan field:",
    "   - headline: 1 kalimat ringkas fokus utama (maks 105 karakter).",
    "   - summary: 2-3 kalimat padat merangkum kondisi Portal Web, Socmed, dan Google Review (maks 440 karakter).",
    "   - priorities: tepat 3 poin aksi singkat konkret untuk tim Humas/Pimpinan hari ini.",
    "",
    `DATA: ${JSON.stringify(compactData)}`,
  ].join("\n");
}

async function callGeminiNarrative(
  apiKey: string,
  model: string,
  snapshot: DailySummarySnapshot
): Promise<{
  ok: true;
  data: { headline: string; summary: string; priorities: string[] };
  tokens: number;
} | {
  ok: false;
  status: number;
  error: string;
}> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildExecutivePrompt(snapshot) }] }],
          generationConfig: {
            temperature: 0.2,
            response_mime_type: "application/json",
            response_schema: {
              type: "OBJECT",
              properties: {
                headline: { type: "STRING" },
                summary: { type: "STRING" },
                priorities: { type: "ARRAY", items: { type: "STRING" } },
              },
              required: ["headline", "summary", "priorities"],
            },
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      }
    );

    const json = (await res.json().catch(() => null)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
      error?: { message?: string };
    } | null;

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        error: json?.error?.message || `HTTP ${res.status}`,
      };
    }

    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const parsed = parseExecutiveNarrativeJson(rawText);
    const tokens = Math.max(0, Number(json?.usageMetadata?.totalTokenCount || 0));
    return { ok: true, data: parsed, tokens };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Gagal memanggil Gemini AI",
    };
  }
}

export function isSummaryCacheValid(
  cached: StoredNarrativeCache | null,
  todayKey: string,
  nowMs: number = Date.now()
): boolean {
  if (!cached || cached.dayKey !== todayKey || !cached.summary || !cached.headline) {
    return false;
  }
  const ts = Date.parse(cached.generatedAt);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts < SUMMARY_CACHE_TTL_MS;
}

export async function resolveExecutiveNarrative(
  snapshot: DailySummarySnapshot,
  options: { force?: boolean; autoGenerateAi?: boolean } = {}
): Promise<{
  narrative: DailyExecutiveNarrative;
  aiConfigured: boolean;
  aiEnabled: boolean;
}> {
  const cfg = await getEffectiveGeminiConfig();
  const aiConfigured = Boolean(cfg.apiKey);
  const aiEnabled = cfg.enabled;

  const cached = hasDatabaseConfig()
    ? await getKvJson<StoredNarrativeCache>(DAILY_SUMMARY_KV_KEY).catch(() => null)
    : null;

  if (!options.force && isSummaryCacheValid(cached, snapshot.todayKey) && cached) {
    return {
      narrative: {
        source: "ai",
        headline: cached.headline,
        summary: cached.summary,
        priorities: Array.isArray(cached.priorities) ? cached.priorities.slice(0, 3) : [],
        model: cached.model,
        generatedAt: cached.generatedAt,
        generatedAtWib: formatWibDateTime(cached.generatedAt),
        dayKey: cached.dayKey,
        cached: true,
      },
      aiConfigured,
      aiEnabled,
    };
  }

  if (options.force && cached) {
    const lastMs = Date.parse(cached.generatedAt);
    if (Number.isFinite(lastMs) && Date.now() - lastMs < SUMMARY_MANUAL_COOLDOWN_MS) {
      return {
        narrative: {
          source: "ai",
          headline: cached.headline,
          summary: cached.summary,
          priorities: Array.isArray(cached.priorities) ? cached.priorities.slice(0, 3) : [],
          model: cached.model,
          generatedAt: cached.generatedAt,
          generatedAtWib: formatWibDateTime(cached.generatedAt),
          dayKey: cached.dayKey,
          cached: true,
        },
        aiConfigured,
        aiEnabled,
      };
    }
  }

  if (!aiConfigured || !aiEnabled || (!options.autoGenerateAi && !options.force)) {
    const reason = !aiConfigured
      ? "Gemini AI belum dikonfigurasi; menampilkan kesimpulan otomatis berbasis aturan."
      : !aiEnabled
        ? "Gemini AI sedang dinonaktifkan; menampilkan kesimpulan otomatis berbasis aturan."
        : undefined;
    return {
      narrative: buildFallbackNarrative(snapshot, reason),
      aiConfigured,
      aiEnabled,
    };
  }

  if (inFlightNarrative) {
    const narrative = await inFlightNarrative;
    return { narrative, aiConfigured, aiEnabled };
  }

  inFlightNarrative = (async (): Promise<DailyExecutiveNarrative> => {
    let activeModel = cfg.model;
    let res = await callGeminiNarrative(cfg.apiKey, activeModel, snapshot);
    if (!res.ok && (res.status === 503 || res.status === 502 || res.status === 429 || res.status === 0)) {
      const fallbackModel = getFallbackGeminiModel(activeModel);
      if (fallbackModel !== activeModel) {
        const retry = await callGeminiNarrative(cfg.apiKey, fallbackModel, snapshot);
        if (retry.ok) {
          activeModel = fallbackModel;
          res = retry;
        }
      }
    }

    if (!res.ok) {
      await recordGeminiUsage(0, false, res.error);
      if (cached && cached.headline && cached.summary) {
        return {
          source: "ai",
          headline: cached.headline,
          summary: cached.summary,
          priorities: Array.isArray(cached.priorities) ? cached.priorities.slice(0, 3) : [],
          model: cached.model,
          generatedAt: cached.generatedAt,
          generatedAtWib: formatWibDateTime(cached.generatedAt),
          dayKey: cached.dayKey,
          cached: true,
          fallbackReason: "Pembaruan Gemini AI gagal sementara; menampilkan narasi tersimpan terakhir.",
        };
      }
      return buildFallbackNarrative(
        snapshot,
        "Narasi Gemini AI sementara belum tersedia; menampilkan kesimpulan otomatis berbasis aturan."
      );
    }

    await recordGeminiUsage(res.tokens, true);
    const nowIso = new Date().toISOString();
    const record: StoredNarrativeCache = {
      dayKey: snapshot.todayKey,
      headline: res.data.headline,
      summary: res.data.summary,
      priorities: res.data.priorities,
      model: activeModel,
      generatedAt: nowIso,
    };
    if (hasDatabaseConfig()) {
      await setKvJson(DAILY_SUMMARY_KV_KEY, record).catch(() => {});
    }

    return {
      source: "ai",
      headline: record.headline,
      summary: record.summary,
      priorities: record.priorities,
      model: record.model,
      generatedAt: record.generatedAt,
      generatedAtWib: formatWibDateTime(record.generatedAt),
      dayKey: record.dayKey,
      cached: false,
    };
  })().finally(() => {
    inFlightNarrative = null;
  });

  const narrative = await inFlightNarrative;
  return { narrative, aiConfigured, aiEnabled };
}

export function buildCombinedWaBriefing(
  snapshot: DailySummarySnapshot,
  narrative: DailyExecutiveNarrative
): string {
  const lines = [
    `*RINGKASAN HARIAN SENTRA SULTAN*`,
    `Kantah Kota Tangerang Selatan`,
    `Tanggal: ${snapshot.todayLabel}`,
    "",
    `*${narrative.headline}*`,
    narrative.summary,
    "",
    `*Portal Web*`,
    `- Berita baru hari ini: ${snapshot.news.todayCount}`,
    `- Pantauan aktif: ${snapshot.news.activeCount} (Tinggi ${snapshot.news.highCount}, Sedang ${snapshot.news.medCount}, Rendah ${snapshot.news.lowCount}, Positif ${snapshot.news.posCount})`,
    "",
    `*Socmed Publik*`,
    `- Mention baru hari ini: ${snapshot.socmed.todayCount}`,
    `- Total mention publik: ${snapshot.socmed.publicTotal} (${snapshot.socmed.publicAlertCount} alert)`,
    "",
    `*Google Review*`,
    `- Rating Maps: ${snapshot.reviews.placeRating !== null ? `${snapshot.reviews.placeRating.toFixed(1)}/5` : "-"}`,
    `- Ulasan bintang 1: ${snapshot.reviews.totalOneStar} (${snapshot.reviews.unrepliedOneStar} belum dibalas)`,
  ];

  if (narrative.priorities.length > 0) {
    lines.push("", "*Prioritas Tindak Lanjut*");
    narrative.priorities.forEach((p, idx) => {
      lines.push(`${idx + 1}. ${p}`);
    });
  }

  return lines.join("\n");
}

export async function buildDailySummaryResponse(options: {
  includeAdminMeta?: boolean;
  force?: boolean;
  autoGenerateAi?: boolean;
} = {}): Promise<DailySummaryResponse> {
  const [news, publicMentions, mentionStats, reviewsPayload, serperStatus, discovery] =
    await Promise.all([
      listNewsItems().catch(() => []),
      listSocialMentions({ sourceTypes: ["public", "manual"], limit: 120 }).catch(() => []),
      getSocialMentionsStats().catch(() => ({
        total: 0,
        byPlatform: {},
        byKind: {},
        bySourceType: {},
        byPlatformSource: {},
      })),
      getGoogleReviewsPayload({ forceRefresh: false }),
      getSocialSearchStatus().catch(() => ({
        configured: false,
        enabled: false,
        provider: "serper" as const,
        source: "none" as const,
        state: {},
        usage: { usedSinceBaseline: 0, dayUsed: 0, monthUsed: 0, totalUsed: 0 },
      })),
      options.includeAdminMeta
        ? listPortalDiscoveryState().catch(() => ({ pending: [], nationalDomains: [], customNationalDomains: [] }))
        : Promise.resolve({ pending: [], nationalDomains: [], customNationalDomains: [] }),
    ]);

  const snapshot = buildDailySummarySnapshot({
    news,
    publicMentions,
    mentionStats,
    reviewsPayload,
    serperStatus,
    pendingDomainsCount: discovery.pending.length,
    includeAdminMeta: options.includeAdminMeta,
  });

  const { narrative, aiConfigured, aiEnabled } = await resolveExecutiveNarrative(snapshot, {
    force: options.force,
    autoGenerateAi: options.autoGenerateAi,
  });

  return {
    snapshot,
    narrative,
    waBriefing: buildCombinedWaBriefing(snapshot, narrative),
    aiConfigured,
    aiEnabled,
  };
}
