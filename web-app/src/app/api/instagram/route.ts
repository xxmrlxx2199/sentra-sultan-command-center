import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  extractMentionTargetHandle,
  upsertSocialMentions,
  type SocialMentionInput,
} from "@/lib/social-mentions-store";
import {
  clearInstagramRuntimeConfig,
  loadInstagramRuntimeConfig,
  loadInstagramSnapshot,
  loadLocalInstagramArchive,
  loadSocialActivityEvents,
  recordPlatformActivityDeltas,
  resolveRepostThumbFile,
  saveInstagramRuntimeConfig,
  saveInstagramSnapshot,
  type InstagramApiDiagnostics,
  type InstagramCommentItem,
  type InstagramPostItem,
  type InstagramProfileData,
  type InstagramResponsePayload,
  type SocialActivityEvent,
} from "@/lib/social-storage";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatWibDateTime as formatWibIso } from "@/lib/wib-time";

const FB_GRAPH_BASE = "https://graph.facebook.com/v21.0";
const IG_GRAPH_BASE = "https://graph.instagram.com/v21.0";
const DEFAULT_IG_ID = "17841401972636003";
const IG_CACHE_TTL_MS = 3 * 60 * 1000;

export type {
  InstagramCommentItem,
  InstagramPostItem,
  InstagramProfileData,
  InstagramApiDiagnostics,
  SocialActivityEvent,
};

let cachedIgPayload: InstagramResponsePayload | null = null;
let cachedIgAt = 0;

const ALERT_KEYWORDS = [
  "lama", "lambat", "mandek", "susah", "kecewa", "calo", "pungli",
  "sengketa", "tolong", "antrean", "antri", "belum selesai", "parah",
  "ribet", "persulit", "dipersulit", "mafia", "korupsi", "gugat"
];

class MetaGraphApiError extends Error {
  httpStatus: number;
  metaCode?: number;
  metaSubcode?: number;
  metaType?: string;

  constructor(
    message: string,
    opts: { httpStatus: number; metaCode?: number; metaSubcode?: number; metaType?: string }
  ) {
    super(message);
    this.name = "MetaGraphApiError";
    this.httpStatus = opts.httpStatus;
    this.metaCode = opts.metaCode;
    this.metaSubcode = opts.metaSubcode;
    this.metaType = opts.metaType;
  }
}

function detectTokenPlatform(token: string): "facebook_graph" | "instagram_login" | "none" {
  if (!token) return "none";
  return token.startsWith("IGA") ? "instagram_login" : "facebook_graph";
}

async function getEffectiveInstagramConfig() {
  const runtimeCfg = await loadInstagramRuntimeConfig();
  const envToken = process.env.META_ACCESS_TOKEN?.trim() || "";
  const envIgId = process.env.IG_ACCOUNT_ID?.trim() || DEFAULT_IG_ID;

  const token = runtimeCfg?.token || envToken;
  const igAccountId = runtimeCfg?.igAccountId || envIgId;

  return {
    token,
    igAccountId,
    tokenPlatform: detectTokenPlatform(token),
    runtimeOverrideActive: Boolean(runtimeCfg?.token),
  };
}

async function fetchGraphWithBearer(url: string, token: string) {
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    let parsedErr: {
      error?: { message?: string; type?: string; code?: number; error_subcode?: number };
    } | null = null;
    try {
      parsedErr = (await res.json()) as {
        error?: { message?: string; type?: string; code?: number; error_subcode?: number };
      };
    } catch {
      parsedErr = null;
    }

    const metaErr = parsedErr?.error;
    console.error(
      `[Instagram API] Meta Graph HTTP ${res.status} code=${metaErr?.code ?? "?"} subcode=${metaErr?.error_subcode ?? "?"}`
    );

    throw new MetaGraphApiError(
      metaErr?.message || `Meta Graph API mengembalikan status ${res.status}`,
      {
        httpStatus: res.status,
        metaCode: typeof metaErr?.code === "number" ? metaErr.code : undefined,
        metaSubcode: typeof metaErr?.error_subcode === "number" ? metaErr.error_subcode : undefined,
        metaType: typeof metaErr?.type === "string" ? metaErr.type : undefined,
      }
    );
  }

  return res.json();
}

