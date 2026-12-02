import { createHash } from "crypto";
import { getKvJson, hasDatabaseConfig, queryDb, setKvJson } from "@/lib/db";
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
import { formatWibDateTime } from "@/lib/wib-time";

export type SocialSearchProvider = "serper" | "brave" | "google_cse";

const SOCIAL_SEARCH_CONFIG_KV_KEY = "social_web_search_config";
const SOCIAL_SEARCH_STATE_KV_KEY = "social_web_search_state";
const SEARCH_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 jam (override dengan force=true)

export const SOCIAL_SEARCH_QUERIES = [
  '(site:threads.com OR site:threads.net) ("BPN Tangsel" OR "Kantah Tangsel" OR "BPN Tangerang Selatan" OR "Kantah Tangerang Selatan" OR "kantahtangsel" OR "SULTANTARU")',
  '(site:x.com OR site:twitter.com OR site:tiktok.com OR site:instagram.com) ("BPN Tangsel" OR "Kantah Tangsel" OR "BPN Tangerang Selatan" OR "Kantah Tangerang Selatan")',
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
  searchEngineId: string;
  enabled: boolean;
  source: "runtime" | "env" | "none";
}

export interface SocialSearchStatusPayload {
  configured: boolean;
  enabled: boolean;
  provider: SocialSearchProvider;
  source: "runtime" | "env" | "none";
  hasSearchEngineId: boolean;
  searchEngineIdMasked: string;
  state: SocialSearchRunState;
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
  const clean = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (clean === "brave" || clean === "google_cse" || clean === "serper") {
    return clean;
  }
  return "serper";
}

export function sanitizeGoogleCseId(raw: unknown): string {
  const clean = typeof raw === "string" ? raw.trim() : "";
  return /^[a-zA-Z0-9:_-]{4,80}$/.test(clean) ? clean : "";
}

export async function getEffectiveSocialSearchConfig(): Promise<EffectiveSocialSearchConfig> {
  const runtime = hasDatabaseConfig()
    ? await getKvJson<StoredSocialSearchConfig>(SOCIAL_SEARCH_CONFIG_KV_KEY).catch(() => null)
    : null;

  const runtimeProvider = runtime?.provider ? sanitizeSearchProvider(runtime.provider) : undefined;
  const runtimeKey = decryptTokenAtRest(runtime?.apiKey) || "";
  const runtimeCx = sanitizeGoogleCseId(runtime?.searchEngineId);

  if (runtimeKey) {
    const provider = runtimeProvider || "serper";
    return {
      provider,
      apiKey: runtimeKey,
      searchEngineId: runtimeCx || sanitizeGoogleCseId(process.env.GOOGLE_CSE_CX),
      enabled: runtime?.enabled !== false,
      source: "runtime",
    };
  }

  const serperEnv = process.env.SERPER_API_KEY?.trim() || "";
  const braveEnv = process.env.BRAVE_SEARCH_API_KEY?.trim() || "";
  const cseEnv = process.env.GOOGLE_CSE_API_KEY?.trim() || "";
  const cseCxEnv = sanitizeGoogleCseId(process.env.GOOGLE_CSE_CX);

  if (serperEnv) {
    return { provider: "serper", apiKey: serperEnv, searchEngineId: "", enabled: true, source: "env" };
  }
  if (braveEnv) {
    return { provider: "brave", apiKey: braveEnv, searchEngineId: "", enabled: true, source: "env" };
  }
  if (cseEnv && cseCxEnv) {
    return { provider: "google_cse", apiKey: cseEnv, searchEngineId: cseCxEnv, enabled: true, source: "env" };
  }

  return {
    provider: runtimeProvider || "serper",
    apiKey: "",
    searchEngineId: runtimeCx,
    enabled: false,
    source: "none",
  };
}

