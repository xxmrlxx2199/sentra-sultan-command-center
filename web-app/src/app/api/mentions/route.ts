import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  getSocialMentionsStats,
  listSocialMentions,
  type SocialMentionKind,
  type SocialMentionPlatform,
} from "@/lib/social-mentions-store";

const VALID_PLATFORMS = new Set<SocialMentionPlatform>([
  "youtube",
  "instagram",
  "threads",
  "facebook",
  "tiktok",
  "twitter",
]);

const VALID_KINDS = new Set<SocialMentionKind>([
  "post",
  "comment",
  "reply",
  "mention",
  "search_hit",
]);

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("mentions-get", getClientIp(req), 60, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const platformParam = req.nextUrl.searchParams.get("platform")?.trim().toLowerCase() || "";
  if (platformParam && !VALID_PLATFORMS.has(platformParam as SocialMentionPlatform)) {
    return NextResponse.json(
      { success: false, error: "Parameter platform tidak valid." },
      { status: 400 }
    );
  }

  const kindParam = req.nextUrl.searchParams.get("kind")?.trim().toLowerCase() || "";
  if (kindParam && !VALID_KINDS.has(kindParam as SocialMentionKind)) {
    return NextResponse.json(
      { success: false, error: "Parameter kind tidak valid." },
      { status: 400 }
    );
  }

  const query = req.nextUrl.searchParams.get("q")?.trim().slice(0, 200) || undefined;
  const limitRaw = Number(req.nextUrl.searchParams.get("limit") || 50);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.round(limitRaw))) : 50;

  try {
    const [items, stats] = await Promise.all([
      listSocialMentions({
        platform: (platformParam || undefined) as SocialMentionPlatform | undefined,
        itemKind: (kindParam || undefined) as SocialMentionKind | undefined,
        query,
        limit,
      }),
      getSocialMentionsStats(),
    ]);

    return NextResponse.json(
      {
        success: true,
        count: items.length,
        items,
        stats,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[Mentions API] Gagal memuat mentions:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil histori mention media sosial." },
      { status: 500 }
    );
  }
}
