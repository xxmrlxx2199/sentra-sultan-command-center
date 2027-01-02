import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  deleteSocialMentionByExternalId,
  extractMentionTargetHandle,
  listSocialMentions,
  upsertSocialMentions,
  type SocialMentionInput,
} from "@/lib/social-mentions-store";
import { syncPublicSocialWebSearch } from "@/lib/social-web-search";
import {
  addTrackedSocialPost,
  deleteTrackedSocialPost,
  loadOtherChannelsConfig,
  loadTrackedSocialPosts,
  recordPlatformActivityDeltas,
  updateOtherChannelsConfig,
  type OtherSocialPlatform,
  type SocialActivityEvent,
  type TrackedSentiment,
  type TrackedSocialPost,
} from "@/lib/social-storage";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import {
  classifyArticleSentiment,
  hasWordMatch,
  LAND_KEYWORDS,
  TANGSEL_KEYWORDS,
} from "@/lib/news-classification";
import { formatWibDateTime as formatWibIso } from "@/lib/wib-time";
import { INITIAL_NEWS_DATA } from "@/types/news";

export interface LiveChannelFeedItem {
  id: string;
  text: string;
  publishedAt: string;
  permalink: string;
  thumbnail: string;
  likes: number;
  comments: number;
  shares: number;
}

export interface LiveChannelCommentItem {
  id: string;
  postId: string;
  postText: string;
  postUrl: string;
  username: string;
  text: string;
  publishedAt: string;
  isAlert: boolean;
}

export interface ThreadsPublicMentionItem {
  id: string;
  username: string;
  text: string;
  permalink: string;
  publishedAt: string;
  matchedQuery: string;
  sentiment: "Positif" | "Negatif" | "Netral";
  severity: "tinggi" | "sedang" | "rendah" | "none";
  isAlert: boolean;
  followUpNote?: string;
}

export interface LiveChannelState {
  status: "connected" | "unconfigured" | "error";
  accountName: string;
  handle: string;
  avatarUrl: string;
  followersCount: number | null;
  posts: LiveChannelFeedItem[];
  comments?: LiveChannelCommentItem[];
  publicMentions?: ThreadsPublicMentionItem[];
  keywordSearchStatus?: "active" | "no_permission" | "pending_review" | "error";
  keywordSearchNote?: string;
  activityEvents?: SocialActivityEvent[];
  lastSyncedAt: string | null;
  errorMessage?: string;
  tokenNotice?: string;
  profileUrl?: string;
  runtimeOverrideActive: boolean;
}

const THREADS_REFRESH_INTERVAL_MS = 15 * 24 * 60 * 60 * 1000;

async function maybeRefreshThreadsToken(
  token: string,
  lastRefreshedAt?: string,
  forceManual = false
): Promise<{ token: string; refreshed: boolean; note?: string; error?: string }> {
  if (!token) return { token, refreshed: false };
  const lastMs = lastRefreshedAt ? Date.parse(lastRefreshedAt) : 0;
  const isDue = !lastMs || Date.now() - lastMs >= THREADS_REFRESH_INTERVAL_MS;
  if (!forceManual && !isDue) {
    return { token, refreshed: false };
  }

  try {
    const refreshUrl = new URL("https://graph.threads.net/refresh_access_token");
    refreshUrl.searchParams.set("grant_type", "th_refresh_token");
    refreshUrl.searchParams.set("access_token", token);
    const res = await fetch(refreshUrl.toString(), {
      cache: "no-store",
      signal: AbortSignal.timeout(7000),
    });
    const body = (await res.json().catch(() => null)) as {
      access_token?: string;
      expires_in?: number;
      error?: { message?: string };
    } | null;

    if (res.ok && body?.access_token) {
      await updateOtherChannelsConfig({
        threadsToken: body.access_token,
        threadsRefreshedAt: new Date().toISOString(),
        threadsExpiresIn: typeof body.expires_in === "number" ? body.expires_in : undefined,
      });
      return {
        token: body.access_token,
        refreshed: true,
        note: "Masa aktif token Threads diperpanjang +60 hari otomatis.",
      };
    }

    // Meta rejects refresh if token is < 24h old; avoid retrying every request
    const errMsg = body?.error?.message || `HTTP ${res.status}`;
    if (!forceManual && res.status === 400 && /24 hour/i.test(errMsg)) {
      await updateOtherChannelsConfig({
        threadsRefreshedAt: new Date().toISOString(),
      });
    }
    return { token, refreshed: false, error: errMsg };
  } catch {
    return {
      token,
      refreshed: false,
      error: "Gagal terhubung saat menyegarkan token Threads.",
    };
  }
}

const ALERT_KEYWORDS = [
  "lama", "lambat", "mandek", "susah", "kecewa", "calo", "pungli",
  "sengketa", "tolong", "antrean", "antri", "belum selesai", "parah",
  "ribet", "persulit", "dipersulit", "mafia", "korupsi", "gugat",
];

function getSeededTrackedPosts(): TrackedSocialPost[] {
  const mapping: Record<string, OtherSocialPlatform> = {
    TikTok: "tiktok",
    "Twitter/X": "twitter",
    Facebook: "facebook",
    Threads: "threads",
  };
  return INITIAL_NEWS_DATA.filter((n) => Boolean(mapping[n.platform])).map((n) => {
    const plat = mapping[n.platform] || "tiktok";
    const sentiment: TrackedSentiment =
      n.sentiment === "positif" ? "Positif" : n.sentiment === "negatif" ? "Negatif" : "Netral";
    const hay = `${n.title} ${n.summary}`.toLowerCase();
    const authorHandle =
      extractHandleFromUrl(plat, n.sourceUrl) ||
      n.sourceName.match(/@[a-zA-Z0-9._-]+/)?.[0] ||
      "@kantahtangsel";
    return {
      id: n.id,
      platform: plat,
      url: n.sourceUrl,
      authorName: n.sourceName,
      authorHandle,
      title: n.title,
      caption: n.summary,
      thumbnail: "",
      publishedAt: n.publishedAt,
      views: 0,
      likes: n.metrics.likes,
      comments: n.metrics.comments,
      sentiment,
      isAlert: sentiment === "Negatif" && ALERT_KEYWORDS.some((kw) => hay.includes(kw)),
      note: n.followUpNote || "",
      source: "manual",
      createdAt: n.detectedAt,
    };
  });
}

function detectSocialPlatformFromUrl(rawUrl: string): {
  platform: OtherSocialPlatform;
  normalizedUrl: string;
} | null {
  const cleanUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!cleanUrl) return null;
  try {
    const host = new URL(cleanUrl).hostname.toLowerCase();
    const matches = (domain: string) => host === domain || host.endsWith(`.${domain}`);
    if (matches("tiktok.com") || matches("vm.tiktok.com") || matches("vt.tiktok.com")) {
      return { platform: "tiktok", normalizedUrl: cleanUrl };
    }
    if (matches("x.com") || matches("twitter.com")) {
      return { platform: "twitter", normalizedUrl: cleanUrl };
    }
    if (matches("facebook.com") || matches("fb.watch") || matches("fb.com")) {
      return { platform: "facebook", normalizedUrl: cleanUrl };
    }
    if (matches("threads.net") || matches("threads.com")) {
      return { platform: "threads", normalizedUrl: cleanUrl };
    }
    return null;
  } catch {
    return null;
  }
}

