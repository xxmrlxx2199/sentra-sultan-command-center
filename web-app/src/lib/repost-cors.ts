import type { NextRequest } from "next/server";

const CHROME_EXTENSION_ORIGIN_RE = /^chrome-extension:\/\/[a-p]{32}$/;

export function isValidChromeExtensionOrigin(origin: string): boolean {
  return CHROME_EXTENSION_ORIGIN_RE.test(origin);
}

function requestsRepostTokenInPreflight(req: NextRequest): boolean {
  if (req.method !== "OPTIONS") return false;
  const requested = (req.headers.get("access-control-request-headers") || "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return requested.includes("x-repost-token") || requested.includes("authorization");
}

function hasExtensionTokenIntent(req: NextRequest): boolean {
  if (req.headers.has("x-repost-token") || req.headers.has("authorization")) {
    return true;
  }
  return requestsRepostTokenInPreflight(req);
}

export function getAllowedRepostCorsOrigins(req: NextRequest): string[] {
  const envOrigins = (process.env.REPOST_ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const origins = new Set<string>([req.nextUrl.origin, ...envOrigins]);
  const trustProxy =
    process.env.VERCEL === "1" || process.env.TRUST_PROXY_HEADERS === "1";
  const forwardedHost = (
    (trustProxy ? req.headers.get("x-forwarded-host") : null) ||
    req.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim();
  const forwardedProto = (
    (trustProxy ? req.headers.get("x-forwarded-proto") : null) ||
    req.nextUrl.protocol.replace(":", "") ||
    "https"
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (forwardedHost && (forwardedProto === "http" || forwardedProto === "https")) {
    origins.add(`${forwardedProto}://${forwardedHost}`);
  }

  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return Array.from(origins);
}

/**
 * Computes CORS headers for `/api/repost`.
 * Explicit origins (including pinned `chrome-extension://<id>`) allow credentials.
 * If no `chrome-extension://` origin is pinned in `REPOST_ALLOWED_ORIGINS`, valid
 * extension origins carrying token headers are still allowed without credentials
 * so token-authenticated bridge requests succeed safely without enabling CSRF.
 */
export function getRepostCorsHeaders(req: NextRequest): {
  headers: Record<string, string>;
  originAllowed: boolean;
} {
  const baseHeaders: Record<string, string> = {
    Vary: "Origin",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, no-store",
  };
  const reqOrigin = req.headers.get("origin");
  if (!reqOrigin) {
    return {
      headers: baseHeaders,
      originAllowed: true,
    };
  }

  const allowed = getAllowedRepostCorsOrigins(req);
  if (allowed.includes(reqOrigin)) {
    return {
      headers: {
        ...baseHeaders,
        "Access-Control-Allow-Origin": reqOrigin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Repost-Token",
      },
      originAllowed: true,
    };
  }

  const hasPinnedExtOrigin = allowed.some((o) => o.startsWith("chrome-extension://"));
  const hasConfiguredToken = Boolean((process.env.REPOST_API_TOKEN || "").trim());
  if (
    !hasPinnedExtOrigin &&
    hasConfiguredToken &&
    isValidChromeExtensionOrigin(reqOrigin) &&
    hasExtensionTokenIntent(req)
  ) {
    return {
      headers: {
        ...baseHeaders,
        "Access-Control-Allow-Origin": reqOrigin,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Repost-Token",
      },
      originAllowed: true,
    };
  }

  return {
    headers: baseHeaders,
    originAllowed: false,
  };
}
