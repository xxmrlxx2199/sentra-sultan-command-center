import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  shouldUseSecureCookie,
  verifySameOrigin,
} from "@/lib/auth";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json(
      { success: false, error: "Permintaan lintas-origin ditolak." },
      { status: 403 }
    );
  }

  const res = NextResponse.json({ success: true });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 0,
  });
  return res;
}
