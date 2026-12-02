"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  CheckCircle2,
  KeyRound,
  Phone,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import StardustCursor from "@/components/StardustCursor";
import SessionControls, { ClientRole } from "@/components/SessionControls";
import AccountRegistrationForm, {
  AccountRole,
  PublicAccountData,
} from "@/components/AccountRegistrationForm";

const AmbientParticleBackdrop = dynamic(
  () => import("@/components/AmbientParticleBackdrop"),
  { ssr: false }
);

const ROLE_BADGE_CLASSES: Record<AccountRole, string> = {
  admin: "border-amber-400/40 bg-amber-500/12 text-amber-200",
  operator: "border-emerald-400/35 bg-emerald-500/10 text-emerald-200",
  viewer: "border-white/20 bg-white/[0.06] text-[#c8cac8]",
};

export default function AkunManagementPage() {
  const [role, setRole] = useState<ClientRole>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [accounts, setAccounts] = useState<PublicAccountData[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");
  const [cloudEphemeralWarning, setCloudEphemeralWarning] = useState(false);

  const showToast = useCallback((type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const fetchAccounts = useCallback(async () => {
    setLoadingAccounts(true);
    try {
      const res = await fetch("/api/auth/accounts", { cache: "no-store" });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        accounts?: PublicAccountData[];
        cloudEphemeralWarning?: boolean;
        error?: string;
      };
      if (res.ok && data.success && Array.isArray(data.accounts)) {
        setAccounts(data.accounts);
        setCloudEphemeralWarning(Boolean(data.cloudEphemeralWarning));
      } else if (res.status !== 403 && data.error) {
        showToast("err", data.error);
      }
    } catch {
      showToast("err", "Gagal memuat daftar akun.");
    } finally {
      setLoadingAccounts(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((data: { authenticated?: boolean; role?: string }) => {
        if (!active) return;
        const nextRole: ClientRole =
          data?.authenticated &&
          (data.role === "admin" || data.role === "operator" || data.role === "viewer")
            ? data.role
            : null;
        setRole(nextRole);
        setSessionLoaded(true);
        if (nextRole === "admin") {
          void fetchAccounts();
        }
      })
      .catch(() => {
        if (active) setSessionLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [fetchAccounts]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (acc) =>
        acc.name.toLowerCase().includes(q) ||
        (acc.username || "").toLowerCase().includes(q) ||
        (acc.email || "").toLowerCase().includes(q) ||
        acc.phone.toLowerCase().includes(q) ||
        acc.role.toLowerCase().includes(q)
    );
  }, [accounts, searchQuery]);

  const stats = useMemo(() => {
    return {
      total: accounts.length,
      admin: accounts.filter((a) => a.role === "admin").length,
      operator: accounts.filter((a) => a.role === "operator").length,
      viewer: accounts.filter((a) => a.role === "viewer").length,
    };
  }, [accounts]);

  const handleRoleUpdate = async (acc: PublicAccountData, nextRole: AccountRole) => {
    if (acc.role === nextRole) return;
    setBusyId(acc.id);
    try {
      const res = await fetch(`/api/auth/accounts/${encodeURIComponent(acc.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        account?: PublicAccountData;
        error?: string;
      };
      if (!res.ok || !data.success || !data.account) {
        showToast("err", data.error || "Gagal mengubah role akun.");
        return;
      }
      setAccounts((prev) => prev.map((item) => (item.id === acc.id ? data.account! : item)));
      showToast("ok", `Role "${acc.name}" diubah ke ${nextRole.toUpperCase()}.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleResetPassword = async (acc: PublicAccountData) => {
    if (resetPasswordValue.trim().length < 8) {
      showToast("err", "Kata sandi baru minimal 8 karakter.");
      return;
    }
    setBusyId(acc.id);
    try {
      const res = await fetch(`/api/auth/accounts/${encodeURIComponent(acc.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: resetPasswordValue }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        showToast("err", data.error || "Gagal mengatur ulang kata sandi.");
        return;
      }
      setResetId(null);
      setResetPasswordValue("");
      showToast("ok", `Kata sandi "${acc.name}" berhasil diperbarui.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (acc: PublicAccountData) => {
    setBusyId(acc.id);
    try {
      const res = await fetch(`/api/auth/accounts/${encodeURIComponent(acc.id)}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        showToast("err", data.error || "Gagal menghapus akun.");
        return;
      }
      setAccounts((prev) => prev.filter((item) => item.id !== acc.id));
      setConfirmDeleteId(null);
      showToast("ok", `Akun "${acc.name}" berhasil dihapus.`);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#222124] text-[#f0f2f0] font-sans antialiased selection:bg-[#f0f2f0] selection:text-[#222124]">
      <StardustCursor />
      <AmbientParticleBackdrop />

      {/* Top Sticky Minimal Header */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#222124]/85 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="p-2 rounded-full border border-white/15 hover:border-white/40 bg-white/5 text-[#f0f2f0] hover:bg-white/15 transition-all flex items-center gap-1.5 text-xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline font-mono text-[11px]">COMMAND CENTER</span>
            </Link>
            <div>
              <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#8b8f8c] block">
                ATR / BPN KANTAH TANGSEL
              </span>
              <h1 className="text-sm sm:text-base font-medium tracking-tight text-[#f0f2f0]">
                Tools Daftar &amp; Manajemen Akun
              </h1>
            </div>
          </div>

          <SessionControls onRoleChange={setRole} />
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
        {toast && (
          <div
            role="status"
            className={`px-4 py-3 rounded-xl border text-xs flex items-center gap-2.5 backdrop-blur-md shadow-xl ${
              toast.type === "ok"
                ? "bg-[#29282c]/95 border-emerald-400/45 text-emerald-200"
                : "bg-[#29282c]/95 border-rose-400/45 text-rose-200"
            }`}
          >
            {toast.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {!sessionLoaded ? (
          <div className="rounded-2xl border border-white/10 bg-[#29282c]/70 p-8 text-center text-xs font-mono text-[#8b8f8c]">
            Memeriksa otorisasi sesi Admin...
          </div>
        ) : role !== "admin" ? (
          <div className="max-w-xl mx-auto rounded-2xl border border-white/15 bg-[#29282c]/85 backdrop-blur-xl p-6 sm:p-8 text-center space-y-4 shadow-2xl">
            <div className="w-12 h-12 rounded-full border border-amber-400/35 bg-amber-500/10 flex items-center justify-center mx-auto text-amber-300">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-medium text-[#f0f2f0]">
                Halaman Khusus Administrator
              </h2>
              <p className="text-xs text-[#a4a8a5] leading-relaxed">
                Panel pengelolaan daftar akun tim hanya dapat dibuka dengan role{" "}
                <strong>ADMIN</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <Link
                href="/"
                className="px-4 py-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-xs transition-colors"
              >
                Kembali ke Beranda
              </Link>
              <Link
                href="/login"
                className="px-4 py-2 rounded-full bg-[#f0f2f0] hover:bg-white text-[#222124] text-xs font-semibold transition-colors"
              >
                Halaman Login
              </Link>
            </div>
          </div>
        ) : (
          <>
            {cloudEphemeralWarning && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 backdrop-blur-xl px-4 py-3 text-amber-100 text-xs flex items-start gap-2.5 shadow-lg">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-medium">
                    Mode Penyimpanan Cloud Sementara (Vercel Serverless <code>/tmp</code>)
                  </p>
                  <p className="text-[11px] text-amber-200/85 leading-relaxed">
                    Daftar akun yang dibuat di lingkungan Vercel disimpan di filesystem sementara container (dapat ter-reset saat cold start atau deploy ulang). Untuk akses persisten lintas deploy, gunakan kata sandi role di Vercel Environment Variables atau integrasikan database eksternal.
                  </p>
                </div>
              </div>
            )}

            {/* Panduan Singkat Role untuk Serah Terima Tim */}
            <div className="rounded-2xl border border-white/10 bg-[#29282c]/70 px-4 py-3 text-xs text-[#c8cac8] flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#f4ce15]">
                Panduan Role:
              </span>
              <span>
                <strong className="text-amber-200">ADMIN</strong> = akses penuh (kelola akun &amp; token API)
              </span>
              <span>
                <strong className="text-emerald-200">OPERATOR</strong> = pantau berita, input manual, mirror FB &amp; repost
              </span>
              <span>
                <strong className="text-[#f0f2f0]">VIEWER</strong> = hanya baca dashboard &amp; unduh laporan pimpinan
              </span>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl border border-white/12 bg-[#29282c]/80 backdrop-blur-xl p-4">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                  Total Akun Terdaftar
                </span>
                <p className="text-2xl font-medium mt-1.5 text-[#f0f2f0]">{stats.total}</p>
              </div>
              <div className="rounded-2xl border border-white/12 bg-[#29282c]/80 backdrop-blur-xl p-4">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                  Operator
                </span>
                <p className="text-2xl font-medium mt-1.5 text-emerald-300">{stats.operator}</p>
              </div>
              <div className="rounded-2xl border border-white/12 bg-[#29282c]/80 backdrop-blur-xl p-4">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                  Viewer (Pimpinan)
                </span>
                <p className="text-2xl font-medium mt-1.5 text-[#d4d4d8]">{stats.viewer}</p>
              </div>
              <div className="rounded-2xl border border-white/12 bg-[#29282c]/80 backdrop-blur-xl p-4">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                  Admin
                </span>
                <p className="text-2xl font-medium mt-1.5 text-amber-300">{stats.admin}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Panel: Form Pendaftaran Akun Baru */}
              <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-[#29282c]/85 backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                  <div>
                    <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#8b8f8c] block">
                      REGISTRASI ANGGOTA TIM
                    </span>
                    <h2 className="text-base font-medium text-[#f0f2f0] mt-0.5">
                      Form Daftar Akun Baru
                    </h2>
                  </div>
                  <div className="w-9 h-9 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center text-[#f0f2f0]">
                    <UserCheck className="w-4 h-4" />
                  </div>
                </div>

                <AccountRegistrationForm
                  endpoint="/api/auth/accounts"
                  allowRoleSelect
                  variant="panel"
                  onSuccess={({ account }) => {
                    setAccounts((prev) => [account, ...prev]);
                    showToast("ok", `Akun "${account.name}" berhasil ditambahkan.`);
                  }}
                />

                <div className="pt-2 border-t border-white/10 text-[11px] text-[#8b8f8c] leading-relaxed flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>
                    Kata sandi dienkripsi dengan <code>scrypt</code> + <em>random salt</em>{" "}
                    sebelum disimpan dan langsung bisa dipakai masuk melalui halaman{" "}
                    <Link href="/login" className="text-[#f0f2f0] underline underline-offset-2">
                      /login
                    </Link>
                    .
                  </span>
                </div>
              </div>

              {/* Right Panel: Direktori Akun Terdaftar */}
              <div className="lg:col-span-7 rounded-2xl border border-white/15 bg-[#29282c]/85 backdrop-blur-xl p-5 sm:p-6 space-y-4 shadow-2xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-[#f0f2f0]" />
                    <h2 className="text-base font-medium text-[#f0f2f0]">
                      Daftar Akun Terdaftar ({filteredAccounts.length})
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1 sm:w-56">
                      <Search className="w-3.5 h-3.5 text-[#8b8f8c] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, username, HP..."
                        className="w-full rounded-full bg-[#222124] border border-white/15 pl-8 pr-3 py-1.5 text-xs text-[#f0f2f0] placeholder:text-[#8b8f8c] focus:outline-none focus:border-white/45"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={fetchAccounts}
                      disabled={loadingAccounts}
                      title="Muat ulang daftar akun"
                      className="p-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-[#f0f2f0] transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${loadingAccounts ? "animate-spin" : ""}`}
                      />
                    </button>
                  </div>
                </div>

                {loadingAccounts && accounts.length === 0 ? (
                  <div className="py-12 text-center text-xs font-mono text-[#8b8f8c]">
                    Memuat data akun...
                  </div>
                ) : filteredAccounts.length === 0 ? (
                  <div className="py-12 text-center space-y-2 border border-dashed border-white/10 rounded-xl bg-[#222124]/50 px-4">
                    <p className="text-sm text-[#c8cac8]">
                      {searchQuery.trim()
                        ? "Tidak ada akun yang cocok dengan kata kunci."
                        : "Belum ada akun terdaftar."}
                    </p>
                    <p className="text-xs text-[#8b8f8c]">
                      Isi form di sebelah kiri atau tab &ldquo;Daftar Akun&rdquo; pada halaman login
                      untuk membuat akun baru.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredAccounts.map((acc) => (
                      <div
                        key={acc.id}
                        className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-3 transition-colors hover:border-white/25"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-medium text-[#f0f2f0] truncate">
                                {acc.name}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-full border text-[10px] font-mono uppercase tracking-wider ${
                                  ROLE_BADGE_CLASSES[acc.role]
                                }`}
                              >
                                {acc.role}
                              </span>
                              <span className="text-[10px] font-mono uppercase text-[#8b8f8c]">
                                • {acc.createdBy === "admin" ? "Dibuat Admin" : "Daftar Mandiri"}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#a4a8a5]">
                              <span className="inline-flex items-center gap-1.5 font-mono">
                                <AtSign className="w-3.5 h-3.5 text-[#8b8f8c]" />
                                {acc.username || acc.email}
                              </span>
                              <span className="inline-flex items-center gap-1.5 font-mono">
                                <Phone className="w-3.5 h-3.5 text-[#8b8f8c]" />
                                {acc.phone}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <select
                              aria-label={`Ubah role untuk ${acc.name}`}
                              value={acc.role}
                              disabled={busyId === acc.id}
                              onChange={(e) =>
                                handleRoleUpdate(acc, e.target.value as AccountRole)
                              }
                              className="rounded-full border border-white/15 bg-[#29282c] px-2.5 py-1 text-[11px] font-mono uppercase text-[#f0f2f0] focus:outline-none cursor-pointer disabled:opacity-50"
                            >
                              <option value="operator">OPERATOR</option>
                              <option value="viewer">VIEWER</option>
                              <option value="admin">ADMIN</option>
                            </select>

                            <button
                              type="button"
                              onClick={() => {
                                setResetId((prev) => (prev === acc.id ? null : acc.id));
                                setResetPasswordValue("");
                              }}
                              title="Reset kata sandi"
                              className="p-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 text-[#c8cac8] hover:text-white transition-colors cursor-pointer"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>

                            {confirmDeleteId === acc.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busyId === acc.id}
                                  onClick={() => handleDelete(acc)}
                                  className="px-2.5 py-1 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-mono font-semibold uppercase cursor-pointer disabled:opacity-50"
                                >
                                  Hapus?
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === acc.id}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-full border border-white/15 text-[10px] font-mono text-[#c8cac8] hover:text-white cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === acc.id}
                                onClick={() => setConfirmDeleteId(acc.id)}
                                title={`Hapus akun ${acc.name}`}
                                className="p-1.5 rounded-full border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/25 text-rose-200 transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {resetId === acc.id && (
                          <div className="pt-2.5 border-t border-white/10 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <input
                              type="password"
                              value={resetPasswordValue}
                              onChange={(e) => setResetPasswordValue(e.target.value)}
                              placeholder="Masukkan kata sandi baru (min. 8 karakter)..."
                              className="flex-1 rounded-full bg-[#29282c] border border-white/15 px-3.5 py-1.5 text-xs text-[#f0f2f0] placeholder:text-[#8b8f8c] focus:outline-none focus:border-white/45"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={busyId === acc.id || resetPasswordValue.trim().length < 8}
                                onClick={() => handleResetPassword(acc)}
                                className="px-3.5 py-1.5 rounded-full bg-[#f0f2f0] hover:bg-white text-[#222124] text-[11px] font-mono font-semibold uppercase cursor-pointer disabled:opacity-45"
                              >
                                Simpan Sandi
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetId(null);
                                  setResetPasswordValue("");
                                }}
                                className="px-3 py-1.5 rounded-full border border-white/15 text-[11px] font-mono text-[#a4a8a5] hover:text-white cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
