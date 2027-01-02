import { createHash } from "crypto";
import { getKvJson, hasDatabaseConfig, setKvJson } from "@/lib/db";
import {
  getEffectiveSocialSearchConfig,
  recordSerperCreditsUsed,
} from "@/lib/social-web-search";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatWibDateTime, formatWibLongDate } from "@/lib/wib-time";
import {
  GOOGLE_MAPS_DIRECT_PLACE_URL,
  GOOGLE_REVIEWS_BINTANG_SATU,
  type GoogleReviewItem,
  type GoogleReviewStarBreakdown,
} from "@/types/news";

export const KANTAH_TANGSEL_PLACE_QUERY = "Kantor Pertanahan Kota Tangerang Selatan";
export const KANTAH_TANGSEL_DEFAULT_CID = "11722763187445436864";
export const KANTAH_TANGSEL_DEFAULT_PLACE_ID = "ChIJ8SMKvi3laS4RwBG2VQKfr6I";
const GOOGLE_REVIEWS_CACHE_KV_KEY = "google_reviews_serper_cache";
const SYNC_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 jam (1x/hari, Opsi B histogram ★1-★5)
const MAX_REVIEW_PAGES = 20; // pengaman agar pagination ★1-★4 tidak terpotong sebelum ketemu ★5

export interface GoogleReviewsPlaceMeta {
  title: string;
  address?: string;
  cid: string;
  placeId: string;
  rating: number | null;
  ratingCount: number | null;
  mapsUrl: string;
}

export interface GoogleReviewsCacheState {
  place: GoogleReviewsPlaceMeta;
  reviews: GoogleReviewItem[];
  allReviews?: GoogleReviewItem[];
  starBreakdown?: GoogleReviewStarBreakdown | null;
  lastSyncedAt: string | null;
  lastSyncedAtWib: string | null;
  lastError?: string;
  pagesFetched?: number;
}

export interface GoogleReviewsResponseData {
  mode: "live" | "fallback";
  configured: boolean;
  place: GoogleReviewsPlaceMeta;
  reviews: GoogleReviewItem[];
  allReviews?: GoogleReviewItem[];
  starBreakdown?: GoogleReviewStarBreakdown | null;
  lastSyncedAt: string | null;
  lastSyncedAtWib: string | null;
  error?: string;
}

const DEFAULT_PLACE_META: GoogleReviewsPlaceMeta = {
  title: KANTAH_TANGSEL_PLACE_QUERY,
  cid: KANTAH_TANGSEL_DEFAULT_CID,
  placeId: KANTAH_TANGSEL_DEFAULT_PLACE_ID,
  rating: null,
  ratingCount: null,
  mapsUrl: GOOGLE_MAPS_DIRECT_PLACE_URL,
};

let inFlightSync: Promise<GoogleReviewsResponseData> | null = null;

export function classifyGoogleReviewCategory(text: string): GoogleReviewItem["category"] {
  const lower = text.toLowerCase();
  if (/\b(calo|pungli|oknum|suap|pelicin|uang tambahan|tarif liar|perantara|mafia)\b/.test(lower)) {
    return "Oknum / Calo";
  }
  if (/\b(ptsl|sengketa|tumpang tindih|overlapping|gugat|ukur|juru ukur|batas bidang|waris)\b/.test(lower)) {
    return "PTSL & Sengketa";
  }
  if (/\b(roya|balik nama|lambat|lama|bulan|tahun|berkas|mandek|molor|tidak selesai|belum selesai|sertipikat|sertifikat)\b/.test(lower)) {
    return "Waktu Berkas (Roya/Balik Nama)";
  }
  if (/\b(antre|antri|antrean|loket|parkir|e-?ticket|kuota|pelataran|ruang tunggu|nomor)\b/.test(lower)) {
    return "Antrean & Loket";
  }
  if (/\b(judes|kasar|ramah|whatsapp|wa |telepon|telpon|respon|respons|komunikasi|informasi|cs |petugas|bot|slow respon|diangkat)\b/.test(lower)) {
    return "Petugas & Komunikasi";
  }
  return "Pelayanan Umum";
}

