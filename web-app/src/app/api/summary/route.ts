import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { buildDailySummaryResponse } from "@/lib/daily-summary";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("summary-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
  });
  if (!auth.ok) return auth.response;

  try {
    const payload = await buildDailySummaryResponse({
      includeAdminMeta: auth.role === "admin",
      force: false,
      autoGenerateAi: true,
    });
    return NextResponse.json(
      { success: true, ...payload },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[Summary API] Gagal memuat ringkasan:", err);
    return NextResponse.json(
      { success: false, error: "Gagal memuat ringkasan harian." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("summary-post", getClientIp(req), 6, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator"],
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const payload = await buildDailySummaryResponse({
      includeAdminMeta: auth.role === "admin",
      force: true,
      autoGenerateAi: true,
    });
    return NextResponse.json(
      { success: true, ...payload },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[Summary API] Gagal memperbarui narasi:", err);
    return NextResponse.json(
      { success: false, error: "Gagal memperbarui narasi kesimpulan." },
      { status: 500, headers: { "Cache-Control": "private, no-store" } }
    );
  }
}
