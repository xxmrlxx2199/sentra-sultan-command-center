import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { getGoogleReviewsPayload } from "@/lib/google-reviews-serper";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("google-reviews-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const wantsRefresh = req.nextUrl.searchParams.get("refresh") === "1";
  const forceRefresh =
    wantsRefresh &&
    (auth.authType === "token" || auth.role === "admin" || auth.role === "operator");

  const payload = await getGoogleReviewsPayload({ forceRefresh });
  return NextResponse.json(
    { success: true, ...payload },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
