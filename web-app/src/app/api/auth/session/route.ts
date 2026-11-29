import { NextRequest, NextResponse } from "next/server";
import { getAuthEnvStatus, getRequestSession } from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("auth-session", getClientIp(req), 120, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const session = await getRequestSession(req);
  const env = getAuthEnvStatus();
  return NextResponse.json(
    {
      authenticated: session.authenticated,
      role: session.role,
      configured: session.configured,
      selfRegisterEnabled: env.selfRegisterEnabled,
      user: session.authenticated
        ? {
            role: session.role,
            name: session.name ?? null,
            email: session.email ?? null,
          }
        : null,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
