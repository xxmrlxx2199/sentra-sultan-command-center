import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { getKvJson, hasDatabaseConfig, setKvJson } from "@/lib/db";
import { getAiQueueStatus, processAiSentimentQueue } from "@/lib/gemini-sentiment";
import { syncGoogleReviewsFromSerper } from "@/lib/google-reviews-serper";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { getSocialMentionsStats } from "@/lib/social-mentions-store";
import { syncPublicSocialWebSearch } from "@/lib/social-web-search";

const SCHEDULER_STATE_KEY = "scheduler_state";
const CRAWL_COOLDOWN_MS = 2 * 60 * 60 * 1000; // 2 jam
const SOCIAL_COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4 jam

interface SchedulerTaskResult {
  ran: boolean;
  skippedReason?: string;
  ok?: boolean;
  status?: number;
  durationMs?: number;
  summary?: string;
}

interface SchedulerState {
  lastRunAt?: string;
  lastCrawlAt?: string;
  lastSocialSyncAt?: string;
  lastSummary?: Record<string, SchedulerTaskResult>;
}

let isSyncRunning = false;

function isCooldownElapsed(lastIso: string | undefined, cooldownMs: number, nowMs: number): boolean {
  if (!lastIso) return true;
  const parsed = Date.parse(lastIso);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed >= cooldownMs;
}

function buildInternalHeaders(req: NextRequest, baseUrl: string): Record<string, string> {
  const envToken = process.env.SCHEDULER_API_TOKEN?.trim();
  const reqAuth = req.headers.get("authorization");
  if (reqAuth?.toLowerCase().startsWith("bearer ")) {
    return { Authorization: reqAuth };
  }
  if (envToken) {
    return { Authorization: `Bearer ${envToken}` };
  }
  const headers: Record<string, string> = { Origin: baseUrl };
  const cookie = req.headers.get("cookie");
  if (cookie) headers.Cookie = cookie;
  return headers;
}

