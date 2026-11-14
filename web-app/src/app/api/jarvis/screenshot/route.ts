import { NextRequest, NextResponse } from "next/server";
import { guardJarvisRequest } from "@/lib/jarvis-proxy";

export async function GET(req: NextRequest) {
  const guard = await guardJarvisRequest(req, "jarvis-screenshot", 30);
  if (!guard.ok) return guard.response;

  const rawMonitor = req.nextUrl.searchParams.get("monitor") ?? "0";
  if (!/^\d{1,2}$/.test(rawMonitor)) {
    return NextResponse.json(
      { ok: false, error: "Parameter monitor tidak valid." },
      { status: 400 }
    );
  }
  const monitorNum = Number.parseInt(rawMonitor, 10);
  if (monitorNum < 0 || monitorNum > 16) {
    return NextResponse.json(
      { ok: false, error: "Indeks monitor di luar jangkauan." },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(
      `${guard.bridgeBase}/api/screenshot?monitor=${monitorNum}`,
      {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    );
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Jarvis Bridge offline" },
      { status: 503 }
    );
  }
}