function diagnoseFailure(err: unknown): {
  upstreamHttpStatus?: number;
  metaErrorCode?: number;
  metaErrorSubcode?: number;
  metaErrorType?: string;
  userMessage: string;
  hint: string;
} {
  if (err instanceof MetaGraphApiError) {
    const baseMeta = {
      upstreamHttpStatus: err.httpStatus,
      metaErrorCode: err.metaCode,
      metaErrorSubcode: err.metaSubcode,
      metaErrorType: err.metaType,
    };
    if (err.metaCode === 200 && err.metaSubcode === 5258005) {
      return {
        ...baseMeta,
        userMessage:
          "Akses Meta Graph API diblokir sementara oleh sistem Meta (OAuth code 200 / subcode 5258005).",
        hint:
          "Periksa Meta for Developers App Dashboard (status App Live/Development & peran Admin/Tester), cek Security Center di Meta Business Suite untuk pembatasan portofolio/akun @kantahtangsel, lalu generate ulang META_ACCESS_TOKEN atau System User Token.",
      };
    }
    if (err.metaCode === 190) {
      return {
        ...baseMeta,
        userMessage: "META_ACCESS_TOKEN kedaluwarsa, salah, atau telah dicabut (OAuth code 190).",
        hint: "Buat Long-Lived Token / System User Token baru dengan scope instagram_basic & pages_show_list.",
      };
    }
    if (err.metaCode === 4 || err.metaCode === 17 || err.metaCode === 32) {
      return {
        ...baseMeta,
        userMessage: "Batas kuota permintaan Meta Graph API tercapai sementara.",
        hint: "Tunggu beberapa menit lalu klik tombol Uji Koneksi Sekarang.",
      };
    }
    return {
      ...baseMeta,
      userMessage: `Meta Graph API merespons HTTP ${err.httpStatus}${err.metaCode ? ` (code ${err.metaCode})` : ""}: ${err.message}`,
      hint: "Verifikasi koneksi Facebook Page <-> Instagram Professional @kantahtangsel dan izin token di Graph API Explorer.",
    };
  }

  return {
    userMessage:
      err instanceof Error && err.name === "TimeoutError"
        ? "Permintaan ke Meta Graph API timeout (>8 detik)."
        : "Gagal terhubung ke server Meta Graph API.",
    hint: "Periksa konektivitas internet server atau coba klik Refresh IG beberapa saat lagi.",
  };
}

