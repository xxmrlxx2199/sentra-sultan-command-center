import { createHash } from "crypto";
import { getKvJson, hasDatabaseConfig, queryDb, setKvJson, withDbTransaction } from "@/lib/db";
import {
  classifyArticleSentiment,
  hasWordMatch,
  LAND_KEYWORDS,
  TANGSEL_KEYWORDS,
} from "@/lib/news-classification";
import {
  extractMentionTargetHandle,
  upsertSocialMentions,
  type SocialMentionInput,
  type SocialMentionPlatform,
} from "@/lib/social-mentions-store";
import { decryptTokenAtRest, encryptTokenAtRest } from "@/lib/token-crypto";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatWibDateKey, formatWibDateTime, formatWibMonthKey } from "@/lib/wib-time";

export type SocialSearchProvider = "serper";

const SOCIAL_SEARCH_CONFIG_KV_KEY = "social_web_search_config";
const SOCIAL_SEARCH_STATE_KV_KEY = "social_web_search_state";
const SERPER_USAGE_KV_KEY = "serper_usage_tracker";
const SEARCH_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 jam (2x/hari hemat kuota; override dengan force=true)

export const SOCIAL_SEARCH_QUERIES = [
  '(site:threads.com OR site:threads.net) ("BPN Tangsel" OR "Kantah Tangsel" OR "BPN Tangerang Selatan" OR "sertifikat tanah tangsel" OR "sertipikat tangsel" OR "PTSL tangsel" OR "SULTANTARU") -"Kantah Tangerang Selatan (@kantahtangsel)"',
  '(site:facebook.com OR site:fb.watch OR site:x.com OR site:twitter.com) ("BPN Tangsel" OR "Kantah Tangsel" OR "BPN Tangerang Selatan" OR ("sertifikat" "tangsel") OR ("PTSL" "tangsel") OR ("balik nama" "tangsel")) -site:facebook.com/kantah.bpntangsel -"Kantah Tangerang Selatan (@kantahtangsel)"',
  '(site:instagram.com OR site:tiktok.com OR site:youtube.com) ("BPN Tangsel" OR "Kantah Tangsel" OR "BPN Tangerang Selatan" OR "sertifikat tanah tangsel" OR "roya tangsel" OR "calo BPN tangsel") -"Kantah Tangerang Selatan (@kantahtangsel)"',
  '(site:threads.com OR site:threads.net OR site:facebook.com OR site:x.com OR site:tiktok.com) ("sertifikat tanah" OR "sertipikat" OR "balik nama" OR "roya" OR "PTSL" OR "sengketa tanah" OR "mafia tanah" OR "calo tanah") ("Tangsel" OR "Tangerang Selatan" OR "BSD" OR "Serpong" OR "Ciputat" OR "Pamulang" OR "Bintaro" OR "Ciater") -site:facebook.com/kantah.bpntangsel -kantahtangsel',
] as const;

const ALERT_KEYWORDS = [
  "lama",
  "lambat",
  "mandek",
  "susah",
  "kecewa",
  "calo",
  "pungli",
  "sengketa",
  "tolong",
  "antrean",
  "antri",
  "belum selesai",
  "parah",
  "ribet",
  "persulit",
  "dipersulit",
  "mafia",
  "korupsi",
  "gugat",
];

const NON_POST_UTILITY_SEGMENTS = new Set([
  "login",
  "signup",
  "register",
  "explore",
  "about",
  "privacy",
  "terms",
  "settings",
  "search",
  "hashtag",
  "intent",
  "i",
  "share",
  "watch",
  "topics",
  "popular",
  "directory",
  "tags",
  "tag",
  "discover",
  "music",
  "channel",
  "categories",
]);

const OFFICIAL_SOCIAL_HANDLES = new Set([
  "@kantahtangsel",
  "@bpntangsel",
  "@atrbpntangsel",
  "@kantah.bpntangsel",
  "@kantorpertanahankotatangerangselatan",
]);

interface StoredSocialSearchConfig {
  provider?: string;
  apiKey?: string;
  searchEngineId?: string;
  enabled?: boolean;
  updatedAt?: string;
}

