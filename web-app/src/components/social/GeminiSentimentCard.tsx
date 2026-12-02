"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Play, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import type { AiQueueRunSummary, AiQueueStatusPayload } from "@/lib/gemini-sentiment";

interface AiApiResponse {
  success: boolean;
  recommendedModels?: string[];
  queue?: AiQueueStatusPayload;
  result?: AiQueueRunSummary;
  message?: string;
  error?: string;
}

async function fetchAiStatusPayload(): Promise<AiApiResponse | null> {
  const res = await fetch("/api/ai/sentiment", { cache: "no-store" });
  const data = (await res.json().catch(() => null)) as AiApiResponse | null;
  return res.ok && data?.success ? data : null;
}

export default function GeminiSentimentCard() {
  const headingId = useId();
  const keyInputId = useId();
  const modelSelectId = useId();

  const [queue, setQueue] = useState<AiQueueStatusPayload | null>(null);
  const [models, setModels] = useState<string[]>([
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-3.8-flash",
  ]);
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [modelInput, setModelInput] = useState("gemini-2.5-flash-lite");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string }>({ ok: true, text: "" });

  const applyPayload = useCallback((data: AiApiResponse | null) => {
    if (!data?.queue) return;
    setQueue(data.queue);
    setModelInput(data.queue.model || "gemini-2.5-flash-lite");
    if (Array.isArray(data.recommendedModels) && data.recommendedModels.length > 0) {
      setModels(data.recommendedModels);
    }
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      applyPayload(await fetchAiStatusPayload());
    } catch {
      // ignore transient network check error on mount
    }
  }, [applyPayload]);

  useEffect(() => {
    let active = true;
    fetchAiStatusPayload()
      .then((data) => {
        if (active) applyPayload(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [applyPayload]);

  async function handleSaveConfig(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ ok: true, text: "" });
    try {
      const res = await fetch("/api/ai/sentiment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_config",
          ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
          model: modelInput,
        }),
      });
      const data = (await res.json().catch(() => null)) as AiApiResponse | null;
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "Gagal menyimpan konfigurasi Google AI Studio." });
        return;
      }
      if (data.queue) setQueue(data.queue);
      setApiKeyInput("");
      setFeedback({ ok: true, text: data.message || "Konfigurasi Gemini berhasil disimpan." });
    } catch {
      setFeedback({ ok: false, text: "Gangguan jaringan saat menghubungi server." });
    } finally {
      setBusy(false);
    }
  }

  async function handleProcessQueueNow() {
    setBusy(true);
    setFeedback({ ok: true, text: "" });
    try {
      const res = await fetch("/api/ai/sentiment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "process_queue", batchSize: 10, force: true }),
      });
      const data = (await res.json().catch(() => null)) as AiApiResponse | null;
      if (data?.queue) setQueue(data.queue);
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "Gagal memproses antrean AI." });
        return;
      }
      const r = data.result;
      setFeedback({
        ok: true,
        text: r?.ran
          ? `AI selesai menilai ${r.scoredCount} item (${r.scoredNews} berita, ${r.scoredSocial} sosmed). Sisa antrean: ${r.pendingRemaining}.`
          : `Antrean tidak dijalankan (${r?.skippedReason || "kosong"}).`,
      });
    } catch {
      setFeedback({ ok: false, text: "Gagal terhubung ke API antrean AI." });
    } finally {
      setBusy(false);
    }
  }

  async function handleClearKey() {
    setBusy(true);
    setFeedback({ ok: true, text: "" });
    try {
      const res = await fetch("/api/ai/sentiment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_config" }),
      });
      const data = (await res.json().catch(() => null)) as AiApiResponse | null;
      if (data?.queue) setQueue(data.queue);
      setFeedback({ ok: Boolean(res.ok && data?.success), text: data?.message || data?.error || "" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Sparkles className="w-4 h-4 text-[#f4ce15]" aria-hidden="true" />
          <h2 id={headingId} className="text-sm font-medium tracking-tight text-[#f4f4f6]">
            Penilai Sentimen AI (Google AI Studio / Gemini Queue)
          </h2>
          <span
            className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${
              queue?.configured
                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                : "bg-white/5 border-white/15 text-[#b8b8c0]"
            }`}
          >
            {queue?.configured
              ? `AKTIF (${queue.source === "runtime" ? "DB Terenkripsi" : "ENV"})`
              : "BELUM DIKONFIGURASI"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={busy}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>Muat Status</span>
        </button>
      </div>

      {queue && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
            <p className="text-[11px] font-mono text-[#a2a2ad]">Antrean Berita</p>
            <p className="text-lg font-mono font-semibold text-amber-200 mt-0.5">
              {queue.pendingNews} menunggu
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
            <p className="text-[11px] font-mono text-[#a2a2ad]">Berita Dinilai AI</p>
            <p className="text-lg font-mono font-semibold text-emerald-300 mt-0.5">
              {queue.scoredNews} selesai
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
            <p className="text-[11px] font-mono text-[#a2a2ad]">Antrean Sosmed</p>
            <p className="text-lg font-mono font-semibold text-amber-200 mt-0.5">
              {queue.pendingSocial} menunggu
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
            <p className="text-[11px] font-mono text-[#a2a2ad]">Sosmed Dinilai AI</p>
            <p className="text-lg font-mono font-semibold text-emerald-300 mt-0.5">
              {queue.scoredSocial} selesai
            </p>
          </div>
        </div>
      )}

      <form aria-labelledby={headingId} onSubmit={handleSaveConfig} className="space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2 flex flex-col gap-1.5">
            <label htmlFor={keyInputId} className="text-xs font-mono text-[#d4d4de]">
              API Key Google AI Studio (AIza...)
            </label>
            <div className="flex items-stretch gap-2">
              <input
                id={keyInputId}
                name="apiKey"
                type={showKey ? "text" : "password"}
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={
                  queue?.configured
                    ? "Sudah tersimpan — isi hanya jika ingin mengganti key"
                    : "Tempel API key dari aistudio.google.com"
                }
                className="flex-1 min-h-12 px-3.5 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white placeholder:text-[#8f8f99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              />
              <button
                type="button"
                aria-pressed={showKey}
                aria-label={showKey ? "Sembunyikan API key" : "Tampilkan API key"}
                onClick={() => setShowKey((v) => !v)}
                className="min-h-12 px-3.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/12 text-[#d4d4de] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {showKey ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={modelSelectId} className="text-xs font-mono text-[#d4d4de]">
              Model Gemini (Free-Tier Friendly)
            </label>
            <select
              id={modelSelectId}
              name="model"
              value={modelInput}
              onChange={(e) => setModelInput(e.target.value)}
              className="min-h-12 px-3 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {models.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-[11px] text-[#a2a2ad]">
          Data baru masuk ke DB memakai skor awal <em>rule-based</em> terlebih dahulu agar cepat, lalu{" "}
          <code>sentra-sultan-scheduler</code> memproses antrean 10 item per batch tiap 3 menit agar tetap aman di kuota gratis Google AI Studio. Item manual tidak ditimpa.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={busy}
            className="min-h-12 px-4 py-2.5 rounded-xl text-xs font-mono font-semibold bg-[#f4f4f6] hover:bg-white text-[#222124] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {busy ? "Memproses..." : "Simpan & Uji Key"}
          </button>

          <button
            type="button"
            disabled={busy || !queue?.configured}
            onClick={() => void handleProcessQueueNow()}
            className="inline-flex items-center gap-1.5 min-h-12 px-4 py-2.5 rounded-xl text-xs font-mono border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 cursor-pointer disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Nilai 10 Item Antrean Sekarang</span>
          </button>

          {queue?.source === "runtime" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleClearKey()}
              className="inline-flex items-center gap-1.5 min-h-12 px-3.5 py-2.5 rounded-xl text-xs font-mono border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 cursor-pointer disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Hapus Key DB</span>
            </button>
          )}
        </div>
      </form>

      {feedback.text && (
        <div
          role={feedback.ok ? "status" : "alert"}
          aria-live={feedback.ok ? "polite" : "assertive"}
          className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.ok
              ? "bg-emerald-500/12 border-emerald-400/35 text-emerald-200"
              : "bg-rose-500/12 border-rose-400/35 text-rose-200"
          }`}
        >
          {feedback.ok ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {queue?.state?.lastError && !feedback.text && (
        <p className="text-[11px] font-mono text-amber-300">
          Catatan antrean terakhir: {queue.state.lastError}
        </p>
      )}
    </section>
  );
}
