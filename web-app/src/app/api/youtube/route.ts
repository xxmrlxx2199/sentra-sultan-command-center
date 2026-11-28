import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  recordPlatformActivityDeltas,
  type SocialActivityEvent,
} from "@/lib/social-storage";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

const CHANNEL_ID = "UCMGM-L4ajPea9A8q6uw6bCw"; // Kantah Tangerang Selatan
const UPLOADS_PLAYLIST_ID = "UUMGM-L4ajPea9A8q6uw6bCw";
const YOUTUBE_CACHE_TTL_MS = 60 * 1000;

const ALERT_KEYWORDS = [
  "lama", "lambat", "mandek", "susah", "kecewa", "calo", "pungli",
  "sengketa", "tolong", "antrean", "antri", "belum selesai", "parah",
  "ribet", "persulit", "dipersulit", "mafia", "korupsi", "gugat", "situ rompong"
];

export interface YouTubeCommentItem {
  id: string;
  videoId: string;
  videoTitle: string;
  videoUrl: string;
  author: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  isAlert: boolean;
  sourceType: "official" | "public_news";
}

export interface YouTubeVideoItem {
  id: string;
  title: string;
  publishedAt: string;
  thumbnail: string;
  url: string;
  channelTitle: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  sourceType: "official" | "public_news";
}

async function fetchJson(url: string) {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    console.error(`[YouTube API] Upstream HTTP ${res.status}`);
    throw new Error(`YouTube API mengembalikan status ${res.status}`);
  }
  return res.json();
}

function formatWibIso(isoStr: string): string {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16).replace("T", " ");
}

const PUBLIC_SEARCH_TTL_MS = 15 * 60 * 1000;
let cachedPublicIds: string[] = [];
let cachedPublicAt = 0;

let cachedYoutubePayload: {
  success: true;
  channel: Record<string, unknown> | null;
  videos: YouTubeVideoItem[];
  comments: YouTubeCommentItem[];
  activityEvents: SocialActivityEvent[];
  alertCount: number;
} | null = null;
let cachedYoutubeAt = 0;

function isRelevantBpnTangselVideo(title: string, description: string, channelId: string): boolean {
  if (channelId === CHANNEL_ID) return false; // sudah diambil di officialIds
  const hay = `${title} ${description}`.toLowerCase();
  const hasBpn =
    /\b(bpn|kantah|atr\/bpn|atr bpn|pertanahan|sertipikat|sertifikat tanah|ptsl|redistribusi tanah)\b/.test(hay);
  const hasTangsel =
    /\b(tangsel|tangerang selatan|ciputat|pamulang|serpong|pondok aren|setu)\b/.test(hay);
  return hasBpn && hasTangsel;
}

