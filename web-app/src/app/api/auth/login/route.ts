import { NextRequest, NextResponse } from "next/server";
import {
  authenticateWithPassword,
  getAuthEnvStatus,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  shouldUseSecureCookie,
  signSessionToken,
  UserRole,
  verifySameOrigin,
} from "@/lib/auth";
import {
  authenticateStoredAccount,
  storedAccountIdentifierExists,
} from "@/lib/accounts-store";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

const BUILTIN_ROLE_USERNAMES: Record<string, UserRole> = {
  admin: "admin",
  administrator: "admin",
  operator: "operator",
  pimpinan: "viewer",
  viewer: "viewer",
};

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Permintaan lintas-origin ditolak." },
      { status: 403 }
    );
  }

  const clientIp = getClientIp(req);
  const rl = await checkRateLimitAsync(
    "auth-login",
    clientIp,
    clientIp === "direct-client" ? 30 : 10,
    15 * 60 * 1000
  );
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const env = getAuthEnvStatus();
  if (!env.isConfigured) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Autentikasi belum dikonfigurasi di server. Setel AUTH_SESSION_SECRET (min 16 karakter) dan COMMAND_CENTER_ADMIN_PASSWORD di environment variables.",
      },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json().catch(() => null)) as {
      password?: unknown;
      username?: unknown;
      email?: unknown;
    } | null;
    const password = typeof body?.password === "string" ? body.password : "";
    const rawIdentifier =
      typeof body?.username === "string"
        ? body.username
        : typeof body?.email === "string"
        ? body.email
        : "";
    const identifier = rawIdentifier.replace(/\s+/g, " ").trim().toLowerCase().replace(/^@+/, "");

    if (!password || password.length > 256) {
      return NextResponse.json(
        { success: false, error: "Kata sandi akses wajib diisi." },
        { status: 400 }
      );
    }

    let role: UserRole | null = null;
    let profile:
      | { name: string; email: string; uid?: string; sv?: string }
      | undefined;

    if (identifier) {
      const validFormat = identifier.includes("@")
        ? /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(identifier) && identifier.length <= 120
        : /^[a-z0-9._\s-]{2,80}$/.test(identifier);
      if (!validFormat) {
        return NextResponse.json(
          { success: false, error: "Format username tidak valid." },
          { status: 400 }
        );
      }
      if (clientIp === "direct-client") {
        const accountRl = await checkRateLimitAsync("auth-login-user", identifier, 10, 15 * 60 * 1000);
        if (!accountRl.allowed) {
          return rateLimitResponse(accountRl.retryAfterSeconds);
        }
      }
      const authResult = await authenticateStoredAccount({ username: identifier, password });
      if (authResult) {
        role = authResult.account.role;
        profile = {
          name: authResult.account.name,
          email: authResult.account.email || authResult.account.username,
          uid: authResult.account.id,
          ...(authResult.sessionVersion ? { sv: authResult.sessionVersion } : {}),
        };
      } else {
        const expectedRole = BUILTIN_ROLE_USERNAMES[identifier];
        if (expectedRole && !(await storedAccountIdentifierExists(identifier))) {
          const matchedRole = await authenticateWithPassword(password);
          if (matchedRole === expectedRole) {
            role = matchedRole;
          }
        }
      }
    } else {
      role = await authenticateWithPassword(password);
    }

    if (!role) {
      return NextResponse.json(
        {
          success: false,
          error: identifier
            ? "Username atau kata sandi salah."
            : "Kata sandi akses salah.",
        },
        { status: 401 }
      );
    }

    const displayName =
      profile?.name ||
      (role === "admin" ? "Admin" : role === "operator" ? "Operator" : "Pimpinan");

    const token = await signSessionToken(role, env.sessionSecret, profile);
    const res = NextResponse.json(
      {
        success: true,
        role,
        displayName,
        user: profile
          ? { name: profile.name, email: profile.email, role }
          : { name: null, email: null, role },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(req),
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch {
    return NextResponse.json(
      { success: false, error: "Permintaan login tidak valid." },
      { status: 400 }
    );
  }
}