async function fetchLiveInstagramData(token: string, igId: string) {
  const platform = detectTokenPlatform(token);
  const encodedIgId = encodeURIComponent(igId);

  const profileUrl =
    platform === "instagram_login"
      ? `${IG_GRAPH_BASE}/me?fields=id,user_id,username,name,followers_count,follows_count,media_count,profile_picture_url`
      : `${FB_GRAPH_BASE}/${encodedIgId}?fields=id,username,name,followers_count,follows_count,media_count,profile_picture_url`;

  const profileRaw = await fetchGraphWithBearer(profileUrl, token);

  const profile: InstagramProfileData = {
    id: String(profileRaw.user_id || profileRaw.id || igId),
    username: String(profileRaw.username || "kantahtangsel"),
    name: String(profileRaw.name || "Kantah Tangerang Selatan"),
    followersCount: Number(profileRaw.followers_count || 0),
    followsCount: Number(profileRaw.follows_count || 0),
    mediaCount: Number(profileRaw.media_count || 0),
    profilePictureUrl: sanitizeExternalHttpUrl(profileRaw.profile_picture_url) || "",
  };

  const mediaUrl =
    platform === "instagram_login"
      ? `${IG_GRAPH_BASE}/me/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=12`
      : `${FB_GRAPH_BASE}/${encodedIgId}/media?fields=id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count&limit=12`;

  const mediaRaw = await fetchGraphWithBearer(mediaUrl, token);

  const safeUsername = profile.username.replace(/[^a-zA-Z0-9._]/g, "") || "kantahtangsel";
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
        sanitizeExternalHttpUrl(m.permalink) || `https://www.instagram.com/${safeUsername}/`,
      publishedAt: formatWibIso(m.timestamp || ""),
      likeCount: Number(m.like_count || 0),
      commentCount: Number(m.comments_count || 0),
    })
  );

  const postsWithComments = posts.filter((p) => p.commentCount > 0).slice(0, 12);
  const comments: InstagramCommentItem[] = [];
  const profileHandle = `@${safeUsername}`;
  const mentionInputs: SocialMentionInput[] = posts.map((p) => ({
    platform: "instagram",
    itemKind: "post",
    externalId: p.id,
    authorName: profile.name || profile.username,
    authorHandle: profileHandle,
    text: p.caption,
    url: p.permalink,
    publishedAt: p.publishedAt,
    sourceType: "official",
    likes: p.likeCount,
    comments: p.commentCount,
  }));
  const baseApi = platform === "instagram_login" ? IG_GRAPH_BASE : FB_GRAPH_BASE;

  await Promise.allSettled(
    postsWithComments.map(async (p) => {
      const cData = await fetchGraphWithBearer(
        `${baseApi}/${encodeURIComponent(p.id)}/comments?fields=id,text,username,timestamp,like_count,replies{id,text,username,timestamp,like_count}&limit=25`,
        token
      );
      for (const c of cData.data || []) {
        const text: string = c.text || "";
        const lower = text.toLowerCase();
        const isAlert = ALERT_KEYWORDS.some((kw) => lower.includes(kw));
        const authorHandle = c.username ? `@${c.username}` : "@warga";
        const publishedAt = formatWibIso(c.timestamp || "");
        const likeCount = Number(c.like_count || 0);
        comments.push({
          id: c.id,
          postId: p.id,
          postCaption: p.caption.slice(0, 80),
          postUrl: p.permalink,
          username: authorHandle,
          text,
          likeCount,
          publishedAt,
          isAlert,
        });
        mentionInputs.push({
          platform: "instagram",
          itemKind: "comment",
          externalId: String(c.id),
          parentExternalId: p.id,
          authorName: authorHandle,
          authorHandle,
          replyToHandle: extractMentionTargetHandle(text) || profileHandle,
          text,
          url: p.permalink,
          publishedAt,
          sourceType: "official",
          isAlert,
          likes: likeCount,
        });

        for (const rep of c.replies?.data || []) {
          const repText = String(rep?.text || "");
          if (!rep?.id || !repText.trim()) continue;
          const repAuthor = rep.username ? `@${rep.username}` : "@warga";
          mentionInputs.push({
            platform: "instagram",
            itemKind: "reply",
            externalId: String(rep.id),
            parentExternalId: String(c.id),
            authorName: repAuthor,
            authorHandle: repAuthor,
            replyToHandle: extractMentionTargetHandle(repText) || authorHandle,
            text: repText,
            url: p.permalink,
            publishedAt: formatWibIso(rep.timestamp || ""),
            sourceType: "official",
            likes: Number(rep.like_count || 0),
          });
        }
      }
    })
  );

  comments.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  return {
    profile,
    posts,
    comments,
    mentionInputs,
    alertCount: comments.filter((c) => c.isAlert).length,
    syncedAt: formatWibIso(new Date().toISOString()),
  };
}