export function buildGoogleReviewGuidance(
  category: GoogleReviewItem["category"],
  author: string,
  rating: number = 1
): { recommendedAction: string; draftReply: string } {
  const greeting = author && author !== "Pengulas Google" ? `Halo ${author}` : "Halo Bapak/Ibu";
  if (rating >= 4) {
    return {
      recommendedAction:
        "Sampaikan ucapan terima kasih atas apresiasi layanan dan arsipkan sebagai testimoni positif publik.",
      draftReply: `${greeting}, terima kasih atas penilaian bintang ${rating} dan dukungannya terhadap layanan Kantor Pertanahan Kota Tangerang Selatan. Kami terus berkomitmen menghadirkan pelayanan pertanahan yang cepat, transparan, dan profesional.`,
    };
  }
  if (rating === 3) {
    return {
      recommendedAction:
        "Evaluasi catatan pengalaman pemohon agar kualitas layanan dapat meningkat dari ★3 ke ★4-★5.",
      draftReply: `${greeting}, terima kasih atas ulasan dan masukan yang konstruktif. Apabila ada bagian layanan yang masih dapat kami tingkatkan, silakan sampaikan melalui DM Instagram @kantahtangsel agar menjadi bahan evaluasi tim kami.`,
    };
  }
  switch (category) {
    case "Oknum / Calo":
      return {
        recommendedAction:
          "Verifikasi laporan indikasi percaloan/pungli dengan tim kepatuhan internal dan arahkan pelapor ke kanal pengaduan resmi.",
        draftReply: `${greeting}, terima kasih atas masukannya. Kantah Kota Tangerang Selatan berkomitmen memberantas percaloan dan pungli. Mohon sampaikan detail kejadian melalui kanal resmi SP4N-LAPOR! atau DM Instagram @kantahtangsel agar segera kami tindak lanjuti.`,
      };
    case "PTSL & Sengketa":
      return {
        recommendedAction:
          "Koordinasikan pengecekan bidang tanah dan status PTSL/pengukuran dengan Seksi Survei & Pemetaan atau Satgas PTSL.",
        draftReply: `${greeting}, kami memohon maaf atas kendala yang dialami. Terkait layanan PTSL/pengukuran/sengketa, silakan kirimkan nama lengkap, kelurahan, dan nomor berkas melalui DM Instagram @kantahtangsel atau hadir di loket pengaduan pada hari kerja agar tim teknis dapat membantu verifikasi.`,
      };
    case "Waktu Berkas (Roya/Balik Nama)":
      return {
        recommendedAction:
          "Lacak posisi berkas bersama Seksi Penetapan Hak & Pendaftaran dan sampaikan kepastian jadwal penyelesaian kepada pemohon.",
        draftReply: `${greeting}, kami memohon maaf atas keterlambatan proses berkas Anda. Mohon kirimkan nomor berkas dan jenis layanan melalui DM Instagram @kantahtangsel atau WhatsApp pengaduan resmi agar segera kami koordinasikan ke seksi terkait.`,
      };
    case "Antrean & Loket":
      return {
        recommendedAction:
          "Evaluasi alur antrean, kapasitas kuota harian, serta arahkan pemohon mandiri ke layanan prioritas PELATARAN akhir pekan.",
        draftReply: `${greeting}, mohon maaf atas ketidaknyamanan antrean/fasilitas loket kami. Masukan Anda menjadi bahan evaluasi peningkatan layanan kami. Untuk pemohon mandiri tanpa kuasa, layanan PELATARAN juga tersedia pada Sabtu–Minggu.`,
      };
    case "Petugas & Komunikasi":
      return {
        recommendedAction:
          "Lakukan pembinaan hospitality petugas frontline dan pastikan SLA balasan kanal WhatsApp/telepon pengaduan terjaga.",
        draftReply: `${greeting}, kami memohon maaf atas pengalaman komunikasi yang kurang berkenan. Kritik ini segera kami tindak lanjuti untuk evaluasi internal pelayanan. Silakan hubungi DM Instagram @kantahtangsel dengan menyertakan nomor berkas agar kami bantu langsung.`,
      };
    default:
      return {
        recommendedAction:
          "Tinjau konteks keluhan dengan koordinator loket dan tindak lanjuti secara sopan melalui balasan resmi Google Maps.",
        draftReply: `${greeting}, terima kasih atas ulasan dan masukannya. Kami memohon maaf apabila pelayanan kami belum memenuhi harapan Anda. Silakan sampaikan detail kendala melalui DM Instagram @kantahtangsel agar dapat segera kami bantu.`,
      };
  }
}

