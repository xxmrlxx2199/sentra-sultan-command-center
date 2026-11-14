import { NextRequest, NextResponse } from "next/server";
import { guardJarvisRequest } from "@/lib/jarvis-proxy";

export async function GET(req: NextRequest) {
  const guard = await guardJarvisRequest(req, "jarvis-status", 180);
  if (!guard.ok) return guard.response;

  try {
    const res = await fetch(`${guard.bridgeBase}/api/status`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { online: false, error: "Jarvis Bridge offline" },
      { status: 503 }
    );
  }
}