export async function GET(req: NextRequest) {
  const thumbCode = req.nextUrl.searchParams.get("thumb");
  if (thumbCode) {
    const thumbRl = await checkRateLimitAsync("instagram-thumb", getClientIp(req), 90, 60_000);
    if (!thumbRl.allowed) {
      return rateLimitResponse(thumbRl.retryAfterSeconds);
    }
    const auth = await authorizeApiRequest(req, {
      allowedRoles: ["admin", "operator", "viewer"],
    });
    if (!auth.ok) return auth.response;

    const thumbPath = resolveRepostThumbFile(thumbCode);
    if (!thumbPath) {
      return NextResponse.json({ success: false, error: "Thumbnail arsip tidak ditemukan." }, { status: 404 });
    }
    const fileBuf = fs.readFileSync(/*turbopackIgnore: true*/ thumbPath);
    const ext = path.extname(thumbPath).toLowerCase();
    const contentType = ext === ".png" ? "image/png" : "image/jpeg";
    return new NextResponse(fileBuf, {
      headers: {
        "Content-Type": contentType,
        "Content-Length": fileBuf.length.toString(),
        "Cache-Control": "private, max-age=3600",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  }

  const rl = await checkRateLimitAsync("instagram-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const forceRefresh = req.nextUrl.searchParams.get("refresh") === "1";
  if (!forceRefresh && cachedIgPayload && Date.now() - cachedIgAt < IG_CACHE_TTL_MS) {
    return NextResponse.json(cachedIgPayload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const cfg = await getEffectiveInstagramConfig();

  if (cfg.token) {
    try {
      const live = await fetchLiveInstagramData(cfg.token, cfg.igAccountId);
      const activityEvents = await recordPlatformActivityDeltas({
        platform: "instagram",
        followersCount: live.profile.followersCount,
        profileUrl: `https://www.instagram.com/${encodeURIComponent(live.profile.username)}/`,
        items: live.posts.map((p) => ({
          id: p.id,
          title: p.caption.slice(0, 90),
          likes: p.likeCount,
          targetUrl: p.permalink,
        })),
      });
      await saveInstagramSnapshot({
        syncedAt: live.syncedAt,
        profile: live.profile,
        posts: live.posts,
        comments: live.comments,
        alertCount: live.alertCount,
      });
      await upsertSocialMentions(live.mentionInputs).catch(() => 0);

      const payload: InstagramResponsePayload = {
        success: true,
        profile: live.profile,
        posts: live.posts,
        comments: live.comments,
        activityEvents,
        alertCount: live.alertCount,
        diagnostics: {
          mode: "live",
          healthy: true,
          lastSyncedAt: live.syncedAt,
          tokenConfigured: true,
          tokenPlatform: cfg.tokenPlatform,
          igAccountId: cfg.igAccountId,
          userMessage: "Terhubung langsung ke Meta Graph API.",
          hint: "",
          runtimeOverrideActive: cfg.runtimeOverrideActive,
          serverlessEnvironment: process.env.VERCEL === "1",
        },
      };
      cachedIgPayload = payload;
      cachedIgAt = Date.now();
      return NextResponse.json(payload, {
        headers: { "Cache-Control": "private, no-store" },
      });
    } catch (err: unknown) {
      const diag = diagnoseFailure(err);
      const snapshot = await loadInstagramSnapshot();
      if (snapshot) {
        const fallbackPayload: InstagramResponsePayload = {
          success: true,
          profile: snapshot.profile,
          posts: snapshot.posts,
          comments: snapshot.comments,
          activityEvents: await loadSocialActivityEvents("instagram"),
          alertCount: snapshot.alertCount,
          diagnostics: {
            mode: "snapshot_fallback",
            healthy: false,
            lastSyncedAt: snapshot.syncedAt,
            tokenConfigured: true,
            tokenPlatform: cfg.tokenPlatform,
            igAccountId: cfg.igAccountId,
            ...diag,
            runtimeOverrideActive: cfg.runtimeOverrideActive,
            serverlessEnvironment: process.env.VERCEL === "1",
          },
        };
        return NextResponse.json(fallbackPayload, {
          headers: { "Cache-Control": "private, no-store" },
        });
      }

      const archivePosts = await loadLocalInstagramArchive(12);
      if (archivePosts.length > 0) {
        const archivePayload: InstagramResponsePayload = {
          success: true,
          profile: {
            id: cfg.igAccountId,
            username: "kantahtangsel",
            name: "Kantah Tangerang Selatan (Arsip Lokal)",
            followersCount: 0,
            followsCount: 0,
            mediaCount: archivePosts.length,
            profilePictureUrl: "",
          },
          posts: archivePosts,
          comments: [],
          alertCount: 0,
          diagnostics: {
            mode: "archive_fallback",
            healthy: false,
            lastSyncedAt: archivePosts[0]?.publishedAt || null,
            tokenConfigured: true,
            tokenPlatform: cfg.tokenPlatform,
            igAccountId: cfg.igAccountId,
            ...diag,
            runtimeOverrideActive: cfg.runtimeOverrideActive,
            serverlessEnvironment: process.env.VERCEL === "1",
          },
        };
        return NextResponse.json(archivePayload, {
          headers: { "Cache-Control": "private, no-store" },
        });
      }

      return NextResponse.json(
        {
          success: true,
          profile: {
            id: cfg.igAccountId,
            username: "kantahtangsel",
            name: "Kantah Tangerang Selatan",
            followersCount: 0,
            followsCount: 0,
            mediaCount: 0,
            profilePictureUrl: "",
          },
          posts: [],
          comments: [],
          alertCount: 0,
          diagnostics: {
            mode: "blocked",
            healthy: false,
            lastSyncedAt: null,
            tokenConfigured: true,
            tokenPlatform: cfg.tokenPlatform,
            igAccountId: cfg.igAccountId,
            ...diag,
            runtimeOverrideActive: cfg.runtimeOverrideActive,
            serverlessEnvironment: process.env.VERCEL === "1",
          },
        } satisfies InstagramResponsePayload,
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }
  }

  // Token belum dikonfigurasi -> coba snapshot atau arsip lokal sebelum tampil kosong
  const snapshot = await loadInstagramSnapshot();
  if (snapshot) {
    return NextResponse.json(
      {
        success: true,
        profile: snapshot.profile,
        posts: snapshot.posts,
        comments: snapshot.comments,
        alertCount: snapshot.alertCount,
        diagnostics: {
          mode: "snapshot_fallback",
          healthy: false,
          lastSyncedAt: snapshot.syncedAt,
          tokenConfigured: false,
          tokenPlatform: "none",
          igAccountId: cfg.igAccountId,
          userMessage: "META_ACCESS_TOKEN belum dikonfigurasi di server.",
          hint: "Menampilkan snapshot terakhir. Isi META_ACCESS_TOKEN melalui .env.local atau Panel Admin.",
          runtimeOverrideActive: false,
          serverlessEnvironment: process.env.VERCEL === "1",
        },
      } satisfies InstagramResponsePayload,
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const archivePosts = await loadLocalInstagramArchive(12);
  return NextResponse.json(
    {
      success: true,
      profile: {
        id: cfg.igAccountId,
        username: "kantahtangsel",
        name: "Kantah Tangerang Selatan",
        followersCount: 0,
        followsCount: 0,
        mediaCount: archivePosts.length,
        profilePictureUrl: "",
      },
      posts: archivePosts,
      comments: [],
      alertCount: 0,
      diagnostics: {
        mode: archivePosts.length > 0 ? "archive_fallback" : "unconfigured",
        healthy: false,
        lastSyncedAt: archivePosts[0]?.publishedAt || null,
        tokenConfigured: false,
        tokenPlatform: "none",
        igAccountId: cfg.igAccountId,
        userMessage: "META_ACCESS_TOKEN belum dikonfigurasi di server.",
        hint: "Masukkan token Meta Graph API / Instagram Login yang aktif melalui .env.local atau Panel Admin.",
        runtimeOverrideActive: false,
        serverlessEnvironment: process.env.VERCEL === "1",
      },
    } satisfies InstagramResponsePayload,
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("instagram-post", getClientIp(req), 12, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => null)) as {
      action?: string;
      token?: string;
      igAccountId?: string;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Payload tidak valid." }, { status: 400 });
    }

    if (body.action === "clear_override") {
      await clearInstagramRuntimeConfig();
      cachedIgPayload = null;
      cachedIgAt = 0;
      return NextResponse.json(
        {
          success: true,
          message: "Konfigurasi token runtime lokal dihapus; kembali memakai .env server.",
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (body.action === "test_and_save") {
      const candidateToken = typeof body.token === "string" ? body.token.trim() : "";
      if (candidateToken.length < 20 || candidateToken.length > 1024 || /\s/.test(candidateToken)) {
        return NextResponse.json(
          { success: false, error: "Format META_ACCESS_TOKEN tidak valid." },
          { status: 400, headers: { "Cache-Control": "private, no-store" } }
        );
      }

      const rawIgId = typeof body.igAccountId === "string" ? body.igAccountId.trim() : "";
      const targetIgId = rawIgId || process.env.IG_ACCOUNT_ID?.trim() || DEFAULT_IG_ID;
      if (!/^\d{5,30}$/.test(targetIgId)) {
        return NextResponse.json(
          { success: false, error: "Format IG Account ID harus berupa angka 5-30 digit." },
          { status: 400, headers: { "Cache-Control": "private, no-store" } }
        );
      }

      try {
        const live = await fetchLiveInstagramData(candidateToken, targetIgId);
        await saveInstagramRuntimeConfig({ token: candidateToken, igAccountId: targetIgId });
        await saveInstagramSnapshot({
          syncedAt: live.syncedAt,
          profile: live.profile,
          posts: live.posts,
          comments: live.comments,
          alertCount: live.alertCount,
        });
        cachedIgPayload = null;
        cachedIgAt = 0;

        return NextResponse.json(
          {
            success: true,
            message: `Koneksi berhasil ke @${live.profile.username} (${live.profile.followersCount.toLocaleString("id-ID")} followers). Token disimpan ke konfigurasi runtime lokal.`,
            profile: live.profile,
          },
          { headers: { "Cache-Control": "private, no-store" } }
        );
      } catch (err: unknown) {
        const diag = diagnoseFailure(err);
        return NextResponse.json(
          {
            success: false,
            error: diag.userMessage,
            hint: diag.hint,
            metaErrorCode: diag.metaErrorCode,
            metaErrorSubcode: diag.metaErrorSubcode,
          },
          { status: 400, headers: { "Cache-Control": "private, no-store" } }
        );
      }
    }

    return NextResponse.json({ success: false, error: "Action tidak dikenal." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan saat memvalidasi konfigurasi Instagram." },
      { status: 500 }
    );
  }
}
