"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import type { SocialSearchProvider, SocialSearchStatusPayload, SocialWebSearchRunResult } from "@/lib/social-web-search";
import { formatDmyDateTime } from "@/lib/wib-time";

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
  serper: "Serper.dev (Google Search, 2.500 gratis tanpa kartu)",
};

export default function SocialWebSearchCard({ onSynced }: SocialWebSearchCardProps) {
  const headingId = useId();
  const providerSelectId = useId();
  const keyInputId = useId();

  const [status, setStatus] = useState<SocialSearchStatusPayload | null>(null);
  const [provider, setProvider] = useState<SocialSearchProvider>("serper");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [creditInput, setCreditInput] = useState("");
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
        }),
      });
      const data = (await res.json().catch(() => null)) as SocialSearchApiResponse | null;
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "Gagal menyimpan Search API." });
        return;
      }
      if (data.status) setStatus(data.status);
      setApiKeyInput("");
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

  async function handleSetCreditBalance() {
    const parsed = Number(creditInput.trim());
    if (!Number.isFinite(parsed) || parsed < 0) {
      setFeedback({ ok: false, text: "Masukkan angka sisa kredit Serper yang valid." });
      return;
    }
    setBusy(true);
    setFeedback({ ok: true, text: "" });
    try {
      const res = await fetch("/api/social-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_credit_balance", remaining: Math.round(parsed) }),
      });
      const data = (await res.json().catch(() => null)) as SocialSearchApiResponse | null;
      if (data?.status) setStatus(data.status);
      if (!res.ok || !data?.success) {
        setFeedback({ ok: false, text: data?.error || "Gagal menyimpan saldo awal Serper." });
        return;
      }
      setCreditInput("");
      setFeedback({ ok: true, text: data.message || "Saldo awal Serper diperbarui." });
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
            API Utama Serper.dev (Mention Publik 6 Medsos &amp; Google Review ★1)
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

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://serper.dev/dashboard"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] hover:text-white"
          >
            <span>Dashboard Serper</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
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

      {status && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
              <p className="text-[11px] font-mono text-[#a2a2ad]">Estimasi Sisa Kredit</p>
              <p
                className={`text-base font-mono font-semibold mt-0.5 ${
                  status.usage?.estimatedRemaining !== undefined &&
                  status.usage.estimatedRemaining < 200
                    ? "text-amber-300"
                    : "text-emerald-300"
                }`}
              >
                {status.usage?.estimatedRemaining !== undefined
                  ? status.usage.estimatedRemaining.toLocaleString("id-ID")
                  : "Belum diset"}
              </p>
            </div>
            <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
              <p className="text-[11px] font-mono text-[#a2a2ad]">Terpakai Hari Ini</p>
              <p className="text-base font-mono font-semibold text-white mt-0.5">
                {status.usage?.dayUsed ?? 0} kredit
              </p>
            </div>
            <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
              <p className="text-[11px] font-mono text-[#a2a2ad]">Terpakai Bulan Ini</p>
              <p className="text-base font-mono font-semibold text-sky-200 mt-0.5">
                {status.usage?.monthUsed ?? 0} kredit
              </p>
            </div>
            <div className="rounded-xl p-3 bg-[#222124]/80 border border-white/10">
              <p className="text-[11px] font-mono text-[#a2a2ad]">Terakhir Dipindai</p>
              <p className="text-xs font-mono text-white mt-1">
                {status.state?.lastRunAt
                  ? `${formatDmyDateTime(status.state.lastRunAt)} WIB`
                  : "Belum pernah"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 bg-[#222124]/60 border border-white/10 text-[11px] font-mono text-[#a2a2ad]">
            <span>
              Total tercatat sejak tracker aktif:{" "}
              <strong className="text-white">{status.usage?.totalUsed ?? 0}</strong> kredit
              {status.state?.lastRunAt
                ? ` · Scan terakhir: ${status.state.lastSavedCount ?? 0} mention (${status.state.lastThreadsCount ?? 0} Threads)`
                : ""}
            </span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                inputMode="numeric"
                value={creditInput}
                onChange={(e) => setCreditInput(e.target.value)}
                placeholder="Saldo resmi"
                aria-label="Sinkronkan sisa kredit Serper"
                className="w-36 px-2.5 py-1 rounded-lg bg-[#29282c] border border-white/20 text-[11px] text-white placeholder:text-[#9898a2]"
              />
              <button
                type="button"
                disabled={busy || !creditInput.trim()}
                onClick={() => void handleSetCreditBalance()}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-white cursor-pointer disabled:opacity-45"
              >
                Set Saldo
              </button>
            </div>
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

          <div className="md:col-span-2 flex flex-col gap-1.5">
            <label htmlFor={keyInputId} className="text-xs font-mono text-[#d4d4de]">
              API Key Serper.dev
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
                    ? "Sudah tersimpan (isi hanya jika ingin mengganti key)"
                    : "Tempel API key dari serper.dev"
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
        </div>

        <p className="text-[11px] text-[#a2a2ad]">
          <strong>1 API key Serper.dev</strong> dipakai bersama untuk menarik mention publik dari <code>threads.com</code>, <code>instagram.com</code>, <code>youtube.com</code>, <code>facebook.com</code>, <code>tiktok.com</code>, dan <code>x.com</code> sekaligus <strong>Google Review ★1</strong> (cooldown 12 jam / 2× sehari agar hemat kuota gratis 2.500 kredit). Sentimen AI Gemini di bawah bersifat opsional.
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