function getWibYear(date: Date): number {
  const yr = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
    }).format(date)
  );
  return Number.isFinite(yr) && yr >= 2000 ? yr : new Date().getUTCFullYear();
}

export function parseSerperReviewItem(
  raw: unknown,
  fallbackMapsUrl: string = GOOGLE_MAPS_DIRECT_PLACE_URL
): { item: GoogleReviewItem; rating: number } | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const rating = Number(obj.rating);
  if (!Number.isFinite(rating) || rating <= 0) return null;

  const user =
    obj.user && typeof obj.user === "object"
      ? (obj.user as Record<string, unknown>)
      : {};
  const author =
    (typeof user.name === "string" && user.name.trim()) || "Pengulas Google";

  const detailParts: string[] = [];
  const reviewCount = Number(user.reviews);
  const photoCount = Number(user.photos);
  if (Number.isFinite(reviewCount) && reviewCount > 0) {
    detailParts.push(`${reviewCount} ulasan`);
  }
  if (Number.isFinite(photoCount) && photoCount > 0) {
    detailParts.push(`${photoCount} foto`);
  }

  const rawSnippet = typeof obj.snippet === "string" ? obj.snippet.trim() : "";
  const reviewText = rawSnippet || `(Ulasan bintang ${rating} tanpa komentar tertulis)`;

  const rawIso = typeof obj.isoDate === "string" ? obj.isoDate.trim() : "";
  const parsedDateMs = rawIso ? Date.parse(rawIso) : Number.NaN;
  const validDate = Number.isFinite(parsedDateMs) ? new Date(parsedDateMs) : null;
  const rawDateLabel = typeof obj.date === "string" ? obj.date.trim() : "";
  const year = validDate ? getWibYear(validDate) : new Date().getUTCFullYear();
  const dateStr = validDate ? formatWibLongDate(validDate) : rawDateLabel || "Tanggal tidak tersedia";

  const rawId = typeof obj.id === "string" ? obj.id.trim() : "";
  const safeId = rawId
    ? `serper-${rawId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64)}`
    : `serper-gr-${createHash("sha1")
        .update(`${author}|${rawIso || rawDateLabel}|${rawSnippet}`)
        .digest("hex")
        .slice(0, 16)}`;

  const category = classifyGoogleReviewCategory(rawSnippet);
  const { recommendedAction, draftReply } = buildGoogleReviewGuidance(category, author, rating);

  const responseObj =
    obj.response && typeof obj.response === "object"
      ? (obj.response as Record<string, unknown>)
      : null;
  const ownerReply =
    responseObj && typeof responseObj.snippet === "string"
      ? responseObj.snippet.trim()
      : "";
  const hasOwnerReply = Boolean(ownerReply);

  const likesRaw = Number(obj.likes);
  const likes = Number.isFinite(likesRaw) && likesRaw >= 0 ? likesRaw : 0;
  const reviewUrl =
    sanitizeExternalHttpUrl(typeof obj.link === "string" ? obj.link : "") ||
    fallbackMapsUrl;

  return {
    rating,
    item: {
      id: safeId,
      author,
      ...(detailParts.length > 0 ? { authorDetails: detailParts.join(" · ") } : {}),
      year,
      rating,
      dateStr,
      ...(validDate ? { isoDate: validDate.toISOString() } : {}),
      ...(likes > 0 ? { likes } : {}),
      category,
      reviewText,
      officialReply: hasOwnerReply ? ownerReply : draftReply,
      hasOwnerReply,
      status: hasOwnerReply ? "selesai" : "perlu_tindak_lanjut",
      recommendedAction,
      reviewUrl,
    },
  };
}

