"use client";

import React, { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ShieldCheck, AlertTriangle, ArrowRight } from "lucide-react";
import { sanitizeInternalRedirect } from "@/lib/url-safety";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeInternalRedirect(searchParams.get("next"));
  const errorParam = searchParams.get("error");

  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(
    errorParam === "forbidden"
      ? "Akses ditolak: modul J.A.R.V.I.S. hanya dapat diakses oleh role Admin."
      : ""
  );
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; configured?: boolean }) => {
        if (!active) return;
        setServerConfigured(Boolean(data?.configured));
        if (data?.authenticated) {
          router.replace(nextPath);
        }
      })
      .catch(() => {
        if (active) setServerConfigured(null);
      });
    return () => {
      active = false;
    };
  }, [nextPath, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || loading) return;
    setLoading(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Gagal masuk. Periksa kata sandi akses.");
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMsg("Gagal terhubung ke server autentikasi.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#29282c]/90 backdrop-blur-xl p-6 sm:p-8 shadow-2xl space-y-6">
      <div className="flex items-center gap-3.5 pb-4 border-b border-white/10">
        <div className="relative w-11 h-11 rounded-full overflow-hidden border border-white/20 bg-white/5 shrink-0">
          <Image
            src="/logo-badge-only.png"
            alt="Logo Command Center"
            fill
            className="object-contain p-1"
            priority
          />
        </div>
        <div>
          <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#8b8f8c] block">
            ATR / BPN KANTAH TANGSEL
          </span>
          <h1 className="text-base font-medium tracking-tight text-[#f0f2f0]">
            Akses Command Center Humas
          </h1>
        </div>
      </div>

      {serverConfigured === false && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-amber-200 text-xs flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium">Konfigurasi Autentikasi Belum Lengkap</p>
            <p className="text-[11px] text-amber-200/80 leading-relaxed">
              Setel variabel <code>AUTH_SESSION_SECRET</code> dan{" "}
              <code>COMMAND_CENTER_ADMIN_PASSWORD</code> di Environment Variables
              Vercel atau <code>.env.local</code>.
            </p>
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-400/35 text-rose-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="access-password"
            className="block text-xs font-mono uppercase tracking-wider text-[#b8b8c2] mb-2"
          >
            Kata Sandi Akses (Admin / Operator / Pimpinan)
          </label>
          <div className="relative">
            <Lock className="w-4 h-4 text-[#8b8f8c] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="access-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi akses..."
              className="w-full bg-[#222124] border border-white/15 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-[#71717a] focus:outline-none focus:border-white/45 transition-colors"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || !password.trim()}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#f0f2f0] hover:bg-white text-[#222124] text-sm font-semibold transition-all cursor-pointer disabled:opacity-50"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>{loading ? "Memverifikasi..." : "Masuk ke Command Center"}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>

      <div className="pt-3 border-t border-white/10 text-[11px] font-mono text-[#8b8f8c] flex items-center justify-between">
        <span>SESI TERENKRIPSI HMAC-SHA256</span>
        <span>8 JAM TTL</span>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-screen bg-[#222124] text-[#f0f2f0] flex items-center justify-center p-4">
      <Suspense
        fallback={
          <div className="text-xs font-mono text-[#8b8f8c]">Memuat gerbang keamanan...</div>
        }
      >
        <LoginFormInner />
      </Suspense>
    </main>
  );
}
