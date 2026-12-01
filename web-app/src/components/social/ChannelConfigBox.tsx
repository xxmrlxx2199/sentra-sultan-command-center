"use client";

import React, { useState } from "react";
import { Eye, EyeOff, KeyRound, RefreshCw } from "lucide-react";
import type { LiveChannelState } from "@/app/api/social-other/route";

interface ChannelConfigBoxProps {
  target: "facebook" | "threads";
  facebook: LiveChannelState | null;
  threads: LiveChannelState | null;
  serverlessEnvironment: boolean;
  onRefresh: () => void;
  onClose: () => void;
}

export default function ChannelConfigBox({
  target,
  facebook,
  threads,
  serverlessEnvironment,
  onRefresh,
  onClose,
}: ChannelConfigBoxProps) {
  const initialFbUrl =
    facebook?.profileUrl && facebook.profileUrl !== "https://www.facebook.com/"
      ? facebook.profileUrl
      : "";

  const [threadsTokenInput, setThreadsTokenInput] = useState("");
  const [showThreadsToken, setShowThreadsToken] = useState(false);
  const [fbTokenInput, setFbTokenInput] = useState("");
  const [fbPageIdInput, setFbPageIdInput] = useState("");
  const [fbProfileUrlInput, setFbProfileUrlInput] = useState(initialFbUrl);
  const [showFbToken, setShowFbToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSaveToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const token = target === "threads" ? threadsTokenInput.trim() : fbTokenInput.trim();
    if (!token) return;

    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          target === "threads"
            ? { action: "save_threads_token", token }
            : { action: "save_fb_token", token, pageId: fbPageIdInput.trim() || undefined }
        ),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.success) {
        setFeedback({ type: "err", text: json.error || "Gagal memverifikasi token." });
        return;
      }
      if (target === "threads") setThreadsTokenInput("");
      else setFbTokenInput("");
      setFeedback({ type: "ok", text: json.message || "Token terhubung." });
      onRefresh();
    } catch {
      setFeedback({ type: "err", text: "Koneksi ke /api/social-other gagal." });
    } finally {
      setBusy(false);
    }
  };

  const handleClearToken = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: target === "threads" ? "clear_threads_token" : "clear_fb_token",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };
      if (res.ok && json.success) {
        setFeedback({ type: "ok", text: json.message || "Token runtime dihapus." });
        onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshThreads = async () => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refresh_threads_token" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.success) {
        setFeedback({
          type: "err",
          text: json.error || "Gagal memperpanjang masa aktif token Threads.",
        });
        return;
      }
      setFeedback({
        type: "ok",
        text: json.message || "Masa aktif token Threads diperpanjang +60 hari.",
      });
      onRefresh();
    } catch {
      setFeedback({ type: "err", text: "Koneksi ke /api/social-other gagal." });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFbProfileUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_fb_profile_url",
          profileUrl: fbProfileUrlInput.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.success) {
        setFeedback({
          type: "err",
          text: json.error || "Gagal menyimpan link profil Facebook.",
        });
        return;
      }
      setFeedback({ type: "ok", text: json.message || "Link profil Facebook tersimpan." });
      onRefresh();
    } catch {
      setFeedback({ type: "err", text: "Koneksi ke /api/social-other gagal." });
    } finally {
      setBusy(false);
    }
  };

  const showSecret = target === "threads" ? showThreadsToken : showFbToken;
  const runtimeOverride =
    target === "threads" ? threads?.runtimeOverrideActive : facebook?.runtimeOverrideActive;

  return (
    <div className="rounded-xl p-4 sm:p-5 border border-white/15 bg-[#222124]/90 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-white flex items-center gap-2">
          <KeyRound className="w-3.5 h-3.5 text-cyan-300" />
          {target === "threads"
            ? "Hubungkan Threads API (@kantahtangsel)"
            : "Konfigurasi Facebook (Profil Aktif & Opsional Page API)"}
        </span>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-[#9898a2] hover:text-white cursor-pointer"
        >
          Tutup
        </button>
      </div>

      <p className="text-[11px] text-[#b8b8c0] leading-relaxed">
        {target === "threads"
          ? "Di Meta App Command Center Humas Tangsel, buka Use cases -> Access the Threads API -> Generate token untuk akun @kantahtangsel, lalu tempel di bawah. Token User Threads berlaku 60 hari dan diperpanjang +60 hari secara otomatis setiap 15 hari (Data Access tetap mengikuti aturan Meta 90 hari)."
          : "Jika status Facebook menampilkan PERLU TOKEN (atau Data Access ~90 hari habis), buat token baru di Meta Business Suite (Users -> System Users -> Generate Token) atau Graph API Explorer untuk app Command Center Humas Tangsel dengan izin pages_show_list, pages_read_engagement, dan pages_manage_posts, lalu tempel di bawah."}
      </p>

      {target === "facebook" && (
        <form
          onSubmit={(e) => void handleSaveFbProfileUrl(e)}
          className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pb-2 border-b border-white/10"
        >
          <input
            type="url"
            value={fbProfileUrlInput}
            onChange={(e) => setFbProfileUrlInput(e.target.value)}
            placeholder="URL Profil Facebook aktif (mis. https://www.facebook.com/...)"
            className="lg:col-span-9 px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white font-mono outline-none"
          />
          <button
            type="submit"
            disabled={busy}
            className="lg:col-span-3 px-4 py-2 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/35 text-blue-100 text-xs font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            {busy ? "Menyimpan..." : "Simpan Link Profil"}
          </button>
        </form>
      )}

      <form onSubmit={(e) => void handleSaveToken(e)} className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
        <div className={`${target === "facebook" ? "lg:col-span-6" : "lg:col-span-9"} relative`}>
          <input
            type={showSecret ? "text" : "password"}
            value={target === "threads" ? threadsTokenInput : fbTokenInput}
            onChange={(e) =>
              target === "threads"
                ? setThreadsTokenInput(e.target.value)
                : setFbTokenInput(e.target.value)
            }
            placeholder={
              target === "threads" ? "Tempel THREADS_ACCESS_TOKEN..." : "Tempel FB_PAGE_ACCESS_TOKEN..."
            }
            className="w-full px-3.5 py-2 pr-10 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white font-mono outline-none"
          />
          <button
            type="button"
            onClick={() =>
              target === "threads" ? setShowThreadsToken((v) => !v) : setShowFbToken((v) => !v)
            }
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8f8f99] hover:text-white cursor-pointer"
          >
            {showSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          </button>
        </div>

        {target === "facebook" && (
          <input
            type="text"
            value={fbPageIdInput}
            onChange={(e) => setFbPageIdInput(e.target.value)}
            placeholder="Page ID (opsional)"
            className="lg:col-span-3 px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white font-mono outline-none"
          />
        )}

        <button
          type="submit"
          disabled={busy}
          className="lg:col-span-3 px-4 py-2 rounded-xl bg-[#f4f4f6] hover:bg-white text-[#222124] text-xs font-semibold cursor-pointer disabled:opacity-45 whitespace-nowrap"
        >
          {busy ? "Memverifikasi..." : "Verifikasi & Simpan"}
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-4">
        {target === "threads" && threads?.status === "connected" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRefreshThreads()}
            className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300 hover:text-emerald-200 underline cursor-pointer disabled:opacity-45"
          >
            <RefreshCw className={`w-3 h-3 ${busy ? "animate-spin" : ""}`} />
            Perpanjang +60 Hari
          </button>
        )}

        {runtimeOverride && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleClearToken()}
            className="text-[11px] font-mono text-amber-300 hover:text-amber-200 underline cursor-pointer disabled:opacity-45"
          >
            Hapus Token Runtime
          </button>
        )}
      </div>

      {serverlessEnvironment && (
        <p className="text-[11px] font-mono text-[#8f8f99]">
          Catatan Vercel: Simpan juga token di Vercel Environment Variables agar persisten.
        </p>
      )}

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs ${
            feedback.type === "ok"
              ? "bg-emerald-500/12 border-emerald-400/40 text-emerald-200"
              : "bg-rose-500/12 border-rose-400/40 text-rose-200"
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
