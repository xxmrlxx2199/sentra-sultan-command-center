import { NextRequest, NextResponse } from "next/server";
import {
  authenticateWithPassword,
  getAuthEnvStatus,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  shouldUseSecureCookie,
  signSessionToken,
  verifySameOrigin,
} from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Permintaan lintas-origin ditolak." },
      { status: 403 }
    );
  }

  const clientIp = getClientIp(req);
  const rl = checkRateLimit("auth-login", clientIp, 10, 15 * 60 * 1000);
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
    const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
    const password = typeof body?.password === "string" ? body.password : "";

    if (!password || password.length > 256) {
      return NextResponse.json(
        { success: false, error: "Kata sandi akses wajib diisi." },
        { status: 400 }
      );
    }

    const role = await authenticateWithPassword(password);
    if (!role) {
      return NextResponse.json(
        { success: false, error: "Kata sandi akses salah." },
        { status: 401 }
      );
    }

    const token = await signSessionToken(role, env.sessionSecret);
    const res = NextResponse.json({ success: true, role });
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
