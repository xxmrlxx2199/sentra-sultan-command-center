import { NextRequest, NextResponse } from "next/server";
import { extractBearerToken, getRequestSession } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Izinkan halaman login, endpoint auth, manifest PWA, serta asset statis publik
  if (
    pathname === "/login" ||
    pathname.startsWith("/api/auth/") ||
    pathname === "/manifest.webmanifest"
  ) {
    return NextResponse.next();
  }

  // Untuk API dengan Bearer/API token (mis. ekstensi repost atau klien Jarvis terotorisasi),
  // teruskan ke Route Handler agar divalidasi dengan constant-time compare.
  if (
    (pathname.startsWith("/api/repost") || pathname.startsWith("/api/jarvis/")) &&
    (extractBearerToken(request, "x-repost-token") ||
      extractBearerToken(request, "x-jarvis-token"))
  ) {
    return NextResponse.next();
  }

  // Izinkan CORS preflight OPTIONS diteruskan ke handler /api/repost agar di-check terhadap allowlist
  if (pathname === "/api/repost" && request.method === "OPTIONS") {
    return NextResponse.next();
  }

  const session = await getRequestSession(request);

  if (!session.authenticated || !session.role) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          success: false,
          ok: false,
          error: session.configured
            ? "Autentikasi diperlukan."
            : "Autentikasi server belum dikonfigurasi.",
        },
        { status: session.configured ? 401 : 503 }
      );
    }

    const loginUrl = new URL("/login", request.url);
    const fullTarget = `${pathname}${request.nextUrl.search}`;
    if (fullTarget !== "/") {
      loginUrl.searchParams.set("next", fullTarget);
    }
    return NextResponse.redirect(loginUrl);
  }

  // Modul J.A.R.V.I.S. (kendali PC & screenshot layar) khusus untuk role ADMIN
  if (
    (pathname.startsWith("/jarvis") || pathname.startsWith("/api/jarvis/")) &&
    session.role !== "admin"
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { success: false, ok: false, error: "Akses khusus Admin." },
        { status: 403 }
      );
    }
    const homeUrl = new URL("/login?error=forbidden", request.url);
    return NextResponse.redirect(homeUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