function sortReviewsNewestFirst(items: GoogleReviewItem[]): GoogleReviewItem[] {
  return [...items].sort((a, b) => {
    const ams = a.isoDate ? Date.parse(a.isoDate) : 0;
    const bms = b.isoDate ? Date.parse(b.isoDate) : 0;
    if (ams !== bms) return bms - ams;
    if (a.year !== b.year) return b.year - a.year;
    return a.id.localeCompare(b.id);
  });
}

async function fetchSerperPlaceMeta(apiKey: string): Promise<GoogleReviewsPlaceMeta> {
  try {
    const res = await fetch("https://google.serper.dev/maps", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify({
        q: KANTAH_TANGSEL_PLACE_QUERY,
        gl: "id",
        hl: "id",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return DEFAULT_PLACE_META;
    await recordSerperCreditsUsed(1);
    const json = (await res.json().catch(() => null)) as {
      places?: Array<Record<string, unknown>>;
    } | null;
    const first = Array.isArray(json?.places) ? json.places[0] : null;
    if (!first) return DEFAULT_PLACE_META;

    const cid =
      typeof first.cid === "string" && first.cid.trim()
        ? first.cid.trim()
        : KANTAH_TANGSEL_DEFAULT_CID;
    const placeId =
      typeof first.placeId === "string" && first.placeId.trim()
        ? first.placeId.trim()
        : KANTAH_TANGSEL_DEFAULT_PLACE_ID;
    const ratingNum = Number(first.rating);
    const countNum = Number(first.ratingCount);

    return {
      title:
        typeof first.title === "string" && first.title.trim()
          ? first.title.trim()
          : KANTAH_TANGSEL_PLACE_QUERY,
      address: typeof first.address === "string" ? first.address.trim() : undefined,
      cid,
      placeId,
      rating: Number.isFinite(ratingNum) && ratingNum > 0 ? ratingNum : null,
      ratingCount: Number.isFinite(countNum) && countNum >= 0 ? countNum : null,
      mapsUrl: `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(placeId)}`,
    };
  } catch {
    return DEFAULT_PLACE_META;
  }
}

async function runSync(force: boolean): Promise<GoogleReviewsResponseData> {
  const cfg = await getEffectiveSocialSearchConfig();
  const cached = hasDatabaseConfig()
    ? await getKvJson<GoogleReviewsCacheState>(GOOGLE_REVIEWS_CACHE_KV_KEY).catch(() => null)
    : null;
  const hasCachedLive = Boolean(cached && Array.isArray(cached.reviews) && cached.lastSyncedAt);

  if (!cfg.apiKey) {
    if (hasCachedLive && cached) {
      return {
        mode: "live",
        configured: false,
        place: cached.place || DEFAULT_PLACE_META,
        reviews: cached.reviews,
        lastSyncedAt: cached.lastSyncedAt,
        lastSyncedAtWib: cached.lastSyncedAtWib,
        error: "API Key Serper belum dikonfigurasi; menampilkan cache ulasan terakhir.",
      };
    }
    return {
      mode: "fallback",
      configured: false,
      place: DEFAULT_PLACE_META,
      reviews: GOOGLE_REVIEWS_BINTANG_SATU,
      lastSyncedAt: null,
      lastSyncedAtWib: null,
      error: "API Key Serper belum dikonfigurasi (atur di menu OSINT & Sentimen AI).",
    };
  }

  if (!force && hasCachedLive && cached?.lastSyncedAt) {
    const lastMs = Date.parse(cached.lastSyncedAt);
    if (Number.isFinite(lastMs) && Date.now() - lastMs < SYNC_COOLDOWN_MS) {
      return {
        mode: "live",
        configured: true,
        place: cached.place || DEFAULT_PLACE_META,
        reviews: cached.reviews,
        allReviews: cached.allReviews ?? cached.reviews,
        starBreakdown: cached.starBreakdown ?? null,
        lastSyncedAt: cached.lastSyncedAt,
        lastSyncedAtWib: cached.lastSyncedAtWib,
      };
    }
  }

  try {
    const place = await fetchSerperPlaceMeta(cfg.apiKey);
    const mergedMap = new Map<string, GoogleReviewItem>();
    for (const prev of cached?.reviews || []) {
      mergedMap.set(prev.id, prev);
    }
    const mergedAllMap = new Map<string, GoogleReviewItem>();
    for (const prev of cached?.allReviews || cached?.reviews || []) {
      mergedAllMap.set(prev.id, prev);
    }

    const seenByRating: Record<1 | 2 | 3 | 4, Set<string>> = {
      1: new Set<string>(),
      2: new Set<string>(),
      3: new Set<string>(),
      4: new Set<string>(),
    };

    const fetchReviewPage = async (sortBy: "lowestRating" | "newest", token?: string) => {
      const payload: Record<string, unknown> = {
        cid: place.cid,
        gl: "id",
        hl: "id",
        sortBy,
      };
      if (token) payload.nextPageToken = token;

      const res = await fetch("https://google.serper.dev/reviews", {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": cfg.apiKey,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12_000),
      });

      const json = (await res.json().catch(() => null)) as {
        reviews?: unknown[];
        nextPageToken?: string;
        message?: string;
      } | null;

      if (!res.ok) {
        const msg = json?.message || `Serper reviews HTTP ${res.status}`;
        throw new Error(msg);
      }

      await recordSerperCreditsUsed(1);
      return json;
    };

    let nextPageToken: string | undefined;
    let pagesFetched = 0;
    let sawFiveStar = false;
    let exhaustedPages = false;

    for (let page = 0; page < MAX_REVIEW_PAGES; page++) {
      const json = await fetchReviewPage("lowestRating", nextPageToken);
      pagesFetched += 1;
      const rows = Array.isArray(json?.reviews) ? json.reviews : [];
      if (rows.length === 0) {
        exhaustedPages = true;
        break;
      }

      for (const raw of rows) {
        const parsed = parseSerperReviewItem(raw, place.mapsUrl);
        if (!parsed) continue;
        mergedAllMap.set(parsed.item.id, parsed.item);
        if (parsed.rating === 1) {
          seenByRating[1].add(parsed.item.id);
          mergedMap.set(parsed.item.id, parsed.item);
        } else if (parsed.rating === 2 || parsed.rating === 3 || parsed.rating === 4) {
          seenByRating[parsed.rating].add(parsed.item.id);
        } else if (parsed.rating >= 5) {
          sawFiveStar = true;
        }
      }

      if (sawFiveStar) break;
      const token =
        typeof json?.nextPageToken === "string" ? json.nextPageToken.trim() : "";
      if (!token || token === nextPageToken) {
        exhaustedPages = true;
        break;
      }
      nextPageToken = token;
    }

    // Grab up to 2 pages of newest reviews (2 credits/day) so recent ★5 reviews stay readable & actionable.
    let newestToken: string | undefined;
    for (let page = 0; page < 2; page++) {
      const json = await fetchReviewPage("newest", newestToken).catch(() => null);
      if (!json) break;
      pagesFetched += 1;
      const rows = Array.isArray(json.reviews) ? json.reviews : [];
      if (rows.length === 0) break;
      for (const raw of rows) {
        const parsed = parseSerperReviewItem(raw, place.mapsUrl);
        if (!parsed) continue;
        mergedAllMap.set(parsed.item.id, parsed.item);
        if (parsed.rating === 1) {
          mergedMap.set(parsed.item.id, parsed.item);
        }
      }
      const next = typeof json.nextPageToken === "string" ? json.nextPageToken.trim() : "";
      if (!next || next === newestToken) break;
      newestToken = next;
    }

    const star1 = seenByRating[1].size;
    const star2 = seenByRating[2].size;
    const star3 = seenByRating[3].size;
    const star4 = seenByRating[4].size;
    const lowSum = star1 + star2 + star3 + star4;
    const canComputeStar5 =
      (sawFiveStar || exhaustedPages) &&
      typeof place.ratingCount === "number" &&
      place.ratingCount > 0 &&
      lowSum <= place.ratingCount;

    const star5 = canComputeStar5 ? Math.max(0, place.ratingCount! - lowSum) : 0;
    const totalCount = canComputeStar5 ? place.ratingCount! : 0;
    const exactAvg =
      canComputeStar5 && totalCount > 0
        ? Number(((star1 * 1 + star2 * 2 + star3 * 3 + star4 * 4 + star5 * 5) / totalCount).toFixed(3))
        : null;

    const starBreakdown: GoogleReviewStarBreakdown | null =
      pagesFetched > 0
        ? {
            star1,
            star2,
            star3,
            star4,
            star5,
            totalCount,
            exactAvg,
            isComplete: canComputeStar5,
          }
        : cached?.starBreakdown ?? null;

    const reviews = sortReviewsNewestFirst(Array.from(mergedMap.values()));
    const allReviews = sortReviewsNewestFirst(Array.from(mergedAllMap.values()));
    const now = new Date();
    const nowIso = now.toISOString();
    const nowWib = formatWibDateTime(now);

    const nextCache: GoogleReviewsCacheState = {
      place,
      reviews,
      allReviews,
      starBreakdown,
      lastSyncedAt: nowIso,
      lastSyncedAtWib: nowWib,
      pagesFetched,
    };

    if (hasDatabaseConfig()) {
      await setKvJson(GOOGLE_REVIEWS_CACHE_KV_KEY, nextCache).catch(() => {});
    }

    return {
      mode: "live",
      configured: true,
      place,
      reviews,
      allReviews,
      starBreakdown,
      lastSyncedAt: nowIso,
      lastSyncedAtWib: nowWib,
    };
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : "Gagal memuat ulasan dari Serper API.";
    if (hasCachedLive && cached) {
      return {
        mode: "live",
        configured: true,
        place: cached.place || DEFAULT_PLACE_META,
        reviews: cached.reviews,
        allReviews: cached.allReviews ?? cached.reviews,
        starBreakdown: cached.starBreakdown ?? null,
        lastSyncedAt: cached.lastSyncedAt,
        lastSyncedAtWib: cached.lastSyncedAtWib,
        error: errorMsg,
      };
    }
    return {
      mode: "fallback",
      configured: true,
      place: DEFAULT_PLACE_META,
      reviews: GOOGLE_REVIEWS_BINTANG_SATU,
      lastSyncedAt: null,
      lastSyncedAtWib: null,
      error: errorMsg,
    };
  }
}

export async function syncGoogleReviewsFromSerper(
  options: { force?: boolean } = {}
): Promise<GoogleReviewsResponseData> {
  if (inFlightSync) return inFlightSync;
  inFlightSync = runSync(Boolean(options.force)).finally(() => {
    inFlightSync = null;
  });
  return inFlightSync;
}

export async function getGoogleReviewsPayload(
  options: { forceRefresh?: boolean } = {}
): Promise<GoogleReviewsResponseData> {
  return syncGoogleReviewsFromSerper({ force: options.forceRefresh });
}