async function runInternalCollector(
  url: string,
  method: "GET" | "POST",
  headers: Record<string, string>,
  timeoutMs: number,
  body?: unknown
): Promise<SchedulerTaskResult> {
  const startedAt = Date.now();
  try {
    const res = await fetch(url, {
      method,
      cache: "no-store",
      headers:
        method === "POST"
          ? { ...headers, "Content-Type": "application/json" }
          : headers,
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    const errorMsg = typeof json?.error === "string" ? json.error : undefined;
    return {
      ran: true,
      ok: res.ok && json?.success !== false,
      status: res.status,
      durationMs: Date.now() - startedAt,
      summary: errorMsg || (res.ok ? "ok" : `HTTP ${res.status}`),
    };
  } catch (err) {
    return {
      ran: true,
      ok: false,
      status: 0,
      durationMs: Date.now() - startedAt,
      summary: err instanceof Error ? err.message : "Request gagal",
    };
  }
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("scheduler-sync-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const [state, stats] = await Promise.all([
    hasDatabaseConfig()
      ? getKvJson<SchedulerState>(SCHEDULER_STATE_KEY).catch(() => null)
      : Promise.resolve(null),
    getSocialMentionsStats().catch(() => ({ total: 0, byPlatform: {}, byKind: {} })),
  ]);

  return NextResponse.json(
    {
      success: true,
      configured: Boolean(process.env.SCHEDULER_API_TOKEN?.trim()),
      running: isSyncRunning,
      state: state || {},
      stats,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("scheduler-sync-post", getClientIp(req), 12, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  if (isSyncRunning) {
    return NextResponse.json(
      { success: true, ran: false, skipped: true, reason: "already_running" },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const body = (await req.json().catch(() => null)) as { force?: unknown } | null;
  const force = req.nextUrl.searchParams.get("force") === "1" || body?.force === true;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  const prevState = hasDatabaseConfig()
    ? (await getKvJson<SchedulerState>(SCHEDULER_STATE_KEY).catch(() => null)) || {}
    : {};

  const crawlDue = force || isCooldownElapsed(prevState.lastCrawlAt, CRAWL_COOLDOWN_MS, nowMs);
  const socialDue = force || isCooldownElapsed(prevState.lastSocialSyncAt, SOCIAL_COOLDOWN_MS, nowMs);
  const aiStatusBefore = await getAiQueueStatus().catch(() => null);
  const aiRateLimitUntilMs = aiStatusBefore?.state?.rateLimitedUntil
    ? Date.parse(aiStatusBefore.state.rateLimitedUntil)
    : 0;
  const aiInBackoff =
    !force && Number.isFinite(aiRateLimitUntilMs) && nowMs < aiRateLimitUntilMs;
  const aiDue = Boolean(
    aiStatusBefore?.configured &&
      aiStatusBefore?.enabled &&
      !aiInBackoff &&
      (force || crawlDue || socialDue || (aiStatusBefore.pendingTotal ?? 0) > 0)
  );

  if (!crawlDue && !socialDue && !aiDue) {
    const stats = await getSocialMentionsStats().catch(() => ({
      total: 0,
      byPlatform: {},
      byKind: {},
    }));
    return NextResponse.json(
      {
        success: true,
        ran: false,
        skipped: true,
        reason: "cooldown",
        state: prevState,
        stats,
        ai: aiStatusBefore,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  isSyncRunning = true;
  try {
    const port = process.env.PORT?.trim() || "3000";
    const baseUrl = `http://127.0.0.1:${port}`;
    const internalHeaders = buildInternalHeaders(req, baseUrl);
    const summary: Record<string, SchedulerTaskResult> = {};

    if (crawlDue) {
      summary.crawl = await runInternalCollector(
        `${baseUrl}/api/crawl`,
        "POST",
        internalHeaders,
        120_000,
        { forceRefresh: false }
      );
    } else {
      summary.crawl = { ran: false, skippedReason: "cooldown" };
    }

    if (socialDue) {
      summary.youtube = await runInternalCollector(
        `${baseUrl}/api/youtube?refresh=1`,
        "GET",
        internalHeaders,
        25_000
      );
      summary.instagram = await runInternalCollector(
        `${baseUrl}/api/instagram?refresh=1`,
        "GET",
        internalHeaders,
        25_000
      );
      summary.socialOther = await runInternalCollector(
        `${baseUrl}/api/social-other?refresh=1`,
        "GET",
        internalHeaders,
        25_000
      );
      const searchStart = Date.now();
      const searchRes = await syncPublicSocialWebSearch({ force });
      summary.socialSearch = {
        ran: searchRes.ran,
        skippedReason: searchRes.skippedReason,
        ok: searchRes.ok,
        durationMs: Date.now() - searchStart,
        summary:
          searchRes.error ||
          `${searchRes.savedCount} tersimpan (${searchRes.threadsCount} Threads)`,
      };
      const grStart = Date.now();
      const grRes = await syncGoogleReviewsFromSerper({ force });
      summary.googleReviews = {
        ran: true,
        ok: !grRes.error && grRes.mode === "live",
        durationMs: Date.now() - grStart,
        summary: grRes.error || `${grRes.reviews.length} ulasan ★1 (${grRes.mode})`,
      };
    } else {
      const skipped: SchedulerTaskResult = { ran: false, skippedReason: "cooldown" };
      summary.youtube = skipped;
      summary.instagram = skipped;
      summary.socialOther = skipped;
      summary.socialSearch = skipped;
      summary.googleReviews = skipped;
    }

    if (aiDue) {
      const aiStart = Date.now();
      const aiRes = await processAiSentimentQueue({ batchSize: 10, force });
      summary.ai = {
        ran: aiRes.ran,
        skippedReason: aiRes.skippedReason,
        ok: aiRes.ok,
        durationMs: Date.now() - aiStart,
        summary: aiRes.error || `${aiRes.scoredCount} dinilai, ${aiRes.pendingRemaining} tersisa`,
      };
    } else {
      summary.ai = {
        ran: false,
        skippedReason: aiStatusBefore?.configured ? "queue_empty_or_backoff" : "unconfigured",
      };
    }

    const socialSucceeded = Boolean(
      summary.youtube.ok ||
        summary.instagram.ok ||
        summary.socialOther.ok ||
        summary.socialSearch?.ok ||
        summary.googleReviews?.ok
    );
    const nextState: SchedulerState = {
      lastRunAt: nowIso,
      lastCrawlAt: summary.crawl.ok ? nowIso : prevState.lastCrawlAt,
      lastSocialSyncAt: socialDue && socialSucceeded ? nowIso : prevState.lastSocialSyncAt,
      lastSummary: summary,
    };

    if (hasDatabaseConfig()) {
      await setKvJson(SCHEDULER_STATE_KEY, nextState);
    }

    const stats = await getSocialMentionsStats().catch(() => ({
      total: 0,
      byPlatform: {},
      byKind: {},
    }));

    return NextResponse.json(
      {
        success: true,
        ran: true,
        state: nextState,
        stats,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } finally {
    isSyncRunning = false;
  }
}
