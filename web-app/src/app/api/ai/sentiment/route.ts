import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import {
  clearGeminiRuntimeConfig,
  getAiQueueStatus,
  getEffectiveGeminiConfig,
  processAiSentimentQueue,
  RECOMMENDED_GEMINI_MODELS,
  saveGeminiRuntimeConfig,
  testGeminiConnection,
} from "@/lib/gemini-sentiment";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("ai-sentiment-get", getClientIp(req), 45, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  try {
    const queue = await getAiQueueStatus();
    return NextResponse.json(
      {
        success: true,
        recommendedModels: RECOMMENDED_GEMINI_MODELS,
        queue,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[AI Sentiment API] GET gagal:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil status antrean AI." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("ai-sentiment-post", getClientIp(req), 20, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = typeof body?.action === "string" ? body.action.trim() : "process_queue";
  const noStore = { headers: { "Cache-Control": "private, no-store" } };

  if (action === "save_config" || action === "clear_config" || action === "test_connection") {
    const auth = await authorizeApiRequest(req, {
      allowedRoles: ["admin"],
      requireSameOriginForCookieMutation: true,
    });
    if (!auth.ok) return auth.response;

    if (action === "clear_config") {
      await clearGeminiRuntimeConfig();
      const queue = await getAiQueueStatus();
      return NextResponse.json(
        { success: true, message: "Konfigurasi API key Google AI Studio runtime dihapus.", queue },
        noStore
      );
    }

    const inputKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const inputModel = typeof body.model === "string" ? body.model.trim() : "";
    const effective = await getEffectiveGeminiConfig();
    const targetKey = inputKey || effective.apiKey;
    const targetModel = inputModel || effective.model;

    if (action === "test_connection") {
      const check = await testGeminiConnection(targetKey, targetModel);
      return NextResponse.json(
        { success: check.ok, message: check.message, status: check.status },
        { status: check.ok ? 200 : 400, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (inputKey) {
      const check = await testGeminiConnection(inputKey, targetModel);
      if (!check.ok && (check.status === 400 || check.status === 401 || check.status === 403 || check.status === 404)) {
        return NextResponse.json(
          { success: false, error: `Key/model Google AI Studio ditolak: ${check.message}` },
          { status: 400, headers: { "Cache-Control": "private, no-store" } }
        );
      }
    }

    await saveGeminiRuntimeConfig({
      ...(inputKey ? { apiKey: inputKey } : {}),
      ...(inputModel ? { model: inputModel } : {}),
      ...(typeof body.enabled === "boolean" ? { enabled: body.enabled } : {}),
    });

    // Jalankan batch pertama langsung di latar belakang agar tidak menunggu siklus scheduler berikutnya.
    void processAiSentimentQueue({ batchSize: 10, force: true }).catch(() => {});

    const queue = await getAiQueueStatus();
    return NextResponse.json(
      {
        success: true,
        message: "Konfigurasi disimpan terenkripsi; antrean penilaian AI langsung berjalan otomatis.",
        queue,
      },
      noStore
    );
  }

  if (action === "process_queue") {
    const auth = await authorizeApiRequest(req, {
      allowedRoles: ["admin", "operator"],
      requireSameOriginForCookieMutation: true,
      bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
    });
    if (!auth.ok) return auth.response;

    const batchSize =
      typeof body.batchSize === "number" && Number.isFinite(body.batchSize)
        ? body.batchSize
        : 10;
    const force = body.force === true;

    const result = await processAiSentimentQueue({ batchSize, force });
    const queue = await getAiQueueStatus();
    return NextResponse.json(
      {
        success: result.ok,
        result,
        queue,
        ...(result.error ? { error: result.error } : {}),
      },
      { status: result.ok ? 200 : 502, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  return NextResponse.json(
    { success: false, error: "Action /api/ai/sentiment tidak dikenal." },
    { status: 400 }
  );
}