export interface SocialSearchRunState {
  lastRunAt?: string;
  lastSavedCount?: number;
  lastThreadsCount?: number;
  lastError?: string;
  provider?: SocialSearchProvider;
}

export interface EffectiveSocialSearchConfig {
  provider: SocialSearchProvider;
  apiKey: string;
  enabled: boolean;
  source: "runtime" | "env" | "none";
}

export interface SerperUsageSummary {
  baselineRemaining?: number;
  baselineSetAt?: string;
  estimatedRemaining?: number;
  usedSinceBaseline: number;
  dayUsed: number;
  monthUsed: number;
  totalUsed: number;
}

interface StoredSerperUsage {
  baselineRemaining?: number;
  baselineSetAt?: string;
  usedSinceBaseline?: number;
  dayKey?: string;
  dayUsed?: number;
  monthKey?: string;
  monthUsed?: number;
  totalUsed?: number;
}

export interface SocialSearchStatusPayload {
  configured: boolean;
  enabled: boolean;
  provider: SocialSearchProvider;
  source: "runtime" | "env" | "none";
  state: SocialSearchRunState;
  usage: SerperUsageSummary;
}

export interface RawSocialSearchHit {
  url: string;
  title: string;
  snippet: string;
  publishedAtRaw?: string;
  matchedQuery: string;
}

export interface SocialWebSearchRunResult {
  ran: boolean;
  ok: boolean;
  skippedReason?: string;
  provider?: SocialSearchProvider;
  fetchedCount: number;
  savedCount: number;
  threadsCount: number;
  error?: string;
}

let isSocialSearchRunning = false;

export function sanitizeSearchProvider(raw: unknown): SocialSearchProvider {
  void raw;
  return "serper";
}

export async function getEffectiveSocialSearchConfig(): Promise<EffectiveSocialSearchConfig> {
  const runtime = hasDatabaseConfig()
    ? await getKvJson<StoredSocialSearchConfig>(SOCIAL_SEARCH_CONFIG_KV_KEY).catch(() => null)
    : null;

  const runtimeKey = decryptTokenAtRest(runtime?.apiKey) || "";

  if (runtimeKey) {
    return {
      provider: "serper",
      apiKey: runtimeKey,
      enabled: runtime?.enabled !== false,
      source: "runtime",
    };
  }

  const serperEnv = process.env.SERPER_API_KEY?.trim() || "";
  if (serperEnv) {
    return { provider: "serper", apiKey: serperEnv, enabled: true, source: "env" };
  }

  return {
    provider: "serper",
    apiKey: "",
    enabled: false,
    source: "none",
  };
}

export async function saveSocialSearchConfig(input: {
  provider?: SocialSearchProvider;
  apiKey?: string;
  enabled?: boolean;
}): Promise<void> {
  const prev = hasDatabaseConfig()
    ? (await getKvJson<StoredSocialSearchConfig>(SOCIAL_SEARCH_CONFIG_KV_KEY).catch(() => null)) || {}
    : {};
  const nextProvider = sanitizeSearchProvider(input.provider ?? prev.provider);
  const nextKey = input.apiKey?.trim()
    ? encryptTokenAtRest(input.apiKey.trim())
    : prev.apiKey;

  await setKvJson(SOCIAL_SEARCH_CONFIG_KV_KEY, {
    provider: nextProvider,
    ...(nextKey ? { apiKey: nextKey } : {}),
    enabled: input.enabled ?? prev.enabled ?? true,
    updatedAt: new Date().toISOString(),
  });
}

export async function clearSocialSearchConfig(): Promise<void> {
  if (!hasDatabaseConfig()) return;
  await queryDb("DELETE FROM app_kv WHERE key = ANY($1::text[])", [
    [SOCIAL_SEARCH_CONFIG_KV_KEY, SOCIAL_SEARCH_STATE_KV_KEY],
  ]);
}

