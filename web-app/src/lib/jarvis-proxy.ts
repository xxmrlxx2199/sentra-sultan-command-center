import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

const DEFAULT_BRIDGE_BASE = "http://127.0.0.1:8765";

export function getJarvisBridgeBase(): string | null {
  const configured = process.env.JARVIS_BRIDGE_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return null;
      }
      return parsed.origin + parsed.pathname.replace(/\/+$/, "");
    } catch {
      return null;
    }
  }

  // Di serverless cloud (Vercel) tanpa tunnel URL eksplisit, 127.0.0.1 tidak tersedia
  if (process.env.VERCEL === "1") {
    return null;
  }

  return DEFAULT_BRIDGE_BASE;
}

export async function guardJarvisRequest(
  req: NextRequest,
  rateBucket: string,
  maxPerMinute: number
): Promise<
  | { ok: true; bridgeBase: string }
  | { ok: false; response: NextResponse }
> {
  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
    bearerTokenEnvNames: ["JARVIS_API_TOKEN"],
    extraTokenHeader: "x-jarvis-token",
  });
  if (!auth.ok) return auth;

  const rl = checkRateLimit(rateBucket, getClientIp(req), maxPerMinute, 60_000);
  if (!rl.allowed) {
    return { ok: false, response: rateLimitResponse(rl.retryAfterSeconds) };
  }

  const bridgeBase = getJarvisBridgeBase();
  if (!bridgeBase) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          online: false,
          ok: false,
          error: "Jarvis Bridge lokal tidak tersedia pada deployment cloud.",
        },
        { status: 503 }
      ),
    };
  }

  return { ok: true, bridgeBase };
}
