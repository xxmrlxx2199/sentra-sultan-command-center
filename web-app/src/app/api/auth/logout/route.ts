import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  shouldUseSecureCookie,
  verifySameOrigin,
} from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("auth-logout", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Permintaan lintas-origin ditolak." },
      { status: 403 }
    );
  }

  const res = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 0,
  });
  return res;
}