export async function saveSocialSearchConfig(input: {
  provider?: SocialSearchProvider;
  apiKey?: string;
  searchEngineId?: string;
  enabled?: boolean;
}): Promise<void> {
  const prev = hasDatabaseConfig()
    ? (await getKvJson<StoredSocialSearchConfig>(SOCIAL_SEARCH_CONFIG_KV_KEY).catch(() => null)) || {}
    : {};
  const nextProvider = input.provider ? sanitizeSearchProvider(input.provider) : sanitizeSearchProvider(prev.provider);
  const nextKey = input.apiKey?.trim()
    ? encryptTokenAtRest(input.apiKey.trim())
    : prev.apiKey;
  const nextCx =
    input.searchEngineId !== undefined
      ? sanitizeGoogleCseId(input.searchEngineId) || undefined
      : prev.searchEngineId;

  await setKvJson(SOCIAL_SEARCH_CONFIG_KV_KEY, {
    provider: nextProvider,
    ...(nextKey ? { apiKey: nextKey } : {}),
    ...(nextCx ? { searchEngineId: nextCx } : {}),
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

function maskCx(cx: string): string {
  if (!cx) return "";
  if (cx.length <= 6) return "***";
  return `${cx.slice(0, 4)}…${cx.slice(-4)}`;
}

export async function getSocialSearchStatus(): Promise<SocialSearchStatusPayload> {
  const [cfg, state] = await Promise.all([
    getEffectiveSocialSearchConfig(),
    hasDatabaseConfig()
      ? getKvJson<SocialSearchRunState>(SOCIAL_SEARCH_STATE_KV_KEY).catch(() => null)
      : Promise.resolve(null),
  ]);

  const configured =
    Boolean(cfg.apiKey) && (cfg.provider !== "google_cse" || Boolean(cfg.searchEngineId));

  return {
    configured,
    enabled: cfg.enabled,
    provider: cfg.provider,
    source: cfg.source,
    hasSearchEngineId: Boolean(cfg.searchEngineId),
    searchEngineIdMasked: maskCx(cfg.searchEngineId),
    state: state || {},
  };
}

export function detectSocialSearchHostPlatform(rawUrl: string): SocialMentionPlatform | null {
  const safeUrl = sanitizeExternalHttpUrl(rawUrl);
  if (!safeUrl) return null;
  try {
    const parsed = new URL(safeUrl);
    const host = parsed.hostname.toLowerCase();
    const matches = (domain: string) => host === domain || host.endsWith(`.${domain}`);
    const firstSegment = (parsed.pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
    if (NON_POST_UTILITY_SEGMENTS.has(firstSegment)) return null;

    if (matches("threads.com") || matches("threads.net")) return "threads";
    if (matches("x.com") || matches("twitter.com")) return "twitter";
    if (matches("tiktok.com")) return "tiktok";
    if (matches("instagram.com")) return "instagram";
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
      (platform === "twitter" || platform === "instagram" || platform === "threads") &&
      !NON_POST_UTILITY_SEGMENTS.has(first.toLowerCase()) &&
      !/^(p|reel|reels|stories|tv)$/i.test(first)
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
  if (!rawJson || typeof rawJson !== "object") return [];
  const obj = rawJson as Record<string, unknown>;

  if (provider === "serper") {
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

  if (provider === "brave") {
    const web = obj.web && typeof obj.web === "object" ? (obj.web as Record<string, unknown>) : null;
    const rows = Array.isArray(web?.results) ? web.results : [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
      .map((r) => ({
        url: String(r.url || ""),
        title: String(r.title || ""),
        snippet: String(r.description || ""),
        publishedAtRaw: typeof r.page_age === "string" ? r.page_age : undefined,
        matchedQuery,
      }));
  }

  const rows = Array.isArray(obj.items) ? obj.items : [];
  return rows
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
    .map((r) => ({
      url: String(r.link || ""),
      title: String(r.title || ""),
      snippet: String(r.snippet || ""),
      matchedQuery,
    }));
}

async function querySearchProvider(
  cfg: EffectiveSocialSearchConfig,
  query: string
): Promise<RawSocialSearchHit[]> {
  if (cfg.provider === "serper") {
    const res = await fetch("https://google.serper.dev/search", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": cfg.apiKey,
      },
      body: JSON.stringify({ q: query, gl: "id", hl: "id", num: 10 }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      const msg = (json as { message?: string } | null)?.message || `Serper HTTP ${res.status}`;
      throw new Error(msg);
    }
    return parseSearchProviderItems("serper", json, query);
  }

  if (cfg.provider === "brave") {
    const url = new URL("https://api.search.brave.com/res/v1/web/search");
    url.searchParams.set("q", query);
    url.searchParams.set("count", "10");
    url.searchParams.set("search_lang", "id");
    const res = await fetch(url.toString(), {
      cache: "no-store",
      headers: {
        Accept: "application/json",
        "X-Subscription-Token": cfg.apiKey,
      },
      signal: AbortSignal.timeout(10_000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      throw new Error(`Brave Search HTTP ${res.status}`);
    }
    return parseSearchProviderItems("brave", json, query);
  }

  const url = new URL("https://www.googleapis.com/customsearch/v1");
  url.searchParams.set("key", cfg.apiKey);
  url.searchParams.set("cx", cfg.searchEngineId);
  url.searchParams.set("q", query);
  url.searchParams.set("num", "10");
  url.searchParams.set("gl", "id");
  url.searchParams.set("hl", "id");
  const res = await fetch(url.toString(), {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (json as { error?: { message?: string } } | null)?.error?.message ||
      `Google CSE HTTP ${res.status}`;
    throw new Error(msg);
  }
  return parseSearchProviderItems("google_cse", json, query);
}

export async function syncPublicSocialWebSearch(options: {
  force?: boolean;
} = {}): Promise<SocialWebSearchRunResult> {
  if (isSocialSearchRunning) {
    return { ran: false, ok: true, skippedReason: "already_running", fetchedCount: 0, savedCount: 0, threadsCount: 0 };
  }

  const cfg = await getEffectiveSocialSearchConfig();
  const isReady =
    Boolean(cfg.apiKey) &&
    cfg.enabled &&
    (cfg.provider !== "google_cse" || Boolean(cfg.searchEngineId));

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

    for (const res of settled) {
      if (res.status !== "fulfilled") {
        errors.push(res.reason instanceof Error ? res.reason.message : "Search API error");
        continue;
      }
      for (const hit of res.value) {
        fetchedCount += 1;
        const cleanUrl = sanitizeExternalHttpUrl(hit.url);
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
        if (platform === "threads") threadsCount += 1;

        const cls = classifyArticleSentiment(hit.title, hit.snippet);
        const lower = combinedText.toLowerCase();
        const isAlert =
          cls.sentiment === "negatif" &&
          (cls.severity === "tinggi" || ALERT_KEYWORDS.some((kw) => lower.includes(kw)));
        const authorHandle = extractSocialAuthorHandle(platform, cleanUrl, hit.title);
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
