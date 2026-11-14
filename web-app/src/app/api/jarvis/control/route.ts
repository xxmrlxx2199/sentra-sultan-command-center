import { NextRequest, NextResponse } from "next/server";
import { guardJarvisRequest } from "@/lib/jarvis-proxy";

const ALLOWED_ACTIONS = new Set([
  "toggle_quiet_hours",
  "toggle_clap_wake",
  "undo",
  "reload_plugins",
]);

export async function POST(req: NextRequest) {
  const guard = await guardJarvisRequest(req, "jarvis-control", 40);
  if (!guard.ok) return guard.response;

  try {
    const body = (await req.json().catch(() => null)) as {
      action?: unknown;
      value?: unknown;
    } | null;

    const action = typeof body?.action === "string" ? body.action.trim() : "";
    if (!ALLOWED_ACTIONS.has(action)) {
      return NextResponse.json(
        { ok: false, error: "Aksi kontrol tidak diizinkan." },
        { status: 400 }
      );
    }

    const res = await fetch(`${guard.bridgeBase}/api/control`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, value: body?.value ?? null }),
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
