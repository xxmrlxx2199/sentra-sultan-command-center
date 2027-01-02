import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { computeCommandCenterIntel } from "@/lib/intel-analytics";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { getSocialMentionsStats } from "@/lib/social-mentions-store";

const VALID_SOURCES = new Set(["all", "news", "social"]);

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("intel-get", getClientIp(req), 45, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const sourceParam = (req.nextUrl.searchParams.get("source") || "all").trim().toLowerCase();
  if (!VALID_SOURCES.has(sourceParam)) {
    return NextResponse.json(
      { success: false, error: "Parameter source harus bernilai all, news, atau social." },
      { status: 400 }
    );
  }

  const daysRaw = Number(req.nextUrl.searchParams.get("days") || 14);
  const days = Number.isFinite(daysRaw) ? Math.max(1, Math.min(90, Math.round(daysRaw))) : 14;

  try {
    const [intel, mentionsStats] = await Promise.all([
      computeCommandCenterIntel({
        days,
        source: sourceParam as "all" | "news" | "social",
      }),
      getSocialMentionsStats().catch(() => ({
        total: 0,
        byPlatform: {},
        byKind: {},
        bySourceType: {},
        byPlatformSource: {},
      })),
    ]);

    return NextResponse.json(
      {
        success: true,
        source: sourceParam,
        ...intel,
        mentionsStats,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[Intel API] Gagal memuat analitik:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Gagal menghitung analitik topik dan lonjakan isu." },
      { status: 500 }
    );
  }
}
