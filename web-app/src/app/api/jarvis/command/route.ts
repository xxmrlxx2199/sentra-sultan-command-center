import { NextRequest, NextResponse } from "next/server";
import { guardJarvisRequest } from "@/lib/jarvis-proxy";

export async function POST(req: NextRequest) {
  const guard = await guardJarvisRequest(req, "jarvis-command", 40);
  if (!guard.ok) return guard.response;

  try {
    const body = (await req.json().catch(() => null)) as {
      text?: unknown;
      silent?: unknown;
    } | null;

    const text = typeof body?.text === "string" ? body.text.trim() : "";
    if (!text || text.length > 1000) {
      return NextResponse.json(
        { ok: false, error: "Perintah teks tidak valid (1-1000 karakter)." },
        { status: 400 }
      );
    }

    const res = await fetch(`${guard.bridgeBase}/api/command`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        silent: Boolean(body?.silent),
      }),
      signal: AbortSignal.timeout(5000),
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Jarvis Bridge offline" },
      { status: 503 }
    );
  }
}
