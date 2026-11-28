import { NextResponse } from "next/server";

interface RateBucketEntry {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as unknown as {
  __ccRateLimitStore?: Map<string, RateBucketEntry>;
};

const store =
  globalForRateLimit.__ccRateLimitStore ??
  (globalForRateLimit.__ccRateLimitStore = new Map<string, RateBucketEntry>());

const MAX_STORE_ENTRIES = 5000;

export function getClientIp(req: Request): string {
  const isVercel = process.env.VERCEL === "1";
  const trustProxy = isVercel || process.env.TRUST_PROXY_HEADERS === "1";

  if (!trustProxy) {
    return "direct-client";
  }

  if (isVercel) {
    const vercelIp = req.headers.get("x-vercel-forwarded-for");
    if (vercelIp) {
      const first = vercelIp.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
  }

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  return "proxy-unknown";
}

export function checkRateLimit(
  bucket: string,
  clientIp: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const key = `${bucket}:${clientIp}`;

  if (store.size > MAX_STORE_ENTRIES) {
    for (const [k, v] of store.entries()) {
      if (v.resetAt <= now) {
        store.delete(k);
      }
      if (store.size <= MAX_STORE_ENTRIES * 0.75) break;
    }
  }

  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - 1),
      retryAfterSeconds: Math.ceil(windowMs / 1000),
    };
  }

  if (existing.count >= maxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export function rateLimitResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      success: false,
      ok: false,
      error: "Terlalu banyak permintaan. Silakan tunggu beberapa saat.",
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSeconds),
      },
    }
  );
}