function toSerperUsageSummary(raw: StoredSerperUsage | null): SerperUsageSummary {
  const todayKey = formatWibDateKey();
  const monthKey = formatWibMonthKey();
  const usedSinceBaseline = Math.max(0, Number(raw?.usedSinceBaseline || 0));
  const baselineRemaining =
    typeof raw?.baselineRemaining === "number" && Number.isFinite(raw.baselineRemaining)
      ? Math.max(0, Math.round(raw.baselineRemaining))
      : undefined;
  return {
    ...(baselineRemaining !== undefined ? { baselineRemaining } : {}),
    ...(raw?.baselineSetAt ? { baselineSetAt: raw.baselineSetAt } : {}),
    ...(baselineRemaining !== undefined
      ? { estimatedRemaining: Math.max(0, baselineRemaining - usedSinceBaseline) }
      : {}),
    usedSinceBaseline,
    dayUsed: raw?.dayKey === todayKey ? Math.max(0, Number(raw?.dayUsed || 0)) : 0,
    monthUsed: raw?.monthKey === monthKey ? Math.max(0, Number(raw?.monthUsed || 0)) : 0,
    totalUsed: Math.max(0, Number(raw?.totalUsed || 0)),
  };
}

export async function recordSerperCreditsUsed(credits = 1): Promise<void> {
  const qty = Math.max(0, Math.round(credits));
  if (!hasDatabaseConfig() || qty === 0) return;
  const todayKey = formatWibDateKey();
  const monthKey = formatWibMonthKey();
  await withDbTransaction(async (client) => {
    const res = await client.query<{ value: StoredSerperUsage }>(
      "SELECT value FROM app_kv WHERE key = $1 FOR UPDATE",
      [SERPER_USAGE_KV_KEY]
    );
    const prev = res.rows[0]?.value || {};
    const next: StoredSerperUsage = {
      ...prev,
      usedSinceBaseline: Math.max(0, Number(prev.usedSinceBaseline || 0)) + qty,
      dayKey: todayKey,
      dayUsed: (prev.dayKey === todayKey ? Math.max(0, Number(prev.dayUsed || 0)) : 0) + qty,
      monthKey,
      monthUsed: (prev.monthKey === monthKey ? Math.max(0, Number(prev.monthUsed || 0)) : 0) + qty,
      totalUsed: Math.max(0, Number(prev.totalUsed || 0)) + qty,
    };
    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [SERPER_USAGE_KV_KEY, JSON.stringify(next)]
    );
  }).catch(() => {});
}

export async function setSerperBaselineCredits(remaining: number): Promise<SerperUsageSummary> {
  const clamped = Math.max(0, Math.min(10_000_000, Math.round(remaining)));
  if (!hasDatabaseConfig()) return toSerperUsageSummary({ baselineRemaining: clamped });
  const nowIso = new Date().toISOString();
  let saved: StoredSerperUsage = {};
  await withDbTransaction(async (client) => {
    const res = await client.query<{ value: StoredSerperUsage }>(
      "SELECT value FROM app_kv WHERE key = $1 FOR UPDATE",
      [SERPER_USAGE_KV_KEY]
    );
    const prev = res.rows[0]?.value || {};
    saved = {
      ...prev,
      baselineRemaining: clamped,
      baselineSetAt: nowIso,
      usedSinceBaseline: 0,
    };
    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [SERPER_USAGE_KV_KEY, JSON.stringify(saved)]
    );
  });
  return toSerperUsageSummary(saved);
}

export async function getSocialSearchStatus(): Promise<SocialSearchStatusPayload> {
  const [cfg, state, rawUsage] = await Promise.all([
    getEffectiveSocialSearchConfig(),
    hasDatabaseConfig()
      ? getKvJson<SocialSearchRunState>(SOCIAL_SEARCH_STATE_KV_KEY).catch(() => null)
      : Promise.resolve(null),
    hasDatabaseConfig()
      ? getKvJson<StoredSerperUsage>(SERPER_USAGE_KV_KEY).catch(() => null)
      : Promise.resolve(null),
  ]);

  return {
    configured: Boolean(cfg.apiKey),
    enabled: cfg.enabled,
    provider: cfg.provider,
    source: cfg.source,
    state: state || {},
    usage: toSerperUsageSummary(rawUsage),
  };
}

