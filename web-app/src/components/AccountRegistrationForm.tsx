"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Phone,
  Shield,
  User,
  UserPlus,
} from "lucide-react";

export type AccountRole = "admin" | "operator" | "viewer";

export interface PublicAccountData {
  id: string;
  name: string;
  username: string;
  email: string;
  phone: string;
  role: AccountRole;
  createdBy: "self-register" | "admin";
  createdAt: string;
  updatedAt: string;
}

interface AccountRegistrationFormProps {
  endpoint: "/api/auth/register" | "/api/auth/accounts";
  allowRoleSelect?: boolean;
  requireInviteCode?: boolean;
  variant?: "floating" | "panel";
  submitLabel?: string;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess?: (result: { account: PublicAccountData; rawPassword: string }) => void;
}

export default function AccountRegistrationForm({
  endpoint,
  allowRoleSelect = false,
  requireInviteCode = false,
  variant = "floating",
  submitLabel,
  onSubmittingChange,
  onSuccess,
}: AccountRegistrationFormProps) {
  const [nama, setNama] = useState("");
  const [username, setUsername] = useState("");
  const [noHp, setNoHp] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [role, setRole] = useState<AccountRole>("operator");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const isFloating = variant === "floating";

  const setBusy = (next: boolean) => {
    setSubmitting(next);
    onSubmittingChange?.(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg("");
    setSuccessMsg("");
    setBusy(true);

    try {
      const rawPassword = password;
      const payload: Record<string, string> = {
        nama: nama.trim(),
        username: username.trim().toLowerCase().replace(/^@+/, ""),
        noHp: noHp.trim(),
        password: rawPassword,
      };
      if (requireInviteCode) {
        payload.inviteCode = inviteCode.trim();
      }
      if (allowRoleSelect) {
        payload.role = role;
      }

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        account?: PublicAccountData;
      };

      if (!res.ok || !data.success || !data.account) {
        setErrorMsg(data.error || "Gagal mendaftarkan akun. Periksa kembali isian form.");
        return;
      }

      setNama("");
      setUsername("");
      setNoHp("");
      setPassword("");
      setInviteCode("");
      setRole("operator");
      setSuccessMsg(`Akun "${data.account.name}" berhasil didaftarkan.`);
      onSuccess?.({ account: data.account, rawPassword });
    } catch {
      setErrorMsg("Gagal terhubung ke server pendaftaran akun.");
    } finally {
      setBusy(false);
    }
  };

  const fieldShell = isFloating
    ? "flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] focus-within:border-white/55 focus-within:bg-white/[0.08] px-3 py-1.5 transition-colors"
    : "flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#222124] focus-within:border-white/50 px-3.5 py-2.5 transition-colors";

  const inputBase =
    "w-full min-w-0 bg-transparent text-sm text-[#f0f2f0] placeholder:text-[#8b8f8c] focus:outline-none select-text";

  return (
    <form
      onSubmit={handleSubmit}
      className={
        isFloating
          ? "rounded-3xl border border-white/20 bg-[#222124]/86 backdrop-blur-2xl p-3.5 sm:p-4 shadow-[0_24px_80px_rgba(0,0,0,0.68)] space-y-2.5"
          : "space-y-4"
      }
    >
      {errorMsg && (
        <div
          role="alert"
          className="px-3.5 py-2 rounded-2xl bg-rose-500/12 border border-rose-400/40 text-rose-200 text-xs flex items-center gap-2 select-text"
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && !isFloating && (
        <div className="px-3.5 py-2 rounded-xl bg-emerald-500/12 border border-emerald-400/40 text-emerald-200 text-xs flex items-center gap-2 select-text">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      <div className={isFloating ? "grid grid-cols-1 sm:grid-cols-2 gap-2" : "space-y-3.5"}>
        <div>
          <label
            htmlFor={`reg-nama-${variant}`}
            className={
              isFloating
                ? "sr-only"
                : "block text-[11px] font-mono uppercase tracking-[0.16em] text-[#a4a8a5] mb-1.5"
            }
          >
            Nama Lengkap
          </label>
          <div className={fieldShell}>
            <User className="w-3.5 h-3.5 text-[#8b8f8c] shrink-0" />
            <input
              id={`reg-nama-${variant}`}
              name="nama"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Nama lengkap..."
              className={inputBase}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`reg-username-${variant}`}
            className={
              isFloating
                ? "sr-only"
                : "block text-[11px] font-mono uppercase tracking-[0.16em] text-[#a4a8a5] mb-1.5"
            }
          >
            Username
          </label>
          <div className={fieldShell}>
            <AtSign className="w-3.5 h-3.5 text-[#8b8f8c] shrink-0" />
            <input
              id={`reg-username-${variant}`}
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              minLength={3}
              maxLength={40}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username (cth: budi.humas)..."
              className={inputBase}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`reg-phone-${variant}`}
            className={
              isFloating
                ? "sr-only"
                : "block text-[11px] font-mono uppercase tracking-[0.16em] text-[#a4a8a5] mb-1.5"
            }
          >
            No HP
          </label>
          <div className={fieldShell}>
            <Phone className="w-3.5 h-3.5 text-[#8b8f8c] shrink-0" />
            <input
              id={`reg-phone-${variant}`}
              name="noHp"
              type="tel"
              required
              maxLength={24}
              value={noHp}
              onChange={(e) => setNoHp(e.target.value)}
              placeholder="No HP (0812...)"
              className={inputBase}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`reg-password-${variant}`}
            className={
              isFloating
                ? "sr-only"
                : "block text-[11px] font-mono uppercase tracking-[0.16em] text-[#a4a8a5] mb-1.5"
            }
          >
            Kata Sandi
          </label>
          <div className={fieldShell}>
            <Lock className="w-3.5 h-3.5 text-[#8b8f8c] shrink-0" />
            <input
              id={`reg-password-${variant}`}
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min. 8)"
              className={inputBase}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              className="p-1 rounded-full text-[#8b8f8c] hover:text-[#f0f2f0] transition-colors cursor-pointer shrink-0"
            >
              {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {requireInviteCode && (
        <div>
          <label
            htmlFor={`reg-invite-${variant}`}
            className={
              isFloating
                ? "sr-only"
                : "block text-[11px] font-mono uppercase tracking-[0.16em] text-[#a4a8a5] mb-1.5"
            }
          >
            Kode Undangan Tim
          </label>
          <div className={fieldShell}>
            <KeyRound className="w-3.5 h-3.5 text-[#8b8f8c] shrink-0" />
            <input
              id={`reg-invite-${variant}`}
              name="inviteCode"
              type="password"
              autoComplete="off"
              required
              minLength={8}
              maxLength={128}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Kode Undangan Tim (min. 8 karakter)"
              className={inputBase}
            />
          </div>
        </div>
      )}

      {allowRoleSelect && (
        <div>
          <label
            htmlFor={`reg-role-${variant}`}
            className="block text-[11px] font-mono uppercase tracking-[0.16em] text-[#a4a8a5] mb-1.5"
          >
            Role Akses Akun
          </label>
          <div className={fieldShell}>
            <Shield className="w-3.5 h-3.5 text-[#8b8f8c] shrink-0" />
            <select
              id={`reg-role-${variant}`}
              value={role}
              onChange={(e) => setRole(e.target.value as AccountRole)}
              className="w-full bg-[#222124] text-sm text-[#f0f2f0] focus:outline-none cursor-pointer"
            >
              <option value="operator">Operator (Input &amp; Update Radar)</option>
              <option value="viewer">Viewer (Pimpinan • Baca Saja)</option>
              <option value="admin">Admin (Kendali Penuh &amp; Kelola Akun)</option>
            </select>
          </div>
        </div>
      )}

      <button
        type="submit"
        disabled={
          submitting ||
          !nama.trim() ||
          username.trim().length < 3 ||
          !noHp.trim() ||
          password.trim().length < 8 ||
          (requireInviteCode && inviteCode.trim().length < 8)
        }
        className={
          isFloating
            ? "w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-full bg-[#f0f2f0] hover:bg-white text-[#222124] text-[11px] font-mono font-semibold tracking-[0.14em] uppercase transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            : "w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-xl bg-[#f0f2f0] hover:bg-white text-[#222124] text-xs font-mono font-semibold tracking-[0.12em] uppercase transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        }
      >
        <UserPlus className="w-3.5 h-3.5" />
        <span>
          {submitting
            ? "Menyimpan..."
            : submitLabel || (allowRoleSelect ? "Daftarkan Akun" : "Buat Akun & Aktifkan")}
        </span>
        <ArrowRight className="w-3.5 h-3.5" />
      </button>
    </form>
  );
}
