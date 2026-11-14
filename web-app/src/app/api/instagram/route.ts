import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

const GRAPH_BASE = "https://graph.facebook.com/v21.0";
const DEFAULT_IG_ID = "17841401972636003";
const IG_CACHE_TTL_MS = 60 * 1000;

interface InstagramResponsePayload {
  success: true;
  profile: {
    id: string;
    username: string;
    name: string;
    followersCount: number;
    followsCount: number;
    mediaCount: number;
    profilePictureUrl: string;
  };
  posts: InstagramPostItem[];
  comments: InstagramCommentItem[];
  alertCount: number;
}

let cachedIgPayload: InstagramResponsePayload | null = null;
let cachedIgAt = 0;

const ALERT_KEYWORDS = [
  "lama", "lambat", "mandek", "susah", "kecewa", "calo", "pungli",
  "sengketa", "tolong", "antrean", "antri", "belum selesai", "parah",
  "ribet", "persulit", "dipersulit", "mafia", "korupsi", "gugat"
];

export interface InstagramPostItem {
  id: string;
  caption: string;
  mediaType: string;
  thumbnail: string;
  permalink: string;
  publishedAt: string;
  likeCount: number;
  commentCount: number;
}

export interface InstagramCommentItem {
  id: string;
  postId: string;
  postCaption: string;
  postUrl: string;
  username: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  isAlert: boolean;
}

async function fetchGraph(url: string) {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    console.error(`[Instagram API] Meta Graph API HTTP ${res.status}`);
    throw new Error(`Meta Graph API mengembalikan status ${res.status}`);
  }
  return res.json();
}

function formatWibIso(isoStr: string): string {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16).replace("T", " ");
}

export async function GET(req: NextRequest) {
  const rl = checkRateLimit("instagram-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
  });
  if (!auth.ok) return auth.response;

  if (cachedIgPayload && Date.now() - cachedIgAt < IG_CACHE_TTL_MS) {
    return NextResponse.json(cachedIgPayload);
  }

  const token = process.env.META_ACCESS_TOKEN;
  const igId = process.env.IG_ACCOUNT_ID || DEFAULT_IG_ID;

  if (!token) {
    return NextResponse.json(
      { success: false, error: "Konfigurasi Instagram API belum lengkap di server." },
      { status: 500 }
    );
  }

  try {
    // 1. Profil Instagram @kantahtangsel
    const profileRaw = await fetchGraph(
      `${GRAPH_BASE}/${igId}?fields=id,username,name,followers_count,follows_count,media_count,profile_picture_url&access_token=${encodeURIComponent(token)}`
    );

    const profile = {
      id: profileRaw.id || igId,
      username: profileRaw.username || "kantahtangsel",
      name: profileRaw.name || "Kantah Tangerang Selatan",
      followersCount: Number(profileRaw.followers_count || 0),
      followsCount: Number(profileRaw.follows_count || 0),
      mediaCount: Number(profileRaw.media_count || 0),
      profilePictureUrl: sanitizeExternalHttpUrl(profileRaw.profile_picture_url) || ""
    };

    // 2. 12 Postingan terbaru beserta likes & comments_count asli
    const mediaRaw = await fetchGraph(
      `${GRAPH_BASE}/${encodeURIComponent(igId)}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=12&access_token=${encodeURIComponent(token)}`
    );

    const safeUsername = String(profile.username || "kantahtangsel").replace(/[^a-zA-Z0-9._]/g, "");
    const posts: InstagramPostItem[] = (mediaRaw.data || []).map(
      (m: {
        id: string;
        caption?: string;
        media_type?: string;
        media_url?: string;
        thumbnail_url?: string;
        permalink?: string;
        timestamp?: string;
        like_count?: number;
        comments_count?: number;
      }) => ({
        id: m.id,
        caption: m.caption || "(Tanpa caption)",
        mediaType: m.media_type || "IMAGE",
        thumbnail: sanitizeExternalHttpUrl(m.thumbnail_url || m.media_url) || "",
        permalink:
          sanitizeExternalHttpUrl(m.permalink) ||
          `https://www.instagram.com/${safeUsername}/`,
        publishedAt: formatWibIso(m.timestamp || ""),
        likeCount: Number(m.like_count || 0),
        commentCount: Number(m.comments_count || 0)
      })
    );

    // 3. Tarik komentar warga dari maksimal 6 postingan yang memiliki komentar
    const postsWithComments = posts.filter((p) => p.commentCount > 0).slice(0, 6);
    const comments: InstagramCommentItem[] = [];

    await Promise.allSettled(
      postsWithComments.map(async (p) => {
        const cData = await fetchGraph(
          `${GRAPH_BASE}/${p.id}/comments?fields=id,text,username,timestamp,like_count&limit=10&access_token=${encodeURIComponent(token)}`
        );
        for (const c of cData.data || []) {
          const text: string = c.text || "";
          const lower = text.toLowerCase();
          const isAlert = ALERT_KEYWORDS.some((kw) => lower.includes(kw));
          comments.push({
            id: c.id,
            postId: p.id,
            postCaption: p.caption.slice(0, 80),
            postUrl: p.permalink,
            username: c.username ? `@${c.username}` : "@warga",
            text,
            likeCount: Number(c.like_count || 0),
            publishedAt: formatWibIso(c.timestamp || ""),
            isAlert
          });
        }
      })
    );

    comments.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

    const payload: InstagramResponsePayload = {
      success: true,
      profile,
      posts,
      comments,
      alertCount: comments.filter((c) => c.isAlert).length
    };
    cachedIgPayload = payload;
    cachedIgAt = Date.now();

    return NextResponse.json(payload);
  } catch (err: unknown) {
    console.error("[Instagram API] Gagal memuat data:", err instanceof Error ? err.message : err);
    return NextResponse.json({ success: false, error: "Gagal mengambil data Instagram API." }, { status: 500 });
  }
}