export function detectSocialSearchHostPlatform(rawUrl: string): SocialMentionPlatform | null {
  const safeUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!safeUrl) return null;
  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname;
    const matches = (domain: string) => host === domain || host.endsWith(`.${domain}`);
    const firstSegment = (pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
    if (!firstSegment) return null;

    // Handle /watch?v=... before the generic utility-segment filter so YouTube/Facebook videos pass.
    if (matches("facebook.com") || matches("fb.watch")) {
      if (matches("fb.watch")) return pathname.length > 1 ? "facebook" : null;
      if (/^\/watch\/?$/i.test(pathname)) return parsed.searchParams.get("v") ? "facebook" : null;
      if (NON_POST_UTILITY_SEGMENTS.has(firstSegment)) return null;
      return /(?:\/posts\/|\/permalink\/|\/videos\/|\/reel\/|\/photo\.php|\/story\.php|\/permalink\.php)/i.test(
        pathname
      )
        ? "facebook"
        : null;
    }
    if (matches("youtube.com") || matches("youtu.be")) {
      if (matches("youtu.be")) return pathname.length > 1 ? "youtube" : null;
      if (/^\/watch\/?$/i.test(pathname)) return parsed.searchParams.get("v") ? "youtube" : null;
      return /^\/shorts\/[^/]+/i.test(pathname) ? "youtube" : null;
    }
    if (NON_POST_UTILITY_SEGMENTS.has(firstSegment)) return null;

    // Require a concrete post/status/video/reel path so directory and root profile URLs do not crowd citizen mentions.
    if (matches("threads.com") || matches("threads.net")) {
      return /\/(?:post|video)\/[^/]+/i.test(pathname) ? "threads" : null;
    }
    if (matches("x.com") || matches("twitter.com")) {
      return /\/status\/\d+/i.test(pathname) ? "twitter" : null;
    }
    if (matches("tiktok.com")) {
      return /\/(?:video|photo)\/\d+/i.test(pathname) ? "tiktok" : null;
    }
    if (matches("instagram.com")) {
      return /^\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/[^/]+/i.test(pathname) ? "instagram" : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function extractSocialAuthorHandle(
  platform: SocialMentionPlatform,
  rawUrl: string,
  title = ""
): string {
  try {
    const parsed = new URL(rawUrl);
    const pathAt = parsed.pathname.match(/\/@([a-zA-Z0-9._-]{1,50})/);
    if (pathAt?.[1]) return `@${pathAt[1]}`;

    const segments = parsed.pathname.split("/").filter(Boolean);
    const first = segments[0] || "";
    if (
      first &&
      (platform === "twitter" ||
        platform === "instagram" ||
        platform === "threads" ||
        platform === "facebook") &&
      !NON_POST_UTILITY_SEGMENTS.has(first.toLowerCase()) &&
      !/^(p|reel|reels|stories|tv|posts|permalink|permalink\.php|videos|photo\.php|story\.php|groups|watch)$/i.test(first)
    ) {
      return first.startsWith("@") ? first : `@${first}`;
    }
  } catch {
    // fallback below
  }
  const titleMatch = title.match(/@([a-zA-Z0-9._-]{2,40})/);
  if (titleMatch?.[1]) return `@${titleMatch[1]}`;
  return `@warga_${platform}`;
}

export function isRelevantPublicSocialHit(text: string): boolean {
  const lower = text.toLowerCase();
  if (/kantahtangsel|bpntangsel|sultantaru/.test(lower)) return true;
  return hasWordMatch(lower, LAND_KEYWORDS) && hasWordMatch(lower, TANGSEL_KEYWORDS);
}

export function parseSearchResultDateWib(rawDate?: string): string {
  const trimmed = (rawDate || "").trim();
  if (!trimmed) return formatWibDateTime(new Date());

  const relMatch = trimmed.match(
    /(\d+)\s+(second|minute|hour|day|week|month|detik|menit|jam|hari|minggu|bulan)/i
  );
  if (relMatch) {
    const qty = Number(relMatch[1]);
    const unit = relMatch[2].toLowerCase();
    const unitMsMap: Record<string, number> = {
      second: 1_000,
      detik: 1_000,
      minute: 60_000,
      menit: 60_000,
      hour: 3_600_000,
      jam: 3_600_000,
      day: 86_400_000,
      hari: 86_400_000,
      week: 604_800_000,
      minggu: 604_800_000,
      month: 2_592_000_000,
      bulan: 2_592_000_000,
    };
    const offset = (unitMsMap[unit] || 0) * (Number.isFinite(qty) ? qty : 0);
    if (offset > 0) return formatWibDateTime(new Date(Date.now() - offset));
  }

  const parsedMs = Date.parse(trimmed);
  if (Number.isFinite(parsedMs)) {
    return formatWibDateTime(new Date(parsedMs));
  }
  return formatWibDateTime(new Date());
}

export function parseSearchProviderItems(
  provider: SocialSearchProvider,
  rawJson: unknown,
  matchedQuery: string
): RawSocialSearchHit[] {
  void provider;
  if (!rawJson || typeof rawJson !== "object") return [];
  const obj = rawJson as Record<string, unknown>;
  const rows = Array.isArray(obj.organic) ? obj.organic : [];
  return rows
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
    .map((r) => ({
      url: String(r.link || ""),
      title: String(r.title || ""),
      snippet: String(r.snippet || ""),
      publishedAtRaw: typeof r.date === "string" ? r.date : undefined,
      matchedQuery,
    }));
}

async function resolveGoogleRedirectUrl(rawUrl: string): Promise<string> {
  try {
    const parsed = new URL(rawUrl);
    const isGoogleWrapper =
      (parsed.hostname === "www.google.com" || parsed.hostname === "google.com") &&
      (parsed.pathname === "/goto" || parsed.pathname === "/url");
    if (!isGoogleWrapper) return rawUrl;
    const res = await fetch(rawUrl, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(4_000),
    });
    const loc = res.headers.get("location");
    return sanitizeExternalHttpUrl(loc) || rawUrl;
  } catch {
    return rawUrl;
  }
}

async function querySearchProvider(
  cfg: EffectiveSocialSearchConfig,
  query: string
): Promise<RawSocialSearchHit[]> {
  const res = await fetch("https://google.serper.dev/search", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      "X-API-KEY": cfg.apiKey,
    },
    // Omit hl/gl so Google returns direct social post permalinks instead of google.com/goto?url=CAES wrappers.
    body: JSON.stringify({ q: query, num: 10, tbs: "qdr:m" }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (json as { message?: string } | null)?.message || `Serper HTTP ${res.status}`;
    throw new Error(msg);
  }
  return parseSearchProviderItems("serper", json, query);
}

export async function syncPublicSocialWebSearch(options: {
  force?: boolean;
} = {}): Promise<SocialWebSearchRunResult> {
  if (isSocialSearchRunning) {
    return { ran: false, ok: true, skippedReason: "already_running", fetchedCount: 0, savedCount: 0, threadsCount: 0 };
  }

  const cfg = await getEffectiveSocialSearchConfig();
  const isReady = Boolean(cfg.apiKey) && cfg.enabled;

  if (!isReady) {
    return { ran: false, ok: false, skippedReason: "unconfigured", provider: cfg.provider, fetchedCount: 0, savedCount: 0, threadsCount: 0 };
  }

  if (!options.force && hasDatabaseConfig()) {
    const prev = await getKvJson<SocialSearchRunState>(SOCIAL_SEARCH_STATE_KV_KEY).catch(() => null);
    const lastMs = prev?.lastRunAt ? Date.parse(prev.lastRunAt) : 0;
    if (lastMs && Date.now() - lastMs < SEARCH_COOLDOWN_MS) {
      return { ran: false, ok: true, skippedReason: "cooldown", provider: cfg.provider, fetchedCount: 0, savedCount: 0, threadsCount: 0 };
    }
  }

  isSocialSearchRunning = true;
  try {
    const settled = await Promise.allSettled(
      SOCIAL_SEARCH_QUERIES.map((q) => querySearchProvider(cfg, q))
    );

    const errors: string[] = [];
    const seenUrls = new Set<string>();
    const mentionInputs: SocialMentionInput[] = [];
    let fetchedCount = 0;
    let threadsCount = 0;
    let succeededQueries = 0;

    for (const res of settled) {
      if (res.status !== "fulfilled") {
        errors.push(res.reason instanceof Error ? res.reason.message : "Search API error");
        continue;
      }
      succeededQueries += 1;
      for (const hit of res.value) {
        fetchedCount += 1;
        const unwrappedUrl = await resolveGoogleRedirectUrl(hit.url);
        const cleanUrl = sanitizeExternalHttpUrl(unwrappedUrl);
        if (!cleanUrl || seenUrls.has(cleanUrl)) continue;

        const platform = detectSocialSearchHostPlatform(cleanUrl);
        if (!platform) continue;

        const combinedText = [hit.title.trim(), hit.snippet.trim()]
          .filter(Boolean)
          .join(" — ")
          .replace(/\s+/g, " ")
          .trim();
        if (!combinedText || !isRelevantPublicSocialHit(combinedText)) continue;

        seenUrls.add(cleanUrl);
        const authorHandle = extractSocialAuthorHandle(platform, cleanUrl, hit.title);
        if (
          OFFICIAL_SOCIAL_HANDLES.has(authorHandle.toLowerCase()) ||
          /\b(photo by kantah tangerang selatan|instagram\s*:\s*kantahtangsel)\b/i.test(combinedText)
        ) {
          continue;
        }
        if (platform === "threads") threadsCount += 1;

        const cls = classifyArticleSentiment(hit.title, hit.snippet);
        const lower = combinedText.toLowerCase();
        const isAlert =
          cls.sentiment === "negatif" &&
          (cls.severity === "tinggi" || ALERT_KEYWORDS.some((kw) => lower.includes(kw)));
        const externalId = `websearch:${createHash("sha1").update(cleanUrl).digest("hex").slice(0, 16)}`;

        mentionInputs.push({
          platform,
          itemKind: "mention",
          externalId,
          authorName: authorHandle,
          authorHandle,
          replyToHandle: extractMentionTargetHandle(combinedText) || "@kantahtangsel",
          text: combinedText.slice(0, 2000),
          url: cleanUrl,
          publishedAt: parseSearchResultDateWib(hit.publishedAtRaw),
          sourceType: "public",
          sentiment: cls.sentiment,
          severity: cls.severity,
          isAlert,
        });
      }
    }

    if (mentionInputs.length === 0 && errors.length === settled.length) {
      const errorMsg = errors[0] || "Gagal mengakses Search API.";
      if (hasDatabaseConfig()) {
        await setKvJson(SOCIAL_SEARCH_STATE_KV_KEY, {
          lastRunAt: new Date().toISOString(),
          lastSavedCount: 0,
          lastThreadsCount: 0,
          lastError: errorMsg,
          provider: cfg.provider,
        }).catch(() => {});
      }
      return {
        ran: true,
        ok: false,
        provider: cfg.provider,
        fetchedCount,
        savedCount: 0,
        threadsCount: 0,
        error: errorMsg,
      };
    }

    if (succeededQueries > 0) {
      await recordSerperCreditsUsed(succeededQueries);
    }

    const savedCount = mentionInputs.length > 0 ? await upsertSocialMentions(mentionInputs) : 0;
    if (hasDatabaseConfig()) {
      await setKvJson(SOCIAL_SEARCH_STATE_KV_KEY, {
        lastRunAt: new Date().toISOString(),
        lastSavedCount: savedCount,
        lastThreadsCount: threadsCount,
        lastError: errors[0] || "",
        provider: cfg.provider,
      }).catch(() => {});
    }

    return {
      ran: true,
      ok: true,
      provider: cfg.provider,
      fetchedCount,
      savedCount,
      threadsCount,
      ...(errors[0] ? { error: errors[0] } : {}),
    };
  } finally {
    isSocialSearchRunning = false;
  }
}
