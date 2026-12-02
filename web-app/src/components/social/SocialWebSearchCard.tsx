"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Globe, RefreshCw, Search, Trash2 } from "lucide-react";
import type { SocialSearchProvider, SocialSearchStatusPayload, SocialWebSearchRunResult } from "@/lib/social-web-search";

interface SocialSearchApiResponse {
  success: boolean;
  status?: SocialSearchStatusPayload;
  result?: SocialWebSearchRunResult | null;
  message?: string;
  error?: string;
}

interface SocialWebSearchCardProps {
  onSynced?: () => void;
}

async function fetchSocialSearchStatus(): Promise<SocialSearchStatusPayload | null> {
  const res = await fetch("/api/social-search", { cache: "no-store" });
  const data = (await res.json().catch(() => null)) as SocialSearchApiResponse | null;
  return res.ok && data?.success && data.status ? data.status : null;
}

const PROVIDER_LABELS: Record<SocialSearchProvider, string> = {
  serper: "Serper.dev (Google Search — 2.500 gratis)",
  brave: "Brave Search API",
  google_cse: "Google Custom Search (CSE)",
};

export default function SocialWebSearchCard({ onSynced }: SocialWebSearchCardProps) {
  const headingId = useId();
  const providerSelectId = useId();
  const keyInputId = useId();
  const cxInputId = useId();

  const [status, setStatus] = useState<SocialSearchStatusPayload | null>(null);
  const [provider, setProvider] = useState<SocialSearchProvider>("serper");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [cxInput, setCxInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string }>({ ok: true, text: "" });

  const loadStatus = useCallback(async () => {
    const next = await fetchSocialSearchStatus().catch(() => null);
    if (next) {
      setStatus(next);
      setProvider(next.provider || "serper");
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchSocialSearchStatus()
      .then((next) => {
        if (!active || !next) return;
        setStatus(next);
        setProvider(next.provider || "serper");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleSaveConfig(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setFeedback({ ok: true, text: "" });
    try {
      const res = await fetch("/api/social-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_config",
          provider,
          ...(apiKeyInput.trim() ? { apiKey: apiKeyInput.trim() } : {}),
          ...(provider === "google_cse" && cxInput.trim()
            ? { searchEngineId: cxInput.trim() }
            : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as SocialSearchApiResponse | null;
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "Gagal menyimpan Search API." });
        return;
      }
      if (data.status) setStatus(data.status);
      setApiKeyInput("");
      setCxInput("");
      setFeedback({ ok: true, text: data.message || "Search API berhasil diaktifkan." });
      onSynced?.();
    } catch {
      setFeedback({ ok: false, text: "Gangguan jaringan saat menghubungi /api/social-search." });
    } finally {
      setBusy(false);
    }
  }

  async function handleRunNow() {
    setBusy(true);
    setFeedback({ ok: true, text: "" });
    try {
      const res = await fetch("/api/social-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_now" }),
      });
      const data = (await res.json().catch(() => null)) as SocialSearchApiResponse | null;
      if (data?.status) setStatus(data.status);
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "Gagal menjalankan pencarian sosial publik." });
        return;
      }
      setFeedback({ ok: true, text: data.message || "Pencarian selesai." });
      onSynced?.();
    } catch {
      setFeedback({ ok: false, text: "Gangguan jaringan saat memindai Search API." });
    } finally {
      setBusy(false);
    }
  }

  async function handleClearConfig() {
    setBusy(true);
    setFeedback({ ok: true, text: "" });
    try {
      const res = await fetch("/api/social-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_config" }),
      });
      const data = (await res.json().catch(() => null)) as SocialSearchApiResponse | null;
      if (data?.status) setStatus(data.status);
      setFeedback({
        ok: Boolean(res.ok && data?.success),
        text: data?.message || data?.error || "",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Globe className="w-4 h-4 text-sky-300" aria-hidden="true" />
          <h2 id={headingId} className="text-sm font-medium tracking-tight text-[#f4f4f6]">
            Crawler Indeks Sosmed Publik (Threads, X, TikTok &amp; IG via Search API)
          </h2>
          <span
            className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full border ${
              status?.configured
                ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                : "bg-white/5 border-white/15 text-[#b8b8c0]"
            }`}
          >
            {status?.configured
              ? `AKTIF · ${status.provider.toUpperCase()}`
              : "BELUM DIKONFIGURASI"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {status?.configured && (
            <button
              type="button"
              onClick={() => void handleRunNow()}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cari Sekarang</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void loadStatus()}
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Muat Status</span>
          </button>
        </div>
      </div>

      {status?.state?.lastRunAt && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
            <p className="text-[11px] font-mono text-[#a2a2ad]">Terakhir Dipindai</p>
            <p className="text-xs font-mono text-white mt-0.5">
              {new Date(status.state.lastRunAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
            <p className="text-[11px] font-mono text-[#a2a2ad]">Utas Threads Publik</p>
            <p className="text-base font-mono font-semibold text-sky-200 mt-0.5">
              {status.state.lastThreadsCount ?? 0} ditemukan
            </p>
          </div>
          <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
            <p className="text-[11px] font-mono text-[#a2a2ad]">Total Sosmed Tersimpan</p>
            <p className="text-base font-mono font-semibold text-emerald-300 mt-0.5">
              {status.state.lastSavedCount ?? 0} mention
            </p>
          </div>
        </div>
      )}

      <form aria-labelledby={headingId} onSubmit={handleSaveConfig} className="space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor={providerSelectId} className="text-xs font-mono text-[#d4d4de]">
              Penyedia Search API
            </label>
            <select
              id={providerSelectId}
              name="provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as SocialSearchProvider)}
              className="min-h-12 px-3 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              {(Object.keys(PROVIDER_LABELS) as SocialSearchProvider[]).map((key) => (
                <option key={key} value={key}>
                  {PROVIDER_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div className={`${provider === "google_cse" ? "" : "md:col-span-2"} flex flex-col gap-1.5`}>
            <label htmlFor={keyInputId} className="text-xs font-mono text-[#d4d4de]">
              API Key Search Engine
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
                  status?.configured
                    ? "Sudah tersimpan — isi hanya jika ingin mengganti key"
                    : "Tempel API key dari serper.dev / brave / Google CSE"
                }
                className="flex-1 min-h-12 px-3.5 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white placeholder:text-[#8f8f99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              />
              <button
                type="button"
                aria-pressed={showKey}
                aria-label={showKey ? "Sembunyikan Search API key" : "Tampilkan Search API key"}
                onClick={() => setShowKey((v) => !v)}
                className="min-h-12 px-3.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/12 text-[#d4d4de] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {showKey ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {provider === "google_cse" && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor={cxInputId} className="text-xs font-mono text-[#d4d4de]">
                Search Engine ID (cx)
              </label>
              <input
                id={cxInputId}
                name="searchEngineId"
                type="text"
                value={cxInput}
                onChange={(e) => setCxInput(e.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={
                  status?.hasSearchEngineId
                    ? `Tersimpan (${status.searchEngineIdMasked})`
                    : "Contoh: a1b2c3d4e5f6g7h8i"
                }
                className="min-h-12 px-3.5 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white placeholder:text-[#8f8f99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              />
            </div>
          )}
        </div>

        <p className="text-[11px] text-[#a2a2ad]">
          Menjaring utas &amp; postingan publik terindeks dari <code>threads.com</code>, <code>threads.net</code>, <code>x.com</code>, <code>tiktok.com</code>, dan <code>instagram.com</code> yang menyebut <em>&ldquo;BPN Tangsel&rdquo;</em> / <em>&ldquo;Kantah Tangsel&rdquo;</em> tanpa terblokir anti-bot, lalu langsung masuk ke <code>social_mentions</code> untuk dinilai sentimen &amp; Kaswil 1–6 oleh AI Gemini.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={busy}
            className="min-h-12 px-4 py-2.5 rounded-xl text-xs font-mono font-semibold bg-[#f4f4f6] hover:bg-white text-[#222124] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            {busy ? "Menyimpan..." : "Simpan & Cari Sekarang"}
          </button>

          {status?.source === "runtime" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleClearConfig()}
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

      {status?.state?.lastError && !feedback.text && (
        <p className="text-[11px] font-mono text-amber-300">
          Catatan Search API terakhir: {status.state.lastError}
        </p>
      )}
    </section>
  );
}
