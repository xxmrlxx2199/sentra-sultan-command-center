import { NextRequest, NextResponse } from "next/server";
import { getAccountSessionState } from "@/lib/accounts-store";

export type UserRole = "admin" | "operator" | "viewer";

export const SESSION_COOKIE_NAME = "cc_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 jam

interface SessionPayload {
  r: UserRole;
  iat: number;
  exp: number;
  n?: string;
  e?: string;
  uid?: string;
  sv?: string;
}

const VALID_ROLES: ReadonlySet<UserRole> = new Set(["admin", "operator", "viewer"]);

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((input.length + 3) % 4);
  return new Uint8Array(Buffer.from(padded, "base64"));
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export function getAuthEnvStatus() {
  const sessionSecret = process.env.AUTH_SESSION_SECRET?.trim() || "";
  const adminPassword = process.env.COMMAND_CENTER_ADMIN_PASSWORD?.trim() || "";
  const operatorPassword = process.env.COMMAND_CENTER_OPERATOR_PASSWORD?.trim() || "";
  const viewerPassword = process.env.COMMAND_CENTER_VIEWER_PASSWORD?.trim() || "";
  const inviteCode = process.env.REGISTRATION_INVITE_CODE?.trim() || "";

  const isConfigured = sessionSecret.length >= 16 && adminPassword.length >= 6;
  const selfRegisterEnabled = inviteCode.length >= 8;
  return {
    isConfigured,
    sessionSecret,
    adminPassword,
    operatorPassword,
    viewerPassword,
    inviteCode,
    selfRegisterEnabled,
  };
}

export async function constantTimeEqualStrings(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

export async function authenticateWithPassword(password: string): Promise<UserRole | null> {
  if (!password || typeof password !== "string") return null;
  const env = getAuthEnvStatus();
  if (!env.isConfigured) return null;

  if (env.adminPassword && (await constantTimeEqualStrings(password, env.adminPassword))) {
    return "admin";
  }
  if (env.operatorPassword && (await constantTimeEqualStrings(password, env.operatorPassword))) {
    return "operator";
  }
  if (env.viewerPassword && (await constantTimeEqualStrings(password, env.viewerPassword))) {
    return "viewer";
  }
  return null;
}

export async function signSessionToken(
  role: UserRole,
  secret: string,
  profile?: { name?: string; email?: string; uid?: string; sv?: string }
): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    r: role,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
    ...(profile?.name ? { n: profile.name.slice(0, 80) } : {}),
    ...(profile?.email ? { e: profile.email.slice(0, 120) } : {}),
    ...(profile?.uid ? { uid: profile.uid.slice(0, 80) } : {}),
    ...(profile?.sv ? { sv: profile.sv.slice(0, 64) } : {}),
  };
  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sigBuffer));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string | undefined | null,
  secret: string
): Promise<{
  role: UserRole;
  exp: number;
  name?: string;
  email?: string;
  uid?: string;
  sv?: string;
} | null> {
  if (!token || !secret || secret.length < 16) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const key = await importHmacKey(secret);
    const sigBytes = fromBase64Url(sigB64);
    const sigCopy = new Uint8Array(sigBytes.byteLength);
    sigCopy.set(sigBytes);
    const payloadBytes = new TextEncoder().encode(payloadB64);
    const valid = await crypto.subtle.verify("HMAC", key, sigCopy, payloadBytes);
    if (!valid) return null;

    const decoded = JSON.parse(
      new TextDecoder().decode(fromBase64Url(payloadB64))
    ) as Partial<SessionPayload>;

    if (!decoded.r || !VALID_ROLES.has(decoded.r)) return null;
    if (typeof decoded.exp !== "number" || decoded.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return {
      role: decoded.r,
      exp: decoded.exp,
      ...(typeof decoded.n === "string" && decoded.n ? { name: decoded.n } : {}),
      ...(typeof decoded.e === "string" && decoded.e ? { email: decoded.e } : {}),
      ...(typeof decoded.uid === "string" && decoded.uid ? { uid: decoded.uid } : {}),
      ...(typeof decoded.sv === "string" && decoded.sv ? { sv: decoded.sv } : {}),
    };
  } catch {
    return null;
  }
}