async function getPublicBpnTangselVideoIds(apiKey: string): Promise<string[]> {
  if (Date.now() - cachedPublicAt < PUBLIC_SEARCH_TTL_MS && cachedPublicIds.length > 0) {
    return cachedPublicIds;
  }

  try {
    const q = encodeURIComponent('"BPN Tangerang Selatan" OR "Kantah Tangerang Selatan" OR "ATR BPN Tangsel"');
    const data = await fetchJson(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=12&regionCode=ID&q=${q}&key=${encodeURIComponent(apiKey)}`
    );

    const ids: string[] = (data.items || [])
      .filter((it: { id?: { videoId?: string }; snippet?: { title?: string; description?: string; channelId?: string } }) =>
        Boolean(it.id?.videoId) &&
        isRelevantBpnTangselVideo(
          it.snippet?.title || "",
          it.snippet?.description || "",
          it.snippet?.channelId || ""
        )
      )
      .map((it: { id: { videoId: string } }) => it.id.videoId)
      .slice(0, 6);

    cachedPublicIds = ids;
    cachedPublicAt = Date.now();
    return ids;
  } catch {
    return cachedPublicIds;
  }
}

export async function GET(req: NextRequest) {
  const rl = checkRateLimit("youtube-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
  });
  if (!auth.ok) return auth.response;

  const forceRefresh = req.nextUrl.searchParams.get("refresh") === "1";
  if (!forceRefresh && cachedYoutubePayload && Date.now() - cachedYoutubeAt < YOUTUBE_CACHE_TTL_MS) {
    return NextResponse.json(cachedYoutubePayload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { success: false, error: "Konfigurasi YouTube API belum lengkap di server." },
      { status: 500 }
    );
  }

  try {
    const encodedKey = encodeURIComponent(apiKey);
    // 1. Statistik Channel Resmi Kantah Tangerang Selatan (1 quota unit)
    const channelData = await fetchJson(
      `https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&id=${CHANNEL_ID}&key=${encodedKey}`
    );
    const ch = channelData.items?.[0];
    const channelInfo = ch
      ? {
          id: ch.id,
          title: ch.snippet?.title || "Kantah Tangerang Selatan",
          customUrl: ch.snippet?.customUrl || "@kantahtangsel",
          thumbnail: sanitizeExternalHttpUrl(ch.snippet?.thumbnails?.default?.url) || "",
          subscriberCount: Number(ch.statistics?.subscriberCount || 0),
          viewCount: Number(ch.statistics?.viewCount || 0),
          videoCount: Number(ch.statistics?.videoCount || 0)
        }
      : null;

    // 2. Daftar 12 video terbaru dari playlist Uploads resmi Kantah Tangsel (1 quota unit)
    //    + Pencarian video publik yang relevan dengan BPN/Kantah Tangsel (di-cache 15 menit)
    const [playlistData, publicNewsIds] = await Promise.all([
      fetchJson(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${UPLOADS_PLAYLIST_ID}&maxResults=12&key=${encodedKey}`
      ),
      getPublicBpnTangselVideoIds(apiKey)
    ]);

    const officialIds: string[] = (playlistData.items || [])
      .map((it: { snippet?: { resourceId?: { videoId?: string } } }) => it.snippet?.resourceId?.videoId)
      .filter((id: unknown): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{4,32}$/.test(id));

    const allIds = Array.from(new Set([...officialIds, ...publicNewsIds]));

    // 4. Ambil Views, Likes, Comment Count ASLI untuk semua video sekaligus (1 quota unit)
    const videosData = allIds.length
      ? await fetchJson(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(allIds.join(","))}&key=${encodedKey}`
        )
      : { items: [] };

    const officialSet = new Set(officialIds);
    const videos: YouTubeVideoItem[] = (videosData.items || []).map(
      (v: {
        id: string;
        snippet?: {
          title?: string;
          publishedAt?: string;
          channelTitle?: string;
          thumbnails?: { medium?: { url?: string }; default?: { url?: string } };
        };
        statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      }) => {
        const safeVideoId = encodeURIComponent(v.id);
        return {
          id: v.id,
          title: v.snippet?.title || "Video YouTube",
          publishedAt: formatWibIso(v.snippet?.publishedAt || ""),
          thumbnail:
            sanitizeExternalHttpUrl(
              v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url
            ) || "",
          url: `https://www.youtube.com/watch?v=${safeVideoId}`,
          channelTitle: v.snippet?.channelTitle || "YouTube",
          viewCount: Number(v.statistics?.viewCount || 0),
          likeCount: Number(v.statistics?.likeCount || 0),
          commentCount: Number(v.statistics?.commentCount || 0),
          sourceType: officialSet.has(v.id) ? "official" : "public_news"
        };
      }
    );

    // Urutkan terbaru -> terlama
    videos.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

    // 5. Tarik komentar terbaru dari video yang memiliki komentar (maks 6 video untuk efisiensi)
    const videosWithComments = videos.filter((v) => v.commentCount > 0).slice(0, 6);
    const recentComments: YouTubeCommentItem[] = [];

    await Promise.allSettled(
      videosWithComments.map(async (vid) => {
        try {
          const cData = await fetchJson(
            `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId=${encodeURIComponent(vid.id)}&order=time&maxResults=8&textFormat=plainText&key=${encodedKey}`
          );
          for (const thread of cData.items || []) {
            const top = thread.snippet?.topLevelComment?.snippet;
            if (!top?.textDisplay) continue;
            const lowerText = top.textDisplay.toLowerCase();
            const isAlert = ALERT_KEYWORDS.some((kw) => lowerText.includes(kw));
            recentComments.push({
              id: thread.id,
              videoId: vid.id,
              videoTitle: vid.title,
              videoUrl: vid.url,
              author: top.authorDisplayName || "Warganet",
              text: top.textDisplay,
              likeCount: Number(top.likeCount || 0),
              publishedAt: formatWibIso(top.publishedAt || ""),
              isAlert,
              sourceType: vid.sourceType
            });
          }
        } catch {
          // Video might have comments disabled
        }
      })
    );

    recentComments.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

    const activityEvents = await recordPlatformActivityDeltas({
      platform: "youtube",
      followersCount: channelInfo?.subscriberCount ?? null,
      profileUrl: `https://www.youtube.com/channel/${CHANNEL_ID}`,
      items: videos
        .filter((v) => v.sourceType === "official")
        .map((v) => ({
          id: v.id,
          title: v.title.slice(0, 90),
          likes: v.likeCount,
          targetUrl: v.url,
        })),
    });

    const payload = {
      success: true as const,
      channel: channelInfo,
      videos,
      comments: recentComments,
      activityEvents,
      alertCount: recentComments.filter((c) => c.isAlert).length
    };
    cachedYoutubePayload = payload;
    cachedYoutubeAt = Date.now();

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("[YouTube API] Gagal memuat data:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil data YouTube API." },
      { status: 500 }
    );
  }
}
