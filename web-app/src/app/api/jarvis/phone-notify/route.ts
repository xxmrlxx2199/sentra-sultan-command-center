import { NextRequest, NextResponse } from "next/server";
import { guardJarvisRequest } from "@/lib/jarvis-proxy";

export async function POST(req: NextRequest) {
  const guard = await guardJarvisRequest(req, "jarvis-phone-notify", 40);
  if (!guard.ok) return guard.response;

  try {
    const body = (await req.json().catch(() => null)) as {
      app?: unknown;
      title?: unknown;
      text?: unknown;
    } | null;

    const app = typeof body?.app === "string" ? body.app.trim().slice(0, 80) : "System";
    const title = typeof body?.title === "string" ? body.title.trim().slice(0, 160) : "";
    const text = typeof body?.text === "string" ? body.text.trim().slice(0, 1000) : "";

    if (!text) {
      return NextResponse.json(
        { ok: false, error: "Isi notifikasi wajib diisi." },
        { status: 400 }
      );
    }

    const res = await fetch(`${guard.bridgeBase}/api/phone-notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ app, title, text }),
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