function extractHandleFromUrl(platform: OtherSocialPlatform, url: string): string {
  try {
    const pathname = new URL(url).pathname;
    if (platform === "tiktok" || platform === "threads") {
      const m = pathname.match(/^\/@([a-zA-Z0-9._-]+)/);
      if (m) return `@${m[1]}`;
    }
    if (platform === "twitter") {
      const m = pathname.match(/^\/([a-zA-Z0-9_]{1,20})\/status\//);
      if (m) return `@${m[1]}`;
    }
  } catch {
    // Ignore parse error
  }
  return "";
}

async function fetchPublicOembed(platform: OtherSocialPlatform, url: string) {
  const urlHandle = extractHandleFromUrl(platform, url);

  if (platform === "tiktok") {
    try {
      const res = await fetch(
        `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`,
        {
          cache: "no-store",
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          },
          signal: AbortSignal.timeout(7000),
        }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        title?: string;
        author_name?: string;
        author_unique_id?: string;
        thumbnail_url?: string;
        html?: string;
      };
      const cleanTitle = (data.title || "").trim().slice(0, 200);
      const cleanThumb = sanitizeExternalHttpUrl(data.thumbnail_url) || "";
      const cleanAuthor = (data.author_name || "").trim();
      const handle = data.author_unique_id ? `@${data.author_unique_id}` : urlHandle || "@tiktok";
      if (!cleanTitle && !cleanAuthor && !cleanThumb) {
        return null;
      }
      return {
        title: cleanTitle,
        caption: cleanTitle.slice(0, 1000),
        authorName: cleanAuthor || urlHandle || "Kreator TikTok",
        authorHandle: handle,
        thumbnail: cleanThumb,
      };
    } catch {
      return null;
    }
  }

  if (platform === "twitter") {
    try {
      const res = await fetch(
        `https://publish.twitter.com/oembed?omit_script=1&url=${encodeURIComponent(url)}`,
        { cache: "no-store", signal: AbortSignal.timeout(7000) }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as {
        author_name?: string;
        author_url?: string;
        html?: string;
      };
      const stripped = String(data.html || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const handleMatch = String(data.author_url || "").match(/\/([^/?]+)$/);
      const cleanAuthor = (data.author_name || "").trim();
      if (!stripped && !cleanAuthor) {
        return null;
      }
      return {
        title: stripped.slice(0, 120) || `Postingan X oleh ${cleanAuthor || urlHandle || "Warganet"}`,
        caption: stripped.slice(0, 1000),
        authorName: cleanAuthor || urlHandle || "Akun X",
        authorHandle: handleMatch ? `@${handleMatch[1]}` : urlHandle || "@x_user",
        thumbnail: "",
      };
    } catch {
      return null;
    }
  }

  return null;
}

const THREADS_SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const THREADS_SEARCH_QUERIES = [
  "Kantah Tangsel",
  "BPN Tangsel",
  "Kantah Tangerang Selatan",
  "BPN Tangerang Selatan",
  "SULTANTARU",
];

let cachedThreadsSearch: {
  tokenKey: string;
  cachedAt: number;
  data: {
    publicMentions: ThreadsPublicMentionItem[];
    keywordSearchStatus: "active" | "no_permission" | "pending_review" | "error";
    keywordSearchNote: string;
  };
} | null = null;

function isRelevantThreadsMention(text: string): boolean {
  const lower = text.toLowerCase();
  if (/kantahtangsel|bpntangsel|sultantaru/.test(lower)) return true;
  return hasWordMatch(lower, LAND_KEYWORDS) && hasWordMatch(lower, TANGSEL_KEYWORDS);
}

async function fetchThreadsPublicMentions(
  token: string,
  ownUsername: string,
  forceRefresh = false
): Promise<{
  publicMentions: ThreadsPublicMentionItem[];
  keywordSearchStatus: "active" | "no_permission" | "pending_review" | "error";
  keywordSearchNote: string;
}> {
  const tokenKey = `${token.slice(0, 12)}:${token.length}:${ownUsername.toLowerCase()}`;
  if (
    !forceRefresh &&
    cachedThreadsSearch &&
    cachedThreadsSearch.tokenKey === tokenKey &&
    Date.now() - cachedThreadsSearch.cachedAt < THREADS_SEARCH_CACHE_TTL_MS
  ) {
    return cachedThreadsSearch.data;
  }

  let anySuccess = false;
  let permissionDenied = false;
  let ownMatchedCount = 0;
  const seenIds = new Set<string>();
  const mentions: ThreadsPublicMentionItem[] = [];
  const cleanOwn = ownUsername.replace(/^@/, "").toLowerCase();

  const pushThreadMention = (
    item: {
      id?: string;
      text?: string;
      username?: string;
      permalink?: string;
      timestamp?: string;
    },
    matchedQuery: string,
    requireRelevanceMatch: boolean
  ) => {
    if (!item?.id || !item?.text) return;
    const author = (item.username || "").replace(/^@/, "").trim();
    if (author && author.toLowerCase() === cleanOwn) {
      ownMatchedCount++;
      return;
    }
    if (seenIds.has(item.id)) return;
    if (requireRelevanceMatch && !isRelevantThreadsMention(item.text)) return;
    seenIds.add(item.id);

    const lower = item.text.toLowerCase();
    const cls = classifyArticleSentiment(item.text, "");
    const sentiment: "Positif" | "Negatif" | "Netral" =
      cls.sentiment === "positif"
        ? "Positif"
        : cls.sentiment === "negatif"
          ? "Negatif"
          : "Netral";
    const isAlert =
      sentiment === "Negatif" &&
      (cls.severity === "tinggi" || ALERT_KEYWORDS.some((kw) => lower.includes(kw)));

    mentions.push({
      id: item.id,
      username: author ? `@${author}` : "@warga_threads",
      text: item.text.trim(),
      permalink: sanitizeExternalHttpUrl(item.permalink) || "https://www.threads.com/",
      publishedAt: formatWibIso(item.timestamp || ""),
      matchedQuery,
      sentiment,
      severity: cls.severity,
      isAlert,
      followUpNote: cls.followUpNote,
    });
  };

  type ThreadsSearchRawResponse = {
    data?: Array<{
      id?: string;
      text?: string;
      username?: string;
      permalink?: string;
      timestamp?: string;
    }>;
    error?: { message?: string; code?: number };
  };

  const [results, tagMentionsSettled] = await Promise.all([
    Promise.allSettled(
      THREADS_SEARCH_QUERIES.map(async (q) => {
        const url = new URL("https://graph.threads.net/v1.0/keyword_search");
        url.searchParams.set("q", q);
        url.searchParams.set("search_type", "RECENT");
        url.searchParams.set("fields", "id,text,username,permalink,timestamp");
        url.searchParams.set("limit", "15");

        const res = await fetch(url.toString(), {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(7000),
        });
        const json = (await res.json().catch(() => null)) as ThreadsSearchRawResponse | null;
        return { q, ok: res.ok, status: res.status, json };
      })
    ),
    (async () => {
      try {
        const url = new URL("https://graph.threads.net/v1.0/me/mentions");
        url.searchParams.set("fields", "id,text,username,permalink,timestamp");
        url.searchParams.set("limit", "15");
        const res = await fetch(url.toString(), {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(7000),
        });
        const json = (await res.json().catch(() => null)) as ThreadsSearchRawResponse | null;
        return { ok: res.ok, json };
      } catch {
        return { ok: false, json: null };
      }
    })(),
  ]);

  for (const r of results) {
    if (r.status !== "fulfilled") continue;
    const { q, ok, json } = r.value;
    if (!ok) {
      if (json?.error?.code === 10) permissionDenied = true;
      continue;
    }
    anySuccess = true;
    for (const item of json?.data || []) {
      pushThreadMention(item, q, true);
    }
  }

  let mentionsTagNote = "";
  if (tagMentionsSettled.ok) {
    anySuccess = true;
    for (const item of tagMentionsSettled.json?.data || []) {
      pushThreadMention(item, `@${cleanOwn} (Tag)`, false);
    }
    mentionsTagNote = "Endpoint /me/mentions aktif.";
  } else if (tagMentionsSettled.json?.error?.code === 10) {
    mentionsTagNote = "Izin threads_manage_mentions juga belum dibuka Meta.";
  }

  mentions.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  let payload: {
    publicMentions: ThreadsPublicMentionItem[];
    keywordSearchStatus: "active" | "no_permission" | "pending_review" | "error";
    keywordSearchNote: string;
  };

  if (mentions.length > 0) {
    payload = {
      publicMentions: mentions,
      keywordSearchStatus: "active",
      keywordSearchNote: `${mentions.length} mention publik warga ditemukan di Threads resmi.`,
    };
  } else if (anySuccess && ownMatchedCount > 0) {
    payload = {
      publicMentions: [],
      keywordSearchStatus: "pending_review",
      keywordSearchNote: [
        `Izin threads_keyword_search aktif (${ownMatchedCount} utas akun sendiri cocok). Menunggu App Review Meta untuk membaca postingan publik warga lain.`,
        mentionsTagNote,
      ]
        .filter(Boolean)
        .join(" "),
    };
  } else if (permissionDenied && !anySuccess) {
    payload = {
      publicMentions: [],
      keywordSearchStatus: "no_permission",
      keywordSearchNote: [
        "Token Threads belum memiliki izin threads_keyword_search (Meta code 10).",
        mentionsTagNote,
      ]
        .filter(Boolean)
        .join(" "),
    };
  } else if (anySuccess) {
    payload = {
      publicMentions: [],
      keywordSearchStatus: "active",
      keywordSearchNote: [
        "Keyword search Threads aktif; belum ada mention publik baru.",
        mentionsTagNote,
      ]
        .filter(Boolean)
        .join(" "),
    };
  } else {
    payload = {
      publicMentions: [],
      keywordSearchStatus: "error",
      keywordSearchNote: "Gagal mengakses endpoint keyword_search Threads.",
    };
  }

  cachedThreadsSearch = {
    tokenKey,
    cachedAt: Date.now(),
    data: payload,
  };
  return payload;
}

async function fetchLiveThreadsState(
  token: string,
  runtimeOverrideActive: boolean,
  options: { includeKeywordSearch?: boolean; forceRefresh?: boolean } = {}
): Promise<LiveChannelState> {
  if (!token) {
    return {
      status: "unconfigured",
      accountName: "Kantah Tangerang Selatan",
      handle: "@kantahtangsel",
      avatarUrl: "",
      followersCount: null,
      posts: [],
      lastSyncedAt: null,
      runtimeOverrideActive: false,
    };
  }

  try {
    const profileRes = await fetch(
      "https://graph.threads.net/v1.0/me?fields=id,username,name,threads_profile_picture_url",
      {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!profileRes.ok) {
      const errBody = (await profileRes.json().catch(() => null)) as {
        error?: { message?: string; code?: number };
      } | null;
      throw new Error(
        errBody?.error?.message || `Threads API HTTP ${profileRes.status}`
      );
    }

    const prof = (await profileRes.json()) as {
      id?: string;
      username?: string;
      name?: string;
      threads_profile_picture_url?: string;
    };

    const postsRes = await fetch(
      "https://graph.threads.net/v1.0/me/threads?fields=id,media_type,text,permalink,timestamp,thumbnail_url,media_url&limit=15",
      {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }
    );

    const postsJson = postsRes.ok
      ? ((await postsRes.json().catch(() => ({ data: [] }))) as {
          data?: Array<{
            id: string;
            text?: string;
            permalink?: string;
            timestamp?: string;
            thumbnail_url?: string;
            media_url?: string;
          }>;
        })
      : { data: [] };

    const posts: LiveChannelFeedItem[] = (postsJson.data || []).map((p) => ({
      id: p.id,
      text: p.text || "(Utas media Threads)",
      publishedAt: formatWibIso(p.timestamp || ""),
      permalink: sanitizeExternalHttpUrl(p.permalink) || "https://www.threads.net/@kantahtangsel",
      thumbnail: sanitizeExternalHttpUrl(p.thumbnail_url || p.media_url) || "",
      likes: 0,
      comments: 0,
      shares: 0,
    }));

    const handle = prof.username ? `@${prof.username}` : "@kantahtangsel";
    const profileUrl = `https://www.threads.net/${handle}`;
    const threadsComments: LiveChannelCommentItem[] = [];
    let followersCount: number | null = null;

    // Fetch live Threads followers insights + per-post likes & replies across 15 latest posts in chunks of 5
    const userInsightsPromise = fetch(
      "https://graph.threads.net/v1.0/me/threads_insights?metric=followers_count",
      {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(6000),
      }
    )
      .then(async (r) => (r.ok ? r.json() : null))
      .catch(() => null);

    type PostDetailValue = { postId: string; ins: unknown; rep: unknown };
    const postDetailsSettled: PromiseSettledResult<PostDetailValue>[] = [];
    const targetPosts = posts.slice(0, 15);
    for (let i = 0; i < targetPosts.length; i += 5) {
      const batch = targetPosts.slice(i, i + 5);
      const batchSettled = await Promise.allSettled(
        batch.map(async (post) => {
          const [insRes, repRes] = await Promise.allSettled([
            fetch(
              `https://graph.threads.net/v1.0/${encodeURIComponent(post.id)}/insights?metric=likes,replies`,
              {
                cache: "no-store",
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(6000),
              }
            ).then(async (r) => (r.ok ? r.json() : null)),
            fetch(
              `https://graph.threads.net/v1.0/${encodeURIComponent(post.id)}/replies?fields=id,text,username,timestamp,permalink&limit=25`,
              {
                cache: "no-store",
                headers: { Authorization: `Bearer ${token}` },
                signal: AbortSignal.timeout(6000),
              }
            ).then(async (r) => (r.ok ? r.json() : null)),
          ]);

          return {
            postId: post.id,
            ins: insRes.status === "fulfilled" ? insRes.value : null,
            rep: repRes.status === "fulfilled" ? repRes.value : null,
          };
        })
      );
      postDetailsSettled.push(...batchSettled);
    }

    const userInsightsValue = await userInsightsPromise;
    const userInsightsSettled: PromiseSettledResult<unknown> = {
      status: "fulfilled",
      value: userInsightsValue,
    };

    if (userInsightsSettled.status === "fulfilled" && userInsightsSettled.value) {
      const uData = (
        userInsightsSettled.value as {
          data?: Array<{
            name?: string;
            total_value?: { value?: number };
            values?: Array<{ value?: number }>;
          }>;
        }
      ).data;
      const fcMetric = uData?.find((m) => m.name === "followers_count");
      const val =
        typeof fcMetric?.total_value?.value === "number"
          ? fcMetric.total_value.value
          : typeof fcMetric?.values?.[fcMetric.values.length - 1]?.value === "number"
            ? fcMetric.values[fcMetric.values.length - 1].value
            : null;
      if (typeof val === "number") {
        followersCount = val;
      }
    }

    for (const settled of postDetailsSettled) {
      if (settled.status !== "fulfilled" || !settled.value) continue;
      const { postId, ins, rep } = settled.value as {
        postId: string;
        ins: {
          data?: Array<{
            name?: string;
            values?: Array<{ value?: number }>;
          }>;
        } | null;
        rep: {
          data?: Array<{
            id: string;
            text?: string;
            username?: string;
            timestamp?: string;
            permalink?: string;
          }>;
        } | null;
      };
      const postObj = posts.find((p) => p.id === postId);
      if (!postObj) continue;

      for (const metric of ins?.data || []) {
        const val = Number(metric.values?.[0]?.value || 0);
        if (metric.name === "likes") postObj.likes = val;
        if (metric.name === "replies") postObj.comments = val;
      }

      for (const r of rep?.data || []) {
        if (!r?.text) continue;
        const lower = r.text.toLowerCase();
        threadsComments.push({
          id: r.id,
          postId: postObj.id,
          postText: postObj.text.slice(0, 80),
          postUrl: sanitizeExternalHttpUrl(r.permalink) || postObj.permalink,
          username: r.username ? `@${r.username}` : "@warga",
          text: r.text,
          publishedAt: formatWibIso(r.timestamp || ""),
          isAlert: ALERT_KEYWORDS.some((kw) => lower.includes(kw)),
        });
      }
      if (postObj.comments === 0 && rep?.data?.length) {
        postObj.comments = rep.data.length;
      }
    }

    threadsComments.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

    const activityEvents = await recordPlatformActivityDeltas({
      platform: "threads",
      followersCount,
      profileUrl,
      items: posts.map((p) => ({
        id: p.id,
        title: p.text.slice(0, 90),
        likes: p.likes,
        targetUrl: p.permalink,
      })),
    });

    const searchInfo = options.includeKeywordSearch
      ? await fetchThreadsPublicMentions(
          token,
          prof.username || "kantahtangsel",
          Boolean(options.forceRefresh)
        )
      : {
          publicMentions: [],
          keywordSearchStatus: undefined,
          keywordSearchNote: undefined,
        };

    return {
      status: "connected",
      accountName: prof.name || "Kantah Tangerang Selatan",
      handle,
      avatarUrl: sanitizeExternalHttpUrl(prof.threads_profile_picture_url) || "",
      followersCount,
      posts,
      comments: threadsComments,
      publicMentions: searchInfo.publicMentions,
      keywordSearchStatus: searchInfo.keywordSearchStatus,
      keywordSearchNote: searchInfo.keywordSearchNote,
      activityEvents,
      lastSyncedAt: formatWibIso(new Date().toISOString()),
      tokenNotice: "Auto-refresh 60 hari aktif",
      profileUrl,
      runtimeOverrideActive,
    };
  } catch (err: unknown) {
    return {
      status: "error",
      accountName: "Kantah Tangerang Selatan",
      handle: "@kantahtangsel",
      avatarUrl: "",
      followersCount: null,
      posts: [],
      lastSyncedAt: null,
      errorMessage: err instanceof Error ? err.message : "Gagal memuat Threads API.",
      runtimeOverrideActive,
    };
  }
}

async function fetchLiveFacebookState(
  token: string,
  pageId: string,
  runtimeOverrideActive: boolean,
  customProfileUrl?: string
): Promise<LiveChannelState> {
  if (!token) {
    return {
      status: "unconfigured",
      accountName: "Kantah Tangerang Selatan",
      handle: "Profil Pribadi Aktif",
      avatarUrl: "",
      followersCount: null,
      posts: [],
      lastSyncedAt: null,
      profileUrl: customProfileUrl || "https://www.facebook.com/",
      runtimeOverrideActive: false,
    };
  }

  try {
    type FbPageNode = {
      id?: string;
      name?: string;
      link?: string;
      access_token?: string;
      followers_count?: number;
      fan_count?: number;
      picture?: { data?: { url?: string } };
    };

    const pickFromAccounts = async (
      preferredId: string
    ): Promise<{ page: FbPageNode | null; errorMsg?: string }> => {
      const accRes = await fetch(
        "https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token,followers_count,fan_count,picture{url},link&limit=25",
        {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!accRes.ok) {
        const errBody = (await accRes.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        return { page: null, errorMsg: errBody?.error?.message };
      }
      const accJson = (await accRes.json().catch(() => ({ data: [] }))) as {
        data?: FbPageNode[];
      };
      const list = accJson.data || [];
      if (list.length === 0) {
        return {
          page: null,
          errorMsg:
            "Token valid, tapi belum ada Facebook Page yang di-assign ke System User / akun ini atau izin pages_show_list belum aktif.",
        };
      }
      const exact = preferredId ? list.find((item) => item.id === preferredId) : undefined;
      const matched =
        exact ||
        list.find((item) => /tangsel|tangerang\s*selatan|pertanahan/i.test(item.name || "")) ||
        list[0];
      return { page: matched || null };
    };

    const targetNode = pageId ? encodeURIComponent(pageId) : "me";
    const pageRes = await fetch(
      `https://graph.facebook.com/v21.0/${targetNode}?fields=id,name,followers_count,fan_count,picture{url},link`,
      {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      }
    );

    let pageData: FbPageNode | null = null;
    let effectiveToken = token;

    if (pageRes.ok) {
      pageData = (await pageRes.json()) as FbPageNode;
    } else {
      const errBody = (await pageRes.json().catch(() => null)) as {
        error?: { message?: string; code?: number };
      } | null;
      const discovered = await pickFromAccounts(pageId);
      if (discovered.page) {
        pageData = discovered.page;
        if (discovered.page.access_token) {
          effectiveToken = discovered.page.access_token;
        }
      } else {
        throw new Error(
          discovered.errorMsg ||
            errBody?.error?.message ||
            `Facebook Page API HTTP ${pageRes.status}`
        );
      }
    }

    const resolvedId = encodeURIComponent(pageData.id || targetNode);
    let postsRes = await fetch(
      `https://graph.facebook.com/v21.0/${resolvedId}/posts?fields=id,message,created_time,permalink_url,full_picture,shares,likes.summary(true),comments.summary(true)&limit=9`,
      {
        cache: "no-store",
        headers: { Authorization: `Bearer ${effectiveToken}` },
        signal: AbortSignal.timeout(8000),
      }
    );

    // System User tokens sometimes require the Page-scoped token returned by /me/accounts for /posts
    if (!postsRes.ok && effectiveToken === token) {
      const discovered = await pickFromAccounts(pageData.id || pageId);
      if (discovered.page?.access_token) {
        effectiveToken = discovered.page.access_token;
        postsRes = await fetch(
          `https://graph.facebook.com/v21.0/${resolvedId}/posts?fields=id,message,created_time,permalink_url,full_picture,shares,likes.summary(true),comments.summary(true)&limit=9`,
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${effectiveToken}` },
            signal: AbortSignal.timeout(8000),
          }
        );
      }
    }

    const postsJson = postsRes.ok
      ? ((await postsRes.json().catch(() => ({ data: [] }))) as {
          data?: Array<{
            id: string;
            message?: string;
            created_time?: string;
            permalink_url?: string;
            full_picture?: string;
            shares?: { count?: number };
            likes?: { summary?: { total_count?: number } };
            comments?: { summary?: { total_count?: number } };
          }>;
        })
      : { data: [] };

    const posts: LiveChannelFeedItem[] = (postsJson.data || []).map((p) => ({
      id: p.id,
      text: p.message || "(Unggahan Facebook Page)",
      publishedAt: formatWibIso(p.created_time || ""),
      permalink: sanitizeExternalHttpUrl(p.permalink_url) || "https://www.facebook.com/",
      thumbnail: sanitizeExternalHttpUrl(p.full_picture) || "",
      likes: Number(p.likes?.summary?.total_count || 0),
      comments: Number(p.comments?.summary?.total_count || 0),
      shares: Number(p.shares?.count || 0),
    }));

    // Fetch recent comments on FB posts that have comments (fail-safe)
    const fbComments: LiveChannelCommentItem[] = [];
    const postsWithFbComments = posts.filter((p) => p.comments > 0).slice(0, 9);
    if (postsWithFbComments.length > 0) {
      const settledComments = await Promise.allSettled(
        postsWithFbComments.map(async (post) => {
          const cRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(post.id)}/comments?fields=id,message,created_time,from{name},permalink_url&limit=25`,
            {
              cache: "no-store",
              headers: { Authorization: `Bearer ${effectiveToken}` },
              signal: AbortSignal.timeout(6000),
            }
          );
          if (!cRes.ok) return { post, items: [] };
          const cJson = (await cRes.json().catch(() => ({ data: [] }))) as {
            data?: Array<{
              id: string;
              message?: string;
              created_time?: string;
              from?: { name?: string };
              permalink_url?: string;
            }>;
          };
          return { post, items: cJson.data || [] };
        })
      );

      for (const s of settledComments) {
        if (s.status !== "fulfilled") continue;
        const { post, items } = s.value;
        for (const c of items) {
          if (!c?.message) continue;
          const lower = c.message.toLowerCase();
          fbComments.push({
            id: c.id,
            postId: post.id,
            postText: post.text.slice(0, 80),
            postUrl: sanitizeExternalHttpUrl(c.permalink_url) || post.permalink,
            username: c.from?.name || "Warga Facebook",
            text: c.message,
            publishedAt: formatWibIso(c.created_time || ""),
            isAlert: ALERT_KEYWORDS.some((kw) => lower.includes(kw)),
          });
        }
      }
      fbComments.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    }

    return {
      status: "connected",
      accountName: pageData.name || "Kantor Pertanahan Kota Tangerang Selatan",
      handle: pageData.id ? `Page ID: ${pageData.id}` : "Facebook Page",
      avatarUrl: sanitizeExternalHttpUrl(pageData.picture?.data?.url) || "",
      followersCount:
        typeof pageData.followers_count === "number"
          ? pageData.followers_count
          : typeof pageData.fan_count === "number"
            ? pageData.fan_count
            : null,
      posts,
      comments: fbComments,
      lastSyncedAt: formatWibIso(new Date().toISOString()),
      profileUrl: sanitizeExternalHttpUrl(pageData.link) || customProfileUrl || "https://www.facebook.com/",
      runtimeOverrideActive,
    };
  } catch (err: unknown) {
    return {
      status: "error",
      accountName: "Kantor Pertanahan Kota Tangerang Selatan",
      handle: pageId ? `Page ID: ${pageId}` : "Facebook Page",
      avatarUrl: "",
      followersCount: null,
      posts: [],
      lastSyncedAt: null,
      profileUrl: customProfileUrl || "https://www.facebook.com/",
      errorMessage: err instanceof Error ? err.message : "Gagal memuat Facebook Page API.",
      runtimeOverrideActive,
    };
  }
}

const OTHER_CHANNELS_CACHE_TTL_MS = 3 * 60 * 1000;

interface OtherChannelsResponsePayload {
  success: true;
  threads: LiveChannelState;
  facebook: LiveChannelState;
  trackedPosts: TrackedSocialPost[];
  serverlessEnvironment: boolean;
}

let cachedOtherPayload: OtherChannelsResponsePayload | null = null;
let cachedOtherAt = 0;

function invalidateOtherChannelsCache() {
  cachedOtherPayload = null;
  cachedOtherAt = 0;
}

function channelStateToMentionInputs(
  platform: "threads" | "facebook",
  state: LiveChannelState
): SocialMentionInput[] {
  if (state.status !== "connected") return [];
  const items: SocialMentionInput[] = [];
  const defaultTarget = state.handle.startsWith("@") ? state.handle : "";

  for (const p of state.posts) {
    items.push({
      platform,
      itemKind: "post",
      externalId: p.id,
      authorName: state.accountName,
      authorHandle: state.handle,
      text: p.text,
      url: p.permalink,
      publishedAt: p.publishedAt,
      sourceType: "official",
      likes: p.likes,
      comments: p.comments,
      shares: p.shares,
    });
  }

  for (const c of state.comments || []) {
    items.push({
      platform,
      itemKind: platform === "threads" ? "reply" : "comment",
      externalId: c.id,
      parentExternalId: c.postId,
      authorName: c.username,
      authorHandle: c.username.startsWith("@") ? c.username : "",
      replyToHandle: extractMentionTargetHandle(c.text) || defaultTarget,
      text: c.text,
      url: c.postUrl,
      publishedAt: c.publishedAt,
      sourceType: "official",
      isAlert: c.isAlert,
    });
  }

  for (const m of state.publicMentions || []) {
    const sentimentLower = m.sentiment.toLowerCase();
    items.push({
      platform,
      itemKind: "mention",
      externalId: m.id,
      authorName: m.username,
      authorHandle: m.username.startsWith("@") ? m.username : "",
      replyToHandle: extractMentionTargetHandle(m.text) || defaultTarget,
      text: m.text,
      url: m.permalink,
      publishedAt: m.publishedAt,
      sourceType: "public",
      sentiment:
        sentimentLower === "positif" || sentimentLower === "negatif"
          ? sentimentLower
          : "netral",
      severity: m.severity,
      isAlert: m.isAlert,
    });
  }

  return items;
}

function trackedPostToMentionInput(item: TrackedSocialPost): SocialMentionInput {
  const sentimentLower = item.sentiment.toLowerCase();
  return {
    platform: item.platform,
    itemKind: "post",
    externalId: item.id,
    authorName: item.authorName,
    authorHandle: item.authorHandle,
    text: [item.title, item.caption].filter(Boolean).join(" — "),
    url: item.url,
    publishedAt: item.publishedAt,
    sourceType: "manual",
    sentiment:
      sentimentLower === "positif" || sentimentLower === "negatif"
        ? sentimentLower
        : "netral",
    isAlert: item.isAlert,
    likes: item.likes,
    comments: item.comments,
    views: item.views,
  };
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("social-other-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  if (req.nextUrl.searchParams.get("trackedOnly") === "1") {
    const trackedPosts = await loadTrackedSocialPosts(getSeededTrackedPosts());
    return NextResponse.json(
      {
        success: true,
        trackedPosts,
        serverlessEnvironment: process.env.VERCEL === "1",
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const forceRefresh = req.nextUrl.searchParams.get("refresh") === "1";
  if (!forceRefresh && cachedOtherPayload && Date.now() - cachedOtherAt < OTHER_CHANNELS_CACHE_TTL_MS) {
    return NextResponse.json(cachedOtherPayload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const runtimeCfg = await loadOtherChannelsConfig();
  const rawThreadsToken =
    runtimeCfg?.threadsToken || process.env.THREADS_ACCESS_TOKEN?.trim() || "";
  const threadsRefresh = rawThreadsToken
    ? await maybeRefreshThreadsToken(rawThreadsToken, runtimeCfg?.threadsRefreshedAt)
    : { token: "", refreshed: false };
  const threadsToken = threadsRefresh.token;
  const fbToken =
    runtimeCfg?.fbPageToken || process.env.FB_PAGE_ACCESS_TOKEN?.trim() || "";
  const fbPageId =
    runtimeCfg?.fbPageId || process.env.FB_PAGE_ID?.trim() || "";

  const [threadsState, facebookState] = await Promise.all([
    fetchLiveThreadsState(
      threadsToken,
      Boolean(runtimeCfg?.threadsToken || threadsRefresh.refreshed),
      { includeKeywordSearch: true, forceRefresh }
    ),
    fetchLiveFacebookState(
      fbToken,
      fbPageId,
      Boolean(runtimeCfg?.fbPageToken),
      runtimeCfg?.fbProfileUrl
    ),
    syncPublicSocialWebSearch({ force: forceRefresh }).catch(() => null),
  ]);
  if (threadsState.status === "connected" && threadsRefresh.note) {
    threadsState.tokenNotice = threadsRefresh.note;
  }

  const trackedPosts = await loadTrackedSocialPosts(getSeededTrackedPosts());
  const mentionInputs = [
    ...channelStateToMentionInputs("threads", threadsState),
    ...channelStateToMentionInputs("facebook", facebookState),
    ...trackedPosts.map(trackedPostToMentionInput),
  ];
  await upsertSocialMentions(mentionInputs).catch(() => 0);

  // Gabungkan mention Threads publik hasil Web Search API dari social_mentions
  const storedThreadsMentions = await listSocialMentions({
    platform: "threads",
    itemKind: "mention",
    limit: 25,
  }).catch(() => []);
  if (storedThreadsMentions.length > 0) {
    const existingMentions = [...(threadsState.publicMentions || [])];
    const seenUrls = new Set(existingMentions.map((m) => m.permalink));
    const seenIds = new Set(existingMentions.map((m) => m.id));
    let addedFromIndex = 0;

    for (const stored of storedThreadsMentions) {
      if (seenIds.has(stored.externalId) || seenUrls.has(stored.url)) continue;
      seenIds.add(stored.externalId);
      seenUrls.add(stored.url);
      addedFromIndex += 1;
      existingMentions.push({
        id: stored.id,
        username: stored.authorHandle || stored.authorName || "@warga_threads",
        text: stored.text,
        permalink: sanitizeExternalHttpUrl(stored.url) || "https://www.threads.com/",
        publishedAt: stored.publishedAt,
        matchedQuery: stored.externalId.startsWith("websearch:")
          ? "Indeks Web (Search API)"
          : "Mention Threads",
        sentiment:
          stored.sentiment === "positif"
            ? "Positif"
            : stored.sentiment === "negatif"
              ? "Negatif"
              : "Netral",
        severity: stored.severity,
        isAlert: stored.isAlert,
        followUpNote: stored.aiReason,
      });
    }

    if (addedFromIndex > 0) {
      existingMentions.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
      threadsState.publicMentions = existingMentions;
      threadsState.keywordSearchStatus = "active";
      threadsState.keywordSearchNote = [
        threadsState.keywordSearchNote,
        `${addedFromIndex} utas publik ditemukan melalui Indeks Web Search API.`,
      ]
        .filter(Boolean)
        .join(" ");
    }
  }

  const payload: OtherChannelsResponsePayload = {
    success: true,
    threads: threadsState,
    facebook: facebookState,
    trackedPosts,
    serverlessEnvironment: process.env.VERCEL === "1",
  };
  cachedOtherPayload = payload;
  cachedOtherAt = Date.now();

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("social-other-post", getClientIp(req), 25, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Payload tidak valid." }, { status: 400 });
    }

    const action = typeof body.action === "string" ? body.action.trim() : "";

    // Token configuration strictly reserved for Admin
    if (
      action === "save_threads_token" ||
      action === "refresh_threads_token" ||
      action === "clear_threads_token" ||
      action === "save_fb_token" ||
      action === "save_fb_profile_url" ||
      action === "clear_fb_token"
    ) {
      const auth = await authorizeApiRequest(req, {
        allowedRoles: ["admin"],
        requireSameOriginForCookieMutation: true,
      });
      if (!auth.ok) return auth.response;

      const noStoreHeaders = { "Cache-Control": "private, no-store" };

      if (action === "save_fb_profile_url") {
        const rawUrl = typeof body.profileUrl === "string" ? body.profileUrl.trim() : "";
        if (!rawUrl) {
          await updateOtherChannelsConfig({ clearFbProfileUrl: true });
          invalidateOtherChannelsCache();
          return NextResponse.json(
            {
              success: true,
              message: "Link profil Facebook dikembalikan ke default.",
            },
            { headers: noStoreHeaders }
          );
        }
        const safeUrl = sanitizeExternalHttpUrl(rawUrl);
        let isFbHost = false;
        if (safeUrl) {
          try {
            const h = new URL(safeUrl).hostname.toLowerCase();
            isFbHost =
              h === "facebook.com" ||
              h.endsWith(".facebook.com") ||
              h === "fb.com" ||
              h.endsWith(".fb.com");
          } catch {
            isFbHost = false;
          }
        }
        if (!safeUrl || !isFbHost) {
          return NextResponse.json(
            {
              success: false,
              error: "Masukkan URL profil Facebook yang valid (facebook.com / fb.com).",
            },
            { status: 400, headers: noStoreHeaders }
          );
        }
        await updateOtherChannelsConfig({ fbProfileUrl: safeUrl });
        invalidateOtherChannelsCache();
        return NextResponse.json(
          {
            success: true,
            message: "Link profil Facebook aktif tersimpan.",
          },
          { headers: noStoreHeaders }
        );
      }

      if (action === "clear_threads_token") {
        cachedThreadsSearch = null;
        invalidateOtherChannelsCache();
        await updateOtherChannelsConfig({ clearThreads: true });
        return NextResponse.json(
          { success: true, message: "Token Threads runtime dihapus." },
          { headers: noStoreHeaders }
        );
      }
      if (action === "refresh_threads_token") {
        const runtimeCfg = await loadOtherChannelsConfig();
        const currentToken =
          runtimeCfg?.threadsToken || process.env.THREADS_ACCESS_TOKEN?.trim() || "";
        if (!currentToken) {
          return NextResponse.json(
            { success: false, error: "Token Threads belum dikonfigurasi." },
            { status: 400, headers: noStoreHeaders }
          );
        }
        const refreshed = await maybeRefreshThreadsToken(
          currentToken,
          runtimeCfg?.threadsRefreshedAt,
          true
        );
        if (!refreshed.refreshed) {
          const isTooNew = refreshed.error && /24\s*hour/i.test(refreshed.error);
          return NextResponse.json(
            {
              success: false,
              error: isTooNew
                ? "Meta mewajibkan token berumur minimal 24 jam sebelum diperpanjang (+60 hari). Sistem akan otomatis memperpanjangnya berkala setelah >24 jam."
                : refreshed.error || "Gagal memperpanjang masa aktif token Threads.",
            },
            { status: 400, headers: noStoreHeaders }
          );
        }
        invalidateOtherChannelsCache();
        return NextResponse.json(
          {
            success: true,
            message:
              refreshed.note ||
              "Masa aktif token Threads berhasil diperpanjang +60 hari.",
          },
          { headers: noStoreHeaders }
        );
      }
      if (action === "clear_fb_token") {
        await updateOtherChannelsConfig({ clearFb: true });
        invalidateOtherChannelsCache();
        return NextResponse.json(
          { success: true, message: "Token Facebook Page runtime dihapus." },
          { headers: noStoreHeaders }
        );
      }
      if (action === "save_threads_token") {
        const token = typeof body.token === "string" ? body.token.trim() : "";
        if (token.length < 20 || token.length > 1024 || /\s/.test(token)) {
          return NextResponse.json(
            { success: false, error: "Format token Threads tidak valid." },
            { status: 400, headers: noStoreHeaders }
          );
        }
        const tested = await fetchLiveThreadsState(token, true);
        if (tested.status !== "connected") {
          return NextResponse.json(
            { success: false, error: tested.errorMessage || "Verifikasi token Threads gagal." },
            { status: 400, headers: noStoreHeaders }
          );
        }
        cachedThreadsSearch = null;
        await updateOtherChannelsConfig({
          threadsToken: token,
          threadsRefreshedAt: new Date().toISOString(),
        });
        invalidateOtherChannelsCache();
        return NextResponse.json(
          {
            success: true,
            message: `Threads terhubung ke ${tested.handle} (${tested.posts.length} utas dimuat).`,
          },
          { headers: noStoreHeaders }
        );
      }
      if (action === "save_fb_token") {
        const token = typeof body.token === "string" ? body.token.trim() : "";
        const pageId = typeof body.pageId === "string" ? body.pageId.trim() : "";
        if (token.length < 20 || token.length > 1024 || /\s/.test(token)) {
          return NextResponse.json(
            { success: false, error: "Format Facebook Page token tidak valid." },
            { status: 400, headers: noStoreHeaders }
          );
        }
        if (pageId && !/^\d{5,30}$/.test(pageId)) {
          return NextResponse.json(
            { success: false, error: "Page ID harus berupa angka 5-30 digit." },
            { status: 400, headers: noStoreHeaders }
          );
        }
        const tested = await fetchLiveFacebookState(token, pageId, true);
        if (tested.status !== "connected") {
          return NextResponse.json(
            { success: false, error: tested.errorMessage || "Verifikasi Facebook Page token gagal." },
            { status: 400, headers: noStoreHeaders }
          );
        }
        const resolvedPageId =
          pageId ||
          (tested.handle.startsWith("Page ID: ")
            ? tested.handle.replace("Page ID: ", "").trim()
            : "");
        await updateOtherChannelsConfig({
          fbPageToken: token,
          fbPageId: resolvedPageId || undefined,
        });
        invalidateOtherChannelsCache();
        return NextResponse.json(
          {
            success: true,
            message: `Facebook Page terhubung ke ${tested.accountName}${resolvedPageId ? ` (ID ${resolvedPageId})` : ""}.`,
          },
          { headers: noStoreHeaders }
        );
      }
    }

    // Tracked post & oEmbed operations for Admin / Operator
    const auth = await authorizeApiRequest(req, {
      allowedRoles: ["admin", "operator"],
      requireSameOriginForCookieMutation: true,
    });
    if (!auth.ok) return auth.response;

    if (action === "publish_fb_post") {
      const runtimeCfg = await loadOtherChannelsConfig();
      const rawToken =
        runtimeCfg?.fbPageToken || process.env.FB_PAGE_ACCESS_TOKEN?.trim() || "";
      const rawPageId =
        runtimeCfg?.fbPageId || process.env.FB_PAGE_ID?.trim() || "";

      if (!rawToken) {
        return NextResponse.json(
          { success: false, error: "Token Facebook Page belum dikonfigurasi." },
          { status: 400 }
        );
      }

      const message = typeof body.message === "string" ? body.message.trim() : "";
      const safeImageUrl =
        typeof body.imageUrl === "string" && body.imageUrl.trim()
          ? sanitizeExternalHttpUrl(body.imageUrl.trim())
          : null;
      const safeLinkUrl =
        typeof body.linkUrl === "string" && body.linkUrl.trim()
          ? sanitizeExternalHttpUrl(body.linkUrl.trim())
          : null;

      if (!message && !safeImageUrl && !safeLinkUrl) {
        return NextResponse.json(
          { success: false, error: "Isi caption/pesan atau sertakan URL gambar/tautan terlebih dahulu." },
          { status: 400 }
        );
      }

      // Resolve Page-scoped access token & Page ID (supports both User Token and Page Token)
      let pageToken = rawToken;
      let resolvedPageId = rawPageId;
      try {
        const accRes = await fetch(
          "https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token&limit=25",
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${rawToken}` },
            signal: AbortSignal.timeout(8000),
          }
        );
        if (accRes.ok) {
          const accJson = (await accRes.json().catch(() => ({ data: [] }))) as {
            data?: Array<{ id?: string; name?: string; access_token?: string }>;
          };
          const list = accJson.data || [];
          const matched =
            (rawPageId ? list.find((p) => p.id === rawPageId) : undefined) ||
            list.find((p) => /tangsel|tangerang\s*selatan|pertanahan/i.test(p.name || "")) ||
            list[0];
          if (matched?.id) {
            resolvedPageId = matched.id;
            if (matched.access_token) pageToken = matched.access_token;
          }
        } else if (!resolvedPageId) {
          const meRes = await fetch("https://graph.facebook.com/v21.0/me?fields=id", {
            cache: "no-store",
            headers: { Authorization: `Bearer ${rawToken}` },
            signal: AbortSignal.timeout(8000),
          });
          if (meRes.ok) {
            const meJson = (await meRes.json().catch(() => ({}))) as { id?: string };
            if (meJson.id) resolvedPageId = meJson.id;
          }
        }
      } catch {
        // Fallback to configured rawToken + rawPageId
      }

      if (!resolvedPageId) {
        return NextResponse.json(
          { success: false, error: "Page ID Facebook tidak ditemukan. Pastikan Page ID sudah diisi." },
          { status: 400 }
        );
      }

      const endpoint = safeImageUrl
        ? `https://graph.facebook.com/v21.0/${encodeURIComponent(resolvedPageId)}/photos`
        : `https://graph.facebook.com/v21.0/${encodeURIComponent(resolvedPageId)}/feed`;

      const payload: Record<string, string> = safeImageUrl
        ? {
            url: safeImageUrl,
            ...(message ? { caption: message } : {}),
          }
        : {
            message,
            ...(safeLinkUrl ? { link: safeLinkUrl } : {}),
          };

      const pubRes = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${pageToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });

      const pubJson = (await pubRes.json().catch(() => ({}))) as {
        id?: string;
        post_id?: string;
        error?: { message?: string };
      };

      if (!pubRes.ok || (!pubJson.id && !pubJson.post_id)) {
        return NextResponse.json(
          {
            success: false,
            error:
              pubJson.error?.message ||
              `Gagal menerbitkan ke Facebook Page (HTTP ${pubRes.status}). Pastikan izin pages_manage_posts aktif.`,
          },
          { status: 400 }
        );
      }

      const createdPostId = pubJson.post_id || pubJson.id || "";
      let permalinkUrl = `https://www.facebook.com/${resolvedPageId}`;
      if (createdPostId) {
        try {
          const linkRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(createdPostId)}?fields=permalink_url`,
            {
              cache: "no-store",
              headers: { Authorization: `Bearer ${pageToken}` },
              signal: AbortSignal.timeout(6000),
            }
          );
          if (linkRes.ok) {
            const linkJson = (await linkRes.json().catch(() => ({}))) as {
              permalink_url?: string;
            };
            const safePermalink = sanitizeExternalHttpUrl(linkJson.permalink_url);
            if (safePermalink) {
              permalinkUrl = safePermalink;
            }
          }
        } catch {
          if (createdPostId.includes("_")) {
            permalinkUrl = `https://www.facebook.com/${createdPostId.replace("_", "/posts/")}`;
          }
        }
      }

      invalidateOtherChannelsCache();
      return NextResponse.json({
        success: true,
        postId: createdPostId,
        permalinkUrl,
        message: "Konten berhasil diterbitkan ke Facebook Page!",
      });
    }

    if (action === "preview_oembed") {
      const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
      const detected = detectSocialPlatformFromUrl(rawUrl);
      if (!detected) {
        return NextResponse.json(
          {
            success: false,
            error: "URL harus berasal dari domain tiktok.com, x.com / twitter.com, facebook.com, atau threads.net/.com.",
          },
          { status: 400 }
        );
      }

      const urlHandle = extractHandleFromUrl(detected.platform, detected.normalizedUrl);
      const oembed = await fetchPublicOembed(detected.platform, detected.normalizedUrl);
      return NextResponse.json({
        success: true,
        platform: detected.platform,
        url: detected.normalizedUrl,
        oembedLoaded: Boolean(oembed),
        preview: oembed || {
          title: "",
          caption: "",
          authorName: urlHandle || "",
          authorHandle: urlHandle || "",
          thumbnail: "",
        },
      });
    }

    if (action === "add_tracked") {
      const rawUrl = typeof body.url === "string" ? body.url.trim() : "";
      const detected = detectSocialPlatformFromUrl(rawUrl);
      if (!detected) {
        return NextResponse.json(
          {
            success: false,
            error: "Masukkan tautan valid dari TikTok, X/Twitter, Facebook, atau Threads.",
          },
          { status: 400 }
        );
      }

      const urlHandle = extractHandleFromUrl(detected.platform, detected.normalizedUrl);
      const oembed = await fetchPublicOembed(detected.platform, detected.normalizedUrl);
      const titleInput = typeof body.title === "string" ? body.title.trim().slice(0, 300) : "";
      const captionInput = typeof body.caption === "string" ? body.caption.trim().slice(0, 2000) : "";
      const authorInput = typeof body.authorName === "string" ? body.authorName.trim().slice(0, 120) : "";
      const handleInput = typeof body.authorHandle === "string" ? body.authorHandle.trim().slice(0, 80) : "";
      const noteInput = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";

      const sentimentRaw = typeof body.sentiment === "string" ? body.sentiment : "Netral";
      const sentiment: TrackedSentiment =
        sentimentRaw === "Positif" || sentimentRaw === "Negatif" ? sentimentRaw : "Netral";

      const title = titleInput || oembed?.title || `Pantauan ${detected.platform.toUpperCase()}`;
      const caption = captionInput || oembed?.caption || title;
      const hay = `${title} ${caption}`.toLowerCase();

      const entry: TrackedSocialPost = {
        id: `track_${randomUUID().slice(0, 10)}`,
        platform: detected.platform,
        url: detected.normalizedUrl,
        authorName: authorInput || oembed?.authorName || urlHandle || "Akun Sosial Media",
        authorHandle:
          handleInput || oembed?.authorHandle || urlHandle || `@${detected.platform}`,
        title,
        caption,
        thumbnail: oembed?.thumbnail || "",
        publishedAt: formatWibIso(new Date().toISOString()),
        views: Math.max(0, Math.min(100_000_000, Number(body.views || 0) || 0)),
        likes: Math.max(0, Math.min(100_000_000, Number(body.likes || 0) || 0)),
        comments: Math.max(0, Math.min(10_000_000, Number(body.comments || 0) || 0)),
        sentiment,
        isAlert: sentiment === "Negatif" && ALERT_KEYWORDS.some((kw) => hay.includes(kw)),
        note: noteInput,
        source: oembed ? "oembed" : "manual",
        createdAt: new Date().toISOString(),
      };

      const items = await addTrackedSocialPost(entry, getSeededTrackedPosts());
      await upsertSocialMentions([trackedPostToMentionInput(entry)]).catch(() => 0);
      invalidateOtherChannelsCache();
      return NextResponse.json({
        success: true,
        message: oembed
          ? `Konten ${detected.platform.toUpperCase()} ditarik via oEmbed & ditambahkan.`
          : `Pantauan ${detected.platform.toUpperCase()} disimpan.`,
        item: entry,
        trackedPosts: items,
      });
    }

    if (action === "delete_tracked") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!id || id.length > 80) {
        return NextResponse.json({ success: false, error: "ID pantauan tidak valid." }, { status: 400 });
      }
      const res = await deleteTrackedSocialPost(id, getSeededTrackedPosts());
      if (!res.deleted) {
        return NextResponse.json({ success: false, error: "Item pantauan tidak ditemukan." }, { status: 404 });
      }
      await Promise.allSettled(
        (["tiktok", "twitter", "facebook", "threads"] as const).map((plat) =>
          deleteSocialMentionByExternalId(plat, "post", id)
        )
      );
      invalidateOtherChannelsCache();
      return NextResponse.json({
        success: true,
        message: "Item pantauan dihapus.",
        trackedPosts: res.items,
      });
    }

    return NextResponse.json({ success: false, error: "Action tidak dikenal." }, { status: 400 });
  } catch {
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan pada endpoint /api/social-other." },
      { status: 500 }
    );
  }
}