export async function getRequestSession(req: NextRequest): Promise<{
  authenticated: boolean;
  role: UserRole | null;
  configured: boolean;
  name?: string;
  email?: string;
  uid?: string;
}> {
  const env = getAuthEnvStatus();
  if (!env.isConfigured) {
    return { authenticated: false, role: null, configured: false };
  }
  const cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const verified = await verifySessionToken(cookieVal, env.sessionSecret);
  if (!verified) {
    return { authenticated: false, role: null, configured: true };
  }

  if (verified.uid) {
    const accountState = getAccountSessionState(verified.uid);
    if (!accountState) {
      if (process.env.VERCEL !== "1") {
        return { authenticated: false, role: null, configured: true };
      }
    } else {
      if (accountState.role !== verified.role) {
        return { authenticated: false, role: null, configured: true };
      }
      if (accountState.sessionVersion && verified.sv !== accountState.sessionVersion) {
        return { authenticated: false, role: null, configured: true };
      }
    }
  }

  return {
    authenticated: true,
    role: verified.role,
    configured: true,
    ...(verified.name ? { name: verified.name } : {}),
    ...(verified.email ? { email: verified.email } : {}),
    ...(verified.uid ? { uid: verified.uid } : {}),
  };
}

export function shouldUseSecureCookie(req: NextRequest): boolean {
  if (process.env.VERCEL === "1") return true;
  if (process.env.TRUST_PROXY_HEADERS === "1") {
    const forwardedProto = req.headers.get("x-forwarded-proto");
    if (forwardedProto) {
      return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
    }
  }
  return req.nextUrl.protocol === "https:";
}

export function verifySameOrigin(req: Request): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    return false;
  }

  const trustProxy =
    process.env.VERCEL === "1" || process.env.TRUST_PROXY_HEADERS === "1";
  const hostHeader = (
    (trustProxy ? req.headers.get("x-forwarded-host") : null) ||
    req.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase();

  if (!hostHeader) return false;

  const origin = req.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === hostHeader;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === hostHeader;
    } catch {
      return false;
    }
  }

  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase());
  if (isMutation) {
    return (
      secFetchSite === "same-origin" ||
      secFetchSite === "same-site" ||
      secFetchSite === "none"
    );
  }

  return true;
}

export function extractBearerToken(req: Request, extraHeaderName?: string): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  if (extraHeaderName) {
    const alt = req.headers.get(extraHeaderName)?.trim();
    if (alt) return alt;
  }
  return null;
}

export async function authorizeApiRequest(
  req: NextRequest,
  options: {
    allowedRoles: UserRole[];
    bearerTokenEnvNames?: string[];
    extraTokenHeader?: string;
    requireSameOriginForCookieMutation?: boolean;
  }
): Promise<
  | { ok: true; role: UserRole; authType: "session" | "token"; uid?: string }
  | { ok: false; response: NextResponse }
> {
  // 1. Cek Bearer / API Token (untuk client non-browser / ekstensi terotorisasi)
  const suppliedToken = extractBearerToken(req, options.extraTokenHeader);
  if (suppliedToken && options.bearerTokenEnvNames?.length) {
    for (const envName of options.bearerTokenEnvNames) {
      const expected = process.env[envName]?.trim();
      if (expected && expected.length >= 16) {
        if (await constantTimeEqualStrings(suppliedToken, expected)) {
          return { ok: true, role: "admin", authType: "token" };
        }
      }
    }
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, ok: false, error: "API token tidak valid." },
        { status: 401 }
      ),
    };
  }

  // 2. Cek Session Cookie
  const env = getAuthEnvStatus();
  if (!env.isConfigured) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          success: false,
          ok: false,
          error:
            "Autentikasi server belum dikonfigurasi (AUTH_SESSION_SECRET / COMMAND_CENTER_ADMIN_PASSWORD).",
        },
        { status: 503 }
      ),
    };
  }

  const isMutation = !["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase());
  if ((options.requireSameOriginForCookieMutation ?? true) && isMutation) {
    if (!verifySameOrigin(req)) {
      return {
        ok: false,
        response: NextResponse.json(
          { success: false, ok: false, error: "Permintaan lintas-origin (CSRF) ditolak." },
          { status: 403 }
        ),
      };
    }
  }

  const session = await getRequestSession(req);
  if (!session.authenticated || !session.role) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, ok: false, error: "Sesi belum login atau sudah kedaluwarsa." },
        { status: 401 }
      ),
    };
  }

  if (!options.allowedRoles.includes(session.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { success: false, ok: false, error: "Hak akses role Anda tidak mencukupi." },
        { status: 403 }
      ),
    };
  }

  return { ok: true, role: session.role, authType: "session", ...(session.uid ? { uid: session.uid } : {}) };
}
