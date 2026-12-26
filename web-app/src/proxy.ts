import { NextRequest, NextResponse } from "next/server";
import {
  extractBearerToken,
  getRequestSession,
  shouldUseSecureCookie,
} from "@/lib/auth";

function withRuntimeSecurityHeaders(
  req: NextRequest,
  res: NextResponse
): NextResponse {
  const enableHsts =
    process.env.VERCEL === "1" ||
    (process.env.ENABLE_HSTS === "1" && shouldUseSecureCookie(req));
  if (enableHsts) {
    res.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
  }
  return res;
}

const PUBLIC_ROUTES = new Set([
  "/login",
  "/privacy",
  "/data-deletion",
  "/terms",
  "/manifest.webmanifest",
]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const normalizedPath =
    pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;

  // Izinkan halaman publik (login, kebijakan privasi/penghapusan data untuk Meta App Review),
  // endpoint auth, manifest PWA, serta asset statis publik
  if (
    PUBLIC_ROUTES.has(normalizedPath) ||
    pathname.startsWith("/api/auth/")
  ) {
    return withRuntimeSecurityHeaders(request, NextResponse.next());
  }

  // Untuk API dengan Bearer/API token (mis. ekstensi repost atau scheduler internal),
  // teruskan ke Route Handler agar divalidasi dengan constant-time compare.
  const isBearerAllowedPath =
    pathname.startsWith("/api/repost") ||
    pathname.startsWith("/api/scheduler/") ||
    pathname === "/api/crawl" ||
    pathname === "/api/youtube" ||
    pathname === "/api/instagram" ||
    pathname === "/api/social-other" ||
    pathname === "/api/social-search" ||
    pathname === "/api/google-reviews" ||
    pathname === "/api/mentions" ||
    pathname === "/api/intel" ||
    pathname.startsWith("/api/ai/");
  if (
    isBearerAllowedPath &&
    extractBearerToken(request, pathname.startsWith("/api/repost") ? "x-repost-token" : undefined)
  ) {
    return withRuntimeSecurityHeaders(request, NextResponse.next());
  }

  // Izinkan CORS preflight OPTIONS diteruskan ke handler /api/repost agar di-check terhadap allowlist
  if (pathname === "/api/repost" && request.method === "OPTIONS") {
    return withRuntimeSecurityHeaders(request, NextResponse.next());
  }

  const session = await getRequestSession(request);

  if (!session.authenticated || !session.role) {
    if (pathname.startsWith("/api/")) {
      return withRuntimeSecurityHeaders(
        request,
        NextResponse.json(
          {
            success: false,
            ok: false,
            error: session.configured
              ? "Autentikasi diperlukan."
              : "Autentikasi server belum dikonfigurasi.",
          },
          { status: session.configured ? 401 : 503 }
        )
      );
    }

    const loginUrl = new URL("/login", request.url);
    const fullTarget = `${pathname}${request.nextUrl.search}`;
    if (fullTarget !== "/") {
      loginUrl.searchParams.set("next", fullTarget);
    }
    return withRuntimeSecurityHeaders(request, NextResponse.redirect(loginUrl));
  }

  // Manajemen Akun khusus untuk role ADMIN
  if (
    (pathname === "/akun" || pathname.startsWith("/akun/")) &&
    session.role !== "admin"
  ) {
    if (pathname.startsWith("/api/")) {
      return withRuntimeSecurityHeaders(
        request,
        NextResponse.json(
          { success: false, ok: false, error: "Akses khusus Admin." },
          { status: 403 }
        )
      );
    }
    const homeUrl = new URL("/login?error=forbidden", request.url);
    return withRuntimeSecurityHeaders(request, NextResponse.redirect(homeUrl));
  }

  return withRuntimeSecurityHeaders(request, NextResponse.next());
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)",
  ],
};
