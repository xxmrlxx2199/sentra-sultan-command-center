import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  clearSocialSearchConfig,
  getEffectiveSocialSearchConfig,
  getSocialSearchStatus,
  sanitizeSearchProvider,
  saveSocialSearchConfig,
  setSerperBaselineCredits,
  syncPublicSocialWebSearch,
} from "@/lib/social-web-search";

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("social-search-get", getClientIp(req), 30, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const status = await getSocialSearchStatus();
  return NextResponse.json(
    { success: true, status },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("social-search-post", getClientIp(req), 15, 60_000);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = typeof body?.action === "string" ? body.action.trim() : "";

  if (action === "clear_config") {
    await clearSocialSearchConfig();
    const status = await getSocialSearchStatus();
    return NextResponse.json(
      { success: true, status, message: "Konfigurasi Search API sosial dihapus dari database." },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  if (action === "save_config") {
    const provider = sanitizeSearchProvider(body?.provider);
    const rawKey = typeof body?.apiKey === "string" ? body.apiKey.trim() : "";
    const enabled = body?.enabled !== false;

    const existing = await getEffectiveSocialSearchConfig();
    if (!rawKey && !existing.apiKey) {
      return NextResponse.json(
        { success: false, error: "API Key Search API wajib diisi." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } }
      );
    }
    if (rawKey && (rawKey.length < 12 || /\s/.test(rawKey))) {
      return NextResponse.json(
        { success: false, error: "Format API Key tidak valid." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    await saveSocialSearchConfig({
      provider,
      ...(rawKey ? { apiKey: rawKey } : {}),
      enabled,
    });

    const result = enabled ? await syncPublicSocialWebSearch({ force: true }) : null;
    const status = await getSocialSearchStatus();
    const note =
      result && !result.ok && result.error
        ? `Key tersimpan, namun uji pencarian gagal: ${result.error}`
        : result?.ok
          ? `Search API (${provider}) aktif: ${result.savedCount} mention sosial dipetakan (${result.threadsCount} dari Threads).`
          : "Konfigurasi Search API berhasil disimpan terenkripsi.";

    return NextResponse.json(
      {
        success: true,
        status,
        result,
        message: note,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  if (action === "set_credit_balance") {
    const rawRemaining = Number(body?.remaining);
    if (!Number.isFinite(rawRemaining) || rawRemaining < 0 || rawRemaining > 10_000_000) {
      return NextResponse.json(
        { success: false, error: "Nilai sisa kredit tidak valid." },
        { status: 400, headers: { "Cache-Control": "private, no-store" } }
      );
    }
    await setSerperBaselineCredits(rawRemaining);
    const status = await getSocialSearchStatus();
    return NextResponse.json(
      {
        success: true,
        status,
        message: `Saldo awal Serper disinkronkan ke ${Math.round(rawRemaining).toLocaleString("id-ID")} kredit.`,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  if (action === "run_now") {
    const result = await syncPublicSocialWebSearch({ force: true });
    const status = await getSocialSearchStatus();
    return NextResponse.json(
      {
        success: result.ok || result.skippedReason === "unconfigured",
        status,
        result,
        ...(result.error ? { error: result.error } : {}),
        message: result.ok
          ? `Pencarian selesai: ${result.savedCount} mention sosial tersimpan (${result.threadsCount} Threads).`
          : result.error || "Search API belum dikonfigurasi.",
      },
      {
        status: result.ok || result.skippedReason === "unconfigured" ? 200 : 502,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  }

  return NextResponse.json(
    { success: false, error: "Aksi tidak dikenali." },
    { status: 400, headers: { "Cache-Control": "private, no-store" } }
  );
}
