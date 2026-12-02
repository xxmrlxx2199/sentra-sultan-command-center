import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  extractMentionTargetHandle,
  upsertSocialMentions,
  type SocialMentionInput,
} from "@/lib/social-mentions-store";
import {
  recordPlatformActivityDeltas,
  type SocialActivityEvent,
} from "@/lib/social-storage";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatWibDateTime as formatWibIso } from "@/lib/wib-time";

const CHANNEL_ID = "UCMGM-L4ajPea9A8q6uw6bCw"; // Kantah Tangerang Selatan
const UPLOADS_PLAYLIST_ID = "UUMGM-L4ajPea9A8q6uw6bCw";
const YOUTUBE_CACHE_TTL_MS = 5 * 60 * 1000;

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

const PUBLIC_SEARCH_TTL_MS = 60 * 60 * 1000;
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

const PUBLIC_SEARCH_QUERIES = [
  '"BPN Tangerang Selatan" OR "Kantah Tangerang Selatan" OR "ATR BPN Tangsel"',
  '"BPN Tangsel" OR "pertanahan Tangerang Selatan" OR "Situ Rompong" OR "PTSL Tangsel"',
];

async function getPublicBpnTangselVideoIds(apiKey: string): Promise<string[]> {
  if (Date.now() - cachedPublicAt < PUBLIC_SEARCH_TTL_MS && cachedPublicIds.length > 0) {
    return cachedPublicIds;
  }

  try {
    const encodedKey = encodeURIComponent(apiKey);
    const settled = await Promise.allSettled(
      PUBLIC_SEARCH_QUERIES.map((query) =>
        fetchJson(
          `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=10&regionCode=ID&q=${encodeURIComponent(query)}&key=${encodedKey}`
        )
      )
    );

    const seen = new Set<string>();
    const ids: string[] = [];
    for (const res of settled) {
      if (res.status !== "fulfilled") continue;
      for (const it of res.value.items || []) {
        const videoId = it?.id?.videoId;
        if (
          typeof videoId === "string" &&
          !seen.has(videoId) &&
          isRelevantBpnTangselVideo(
            it.snippet?.title || "",
            it.snippet?.description || "",
            it.snippet?.channelId || ""
          )
        ) {
          seen.add(videoId);
          ids.push(videoId);
          if (ids.length >= 8) break;
        }
      }
      if (ids.length >= 8) break;
    }

    if (ids.length === 0) return cachedPublicIds;
    cachedPublicIds = ids;
    cachedPublicAt = Date.now();
    return ids;
  } catch {
    return cachedPublicIds;
  }
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("youtube-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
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

    // 5. Tarik komentar + balasan terbaru dari video yang memiliki komentar (maks 10 video)
    const videosWithComments = videos.filter((v) => v.commentCount > 0).slice(0, 10);
    const recentComments: YouTubeCommentItem[] = [];
    const mentionInputs: SocialMentionInput[] = videos.map((v) => ({
      platform: "youtube",
      itemKind: "post",
      externalId: v.id,
      authorName: v.channelTitle,
      authorHandle: v.sourceType === "official" ? "@kantahtangsel" : "",
      text: v.title,
      url: v.url,
      publishedAt: v.publishedAt,
      sourceType: v.sourceType === "official" ? "official" : "public",
      likes: v.likeCount,
      comments: v.commentCount,
      views: v.viewCount,
    }));

    await Promise.allSettled(
      videosWithComments.map(async (vid) => {
        try {
          const cData = await fetchJson(
            `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet,replies&videoId=${encodeURIComponent(vid.id)}&order=time&maxResults=8&textFormat=plainText&key=${encodedKey}`
          );
          const sourceType = vid.sourceType === "official" ? "official" : "public";
          const officialTarget = sourceType === "official" ? "@kantahtangsel" : "";
          for (const thread of cData.items || []) {
            const top = thread.snippet?.topLevelComment?.snippet;
            if (!top?.textDisplay) continue;
            const lowerText = top.textDisplay.toLowerCase();
            const isAlert = ALERT_KEYWORDS.some((kw) => lowerText.includes(kw));
            const topAuthor = top.authorDisplayName || "Warganet";
            const publishedAt = formatWibIso(top.publishedAt || "");
            const likeCount = Number(top.likeCount || 0);
            recentComments.push({
              id: thread.id,
              videoId: vid.id,
              videoTitle: vid.title,
              videoUrl: vid.url,
              author: topAuthor,
              text: top.textDisplay,
              likeCount,
              publishedAt,
              isAlert,
              sourceType: vid.sourceType
            });
            mentionInputs.push({
              platform: "youtube",
              itemKind: "comment",
              externalId: String(thread.id),
              parentExternalId: vid.id,
              authorName: topAuthor,
              authorHandle: topAuthor.startsWith("@") ? topAuthor : "",
              replyToHandle: extractMentionTargetHandle(top.textDisplay) || officialTarget,
              text: top.textDisplay,
              url: `${vid.url}&lc=${encodeURIComponent(String(thread.id))}`,
              publishedAt,
              sourceType,
              isAlert,
              likes: likeCount,
            });

            for (const rep of thread.replies?.comments || []) {
              const repSnip = rep?.snippet;
              if (!rep?.id || !repSnip?.textDisplay) continue;
              const repAuthor = repSnip.authorDisplayName || "Warganet";
              mentionInputs.push({
                platform: "youtube",
                itemKind: "reply",
                externalId: String(rep.id),
                parentExternalId: String(thread.id),
                authorName: repAuthor,
                authorHandle: repAuthor.startsWith("@") ? repAuthor : "",
                replyToHandle:
                  extractMentionTargetHandle(repSnip.textDisplay) ||
                  (topAuthor.startsWith("@") ? topAuthor : officialTarget),
                text: repSnip.textDisplay,
                url: `${vid.url}&lc=${encodeURIComponent(String(rep.id))}`,
                publishedAt: formatWibIso(repSnip.publishedAt || ""),
                sourceType,
                likes: Number(repSnip.likeCount || 0),
              });
            }
          }
        } catch {
          // Video might have comments disabled
        }
      })
    );

    recentComments.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    await upsertSocialMentions(mentionInputs).catch(() => 0);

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
