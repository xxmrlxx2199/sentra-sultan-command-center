import { createHash, createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { hasDatabaseConfig, queryDb } from "@/lib/db";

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

function extractVerifiedSessionBucketKey(req: Request): string | null {
  const secret = process.env.AUTH_SESSION_SECRET?.trim() || "";
  if (secret.length < 16) return null;

  const cookieHeader = req.headers.get("cookie") || "";
  if (!cookieHeader) return null;

  let rawToken = "";
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx <= 0) continue;
    if (part.slice(0, eqIdx).trim() === "cc_session") {
      const rawVal = part.slice(eqIdx + 1).trim();
      try {
        rawToken = decodeURIComponent(rawVal);
      } catch {
        rawToken = rawVal;
      }
      break;
    }
  }
  if (!rawToken) return null;

  const dotIdx = rawToken.indexOf(".");
  if (dotIdx <= 0) return null;
  const payloadB64 = rawToken.slice(0, dotIdx);
  const sigB64 = rawToken.slice(dotIdx + 1);
  if (!payloadB64 || !sigB64 || sigB64.includes(".")) return null;

  try {
    const expectedSig = createHmac("sha256", secret).update(payloadB64).digest();
    const actualSig = Buffer.from(sigB64, "base64url");
    if (expectedSig.length !== actualSig.length || !timingSafeEqual(expectedSig, actualSig)) {
      return null;
    }
    const decoded = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { uid?: unknown; r?: unknown; exp?: unknown };
    if (typeof decoded.exp !== "number" || decoded.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (typeof decoded.uid === "string" && decoded.uid.trim()) {
      return `sess:${decoded.uid.trim().slice(0, 64)}`;
    }
    const sigHash = createHash("sha256").update(sigB64).digest("hex").slice(0, 12);
    const roleTag = typeof decoded.r === "string" ? decoded.r.slice(0, 16) : "auth";
    return `sess:${roleTag}:${sigHash}`;
  } catch {
    return null;
  }
}

export function getClientIp(req: Request): string {
  const isVercel = process.env.VERCEL === "1";
  const trustProxy = isVercel || process.env.TRUST_PROXY_HEADERS === "1";

  if (!trustProxy) {
    // Di LAN langsung (tanpa reverse proxy), bedakan pengguna lewat token sesi tervalidasi HMAC
    // agar satu user tidak mengunci user lain pada bucket "direct-client" yang sama.
    return extractVerifiedSessionBucketKey(req) ?? "direct-client";
  }

  if (isVercel) {
    const vercelIp = req.headers.get("x-vercel-forwarded-for");
    if (vercelIp) {
      const first = vercelIp.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
  }

  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);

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

/**
 * Rate limiter bersama lintas-instance menggunakan PostgreSQL (`rate_limits`),
 * dengan fallback aman ke memory store lokal apabila DB belum siap/tidak tersedia.
 */
export async function checkRateLimitAsync(
  bucket: string,
  clientIp: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  if (!hasDatabaseConfig()) {
    return checkRateLimit(bucket, clientIp, maxRequests, windowMs);
  }

  const key = `${bucket}:${clientIp}`;
  try {
    const res = await queryDb<{ count: number; retry_after: number }>(
      `INSERT INTO rate_limits (key, count, reset_at)
       VALUES ($1, 1, NOW() + ($2 * INTERVAL '1 millisecond'))
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN rate_limits.reset_at <= NOW() THEN 1 ELSE rate_limits.count + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at <= NOW() THEN NOW() + ($2 * INTERVAL '1 millisecond') ELSE rate_limits.reset_at END
       RETURNING count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (reset_at - NOW()))))::integer AS retry_after`,
      [key, Math.max(1000, windowMs)]
    );
    const row = res.rows[0];
    if (!row) {
      return checkRateLimit(bucket, clientIp, maxRequests, windowMs);
    }

    if (Math.random() < 0.02) {
      void queryDb("DELETE FROM rate_limits WHERE reset_at <= NOW()").catch(() => undefined);
    }

    const count = Number(row.count || 0);
    const retryAfterSeconds = Math.max(1, Number(row.retry_after || Math.ceil(windowMs / 1000)));
    if (count > maxRequests) {
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - count),
      retryAfterSeconds,
    };
  } catch {
    return checkRateLimit(bucket, clientIp, maxRequests, windowMs);
  }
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
