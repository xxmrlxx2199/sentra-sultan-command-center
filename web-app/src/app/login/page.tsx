"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Lock,
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  Mail,
  LogIn,
  UserPlus,
} from "lucide-react";
import StardustCursor from "@/components/StardustCursor";
import AccountRegistrationForm, {
  PublicAccountData,
} from "@/components/AccountRegistrationForm";
import { prepareWelcomeAudioContext } from "@/components/WelcomeHologramOverlay";
import { sanitizeInternalRedirect } from "@/lib/url-safety";

const IngrassiaParticleUniverse = dynamic(
  () => import("@/components/IngrassiaParticleUniverse"),
  { ssr: false }
);

const WelcomeHologramOverlay = dynamic(
  () => import("@/components/WelcomeHologramOverlay"),
  { ssr: false }
);

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeInternalRedirect(searchParams.get("next"));
  const errorParam = searchParams.get("error");
  const initialMode = searchParams.get("mode") === "register" ? "register" : "login";

  const scrollProgressRef = useRef(0);
  const introProgressRef = useRef(0);
  const [introReady, setIntroReady] = useState(false);

  const [authMode, setAuthMode] = useState<"login" | "register">(initialMode);
  const [useEmailField, setUseEmailField] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [registerBusy, setRegisterBusy] = useState(false);
  const [welcomeUser, setWelcomeUser] = useState<{
    nickname: string;
    roleLabel: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState(
    errorParam === "forbidden"
      ? "Akses ditolak: halaman ini hanya dapat diakses oleh role Admin."
      : ""
  );
  const [successMsg, setSuccessMsg] = useState("");
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);
  const [selfRegisterEnabled, setSelfRegisterEnabled] = useState<boolean>(false);

  // Smooth monochrome particle emblem condensation on mount
  useEffect(() => {
    scrollProgressRef.current = 0;
    const t0 = performance.now();
    const duration = 900;
    let rafId = 0;
    let revealed = false;

    const tick = (now: number) => {
      const raw = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - raw, 3);
      introProgressRef.current = eased;

      if (!revealed && raw >= 0.16) {
        revealed = true;
        setIntroReady(true);
      }

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    let active = true;
    const syncSession = () => {
      fetch("/api/auth/session", { cache: "no-store" })
        .then((res) => res.json())
        .then(
          (data: {
            authenticated?: boolean;
            configured?: boolean;
            selfRegisterEnabled?: boolean;
          }) => {
            if (!active) return;
            setServerConfigured(Boolean(data?.configured));
            setSelfRegisterEnabled(Boolean(data?.selfRegisterEnabled));
            if (data?.authenticated) {
              window.location.replace(nextPath);
            } else {
              setWelcomeUser(null);
              setLoading(false);
            }
          }
        )
        .catch(() => {
          if (active) setServerConfigured(null);
        });
    };

    syncSession();
    const onPageShow = () => syncSession();
    window.addEventListener("pageshow", onPageShow);
    return () => {
      active = false;
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [nextPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim() || loading) return;
    if (useEmailField && !loginEmail.trim()) {
      setErrorMsg("Email akun wajib diisi saat masuk menggunakan akun tim.");
      return;
    }
    prepareWelcomeAudioContext();
    setLoading(true);
    setErrorMsg("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          ...(useEmailField && loginEmail.trim() ? { email: loginEmail.trim() } : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        role?: string;
        displayName?: string;
        user?: { name?: string | null } | null;
      };
      if (!res.ok || !data.success) {
        setErrorMsg(data.error || "Gagal masuk. Periksa kata sandi akses.");
        setLoading(false);
        return;
      }

      const fallbackRole =
        data.role === "admin"
          ? "Admin"
          : data.role === "operator"
          ? "Operator"
          : "Pimpinan";
      const nickname = data.displayName || data.user?.name || fallbackRole;
      const roleLabel =
        data.role === "admin"
          ? "ADMINISTRATOR"
          : data.role === "operator"
          ? "OPERATOR HUMAS"
          : "PIMPINAN";

      try {
        sessionStorage.setItem("kantah_intro_seen", "1");
        sessionStorage.setItem("kantah_welcome_seamless", String(Date.now()));
      } catch {
        // Ignore storage errors in restricted contexts
      }

      router.prefetch(nextPath);
      setWelcomeUser({ nickname, roleLabel });
    } catch {
      setErrorMsg("Gagal terhubung ke server autentikasi.");
      setLoading(false);
    }
  };

  const handleRegistrationSuccess = ({
    account,
    rawPassword,
  }: {
    account: PublicAccountData;
    rawPassword: string;
  }) => {
    setAuthMode("login");
    setErrorMsg("");
    setUseEmailField(true);
    setLoginEmail(account.email);
    setPassword(rawPassword);
    setSuccessMsg(
      `Akun "${account.name}" (${account.role.toUpperCase()}) aktif! Klik Masuk untuk mengakses sistem.`
    );
  };

  return (
    <div className="relative h-screen w-full overflow-hidden bg-[#222124] text-[#f0f2f0] font-sans antialiased selection:bg-[#f0f2f0] selection:text-[#222124]">
      <StardustCursor />

      {welcomeUser && (
        <WelcomeHologramOverlay
          nickname={welcomeUser.nickname}
          roleLabel={welcomeUser.roleLabel}
          onComplete={() => {
            window.location.replace(nextPath);
          }}
        />
      )}

      {/* Persistent Monochrome 22,000-Particle Emblem Canvas */}
      {!welcomeUser && (
        <IngrassiaParticleUniverse
          scrollProgressRef={scrollProgressRef}
          introProgressRef={introProgressRef}
          isLauncherOpen={loading || registerBusy}
        />
      )}

      {/* Minimal Top Hairline Header matching Home Intro */}
      <header className="fixed top-0 inset-x-0 z-40 px-4 sm:px-10 md:px-14 py-4 sm:py-6 flex items-center justify-between gap-4 pointer-events-none">
        <div className="flex items-center gap-3 shrink-0">
          <div className="relative w-8 h-8 rounded-full border border-white/15 bg-white/5 overflow-hidden shrink-0">
            <Image
              src="/logo-atrbpn.png"
              alt="ATR/BPN"
              fill
              className="object-contain p-0.5"
              priority
            />
          </div>
          <div className="flex flex-col">
            <span className="text-[11px] font-medium tracking-[0.18em] uppercase text-[#f0f2f0] whitespace-nowrap">
              KANTAH TANGSEL
            </span>
            <span className="hidden sm:block text-[10px] font-mono text-[#8b8f8c] whitespace-nowrap">
              ATR / BPN REPUBLIK INDONESIA
            </span>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 text-[10px] font-mono tracking-[0.16em] uppercase px-3.5 py-1.5 rounded-full border border-white/15 bg-white/5 text-[#b8b8c2] backdrop-blur-md whitespace-nowrap">
          <span className="w-1.5 h-1.5 rounded-full bg-[#f0f2f0] animate-pulse" />
          <span className="hidden sm:inline">GERBANG KEAMANAN •</span>
          <span>HMAC-SHA256</span>
        </div>
      </header>

      {/* Main Single-Viewport Particle Stage */}
      <section className="relative z-20 h-screen w-full flex flex-col justify-between px-4 sm:px-12 md:px-16 pt-20 sm:pt-24 pb-5 sm:pb-6 select-none pointer-events-none">
        <div />

        {/* Flanked Minimal Editorial Identity framing the centered 3D Particle Emblem */}
        <div
          className={`w-full max-w-[92vw] mx-auto flex flex-col md:flex-row items-center justify-between gap-2 sm:gap-4 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            introReady
              ? "opacity-100 blur-0 translate-y-0"
              : "opacity-0 blur-[10px] translate-y-3"
          }`}
        >
          <div className="text-center md:text-left shrink-0 rounded-2xl bg-[#222124]/70 md:bg-transparent backdrop-blur-sm md:backdrop-blur-none px-4 py-1.5 md:p-0 [text-shadow:0_2px_18px_rgba(34,33,36,0.95)]">
            <h1 className="text-base sm:text-lg md:text-xl font-medium tracking-[0.04em] uppercase text-[#f0f2f0] md:whitespace-nowrap">
              Command Center
            </h1>
            <p className="text-xs font-mono text-[#b8bcc4] mt-1 tracking-wider whitespace-nowrap">
              HUMAS KANTAH TANGSEL
            </p>
          </div>

          {/* Open Sanctuary Zone for the 3D Monochrome Particle Emblem Sculpture */}
          <div
            aria-hidden="true"
            className={
              authMode === "register"
                ? "hidden md:block w-52 h-32 lg:w-64 lg:h-40 shrink-0"
                : "w-24 h-24 sm:w-44 sm:h-40 md:w-64 md:h-52 shrink-0"
            }
          />

          <div className="text-center md:text-right shrink-0 rounded-2xl bg-[#222124]/70 md:bg-transparent backdrop-blur-sm md:backdrop-blur-none px-4 py-1.5 md:p-0 [text-shadow:0_2px_18px_rgba(34,33,36,0.95)]">
            <p className="text-base sm:text-lg md:text-xl font-normal tracking-tight text-[#f0f2f0] md:whitespace-nowrap">
              {authMode === "register" ? "Daftar Akun Baru" : "Portal Autentikasi"}
            </p>
            <p className="text-xs font-mono text-[#b8bcc4] mt-1 tracking-wider whitespace-nowrap">
              {authMode === "register"
                ? "NAMA • EMAIL • NO HP • SANDI"
                : "ADMIN / OPERATOR / PIMPINAN"}
            </p>
          </div>
        </div>

        {/* Lower Floating Frosted Bubble Auth / Register Controls + Signature Strip */}
        <div className="w-full flex flex-col items-center gap-4 sm:gap-5 pointer-events-auto">
          <div
            className={`w-full max-w-lg mx-auto space-y-2.5 transition-all duration-700 delay-100 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              introReady ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4"
            }`}
          >
            {/* Segmented Mode Switcher (tampil hanya bila Daftar Akun aktif agar tidak ada tombol Masuk ganda) */}
            {(selfRegisterEnabled || authMode === "register") && (
              <div className="flex justify-center">
                <div className="inline-flex items-center p-1 rounded-full border border-white/15 bg-[#222124]/82 backdrop-blur-xl shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("login");
                      setErrorMsg("");
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-mono tracking-[0.14em] uppercase transition-all cursor-pointer ${
                      authMode === "login"
                        ? "bg-[#f0f2f0] text-[#222124] font-semibold shadow"
                        : "text-[#b8bcc4] hover:text-[#f0f2f0]"
                    }`}
                  >
                    <LogIn className="w-3 h-3" />
                    <span>Masuk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode("register");
                      setErrorMsg("");
                      setSuccessMsg("");
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[11px] font-mono tracking-[0.14em] uppercase transition-all cursor-pointer ${
                      authMode === "register"
                        ? "bg-[#f0f2f0] text-[#222124] font-semibold shadow"
                        : "text-[#b8bcc4] hover:text-[#f0f2f0]"
                    }`}
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>Daftar Akun</span>
                  </button>
                </div>
              </div>
            )}

            {serverConfigured === false && (
              <div className="px-4 py-2.5 rounded-2xl bg-[#29282d]/88 border border-amber-400/35 backdrop-blur-xl text-amber-200 text-xs flex items-start gap-2.5 shadow-lg">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                <div className="space-y-0.5 select-text">
                  <p className="font-medium">Konfigurasi Autentikasi Belum Lengkap</p>
                  <p className="text-[11px] text-amber-200/80 leading-relaxed">
                    Setel variabel <code>AUTH_SESSION_SECRET</code> dan{" "}
                    <code>COMMAND_CENTER_ADMIN_PASSWORD</code> di Environment Variables
                    Vercel atau <code>.env.local</code>.
                  </p>
                </div>
              </div>
            )}

            {successMsg && authMode === "login" && (
              <div className="px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-400/40 backdrop-blur-xl text-emerald-200 text-xs flex items-center justify-center gap-2 shadow-lg select-text">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{successMsg}</span>
              </div>
            )}

            {errorMsg && authMode === "login" && (
              <div
                role="alert"
                className="px-4 py-2 rounded-full bg-[#29282d]/90 border border-rose-400/40 backdrop-blur-xl text-rose-200 text-xs flex items-center justify-center gap-2 shadow-lg select-text"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                <span>{errorMsg}</span>
              </div>
            )}

            {authMode === "login" ? (
              <>
                <form
                  onSubmit={handleSubmit}
                  className="space-y-2.5"
                >
                  {useEmailField && (
                    <div className="rounded-full border border-white/18 bg-[#222124]/88 focus-within:border-white/55 backdrop-blur-2xl px-3.5 py-2 flex items-center gap-2 shadow-lg transition-colors">
                      <Mail className="w-4 h-4 text-[#a4a8b0] shrink-0" />
                      <label htmlFor="login-email" className="sr-only">
                        Email Akun Tim Terdaftar
                      </label>
                      <input
                        id="login-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Email akun tim terdaftar..."
                        className="flex-1 min-w-0 bg-transparent text-sm text-[#f0f2f0] placeholder:text-[#a4a8b0] focus:outline-none select-text"
                      />
                    </div>
                  )}

                  <div className="group relative rounded-full border border-white/20 bg-[#222124]/88 hover:border-white/35 focus-within:border-white/60 focus-within:bg-[#29282d]/95 backdrop-blur-2xl p-1 sm:p-1.5 shadow-[0_24px_80px_rgba(0,0,0,0.65)] transition-all duration-300">
                    <div className="flex items-center gap-1 sm:gap-2">
                      <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/[0.06] border border-white/15 flex items-center justify-center shrink-0 text-[#b8b8c2] group-focus-within:text-[#f0f2f0] group-focus-within:border-white/35 transition-colors">
                        <Lock className="w-4 h-4" />
                      </div>

                      <label htmlFor="access-password" className="sr-only">
                        {useEmailField
                          ? "Kata Sandi Akun Tim"
                          : "Kode Akses Instansi (Admin / Operator / Pimpinan)"}
                      </label>
                      <input
                        id="access-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          useEmailField
                            ? "Kata sandi akun tim..."
                            : "Masukkan kode akses instansi..."
                        }
                        className="flex-1 min-w-0 bg-transparent px-1.5 sm:px-2 py-2 text-sm text-[#f0f2f0] placeholder:text-[#a4a8b0] focus:outline-none select-text"
                      />

                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={
                          showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
                        }
                        className="p-2 rounded-full text-[#a4a8b0] hover:text-[#f0f2f0] hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>

                      <button
                        type="submit"
                        disabled={loading || !password.trim()}
                        className="inline-flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-3.5 sm:px-5 rounded-full bg-[#f0f2f0] hover:bg-white text-[#222124] text-[11px] font-mono font-semibold tracking-[0.12em] uppercase transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                      >
                        <ShieldCheck className="hidden sm:inline w-3.5 h-3.5" />
                        <span>{loading ? "Verifikasi..." : "Masuk"}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </form>

                <div className="rounded-2xl bg-[#222124]/65 backdrop-blur-sm px-3 py-2 text-center space-y-1">
                  <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-[#b8bcc4]">
                    <span>
                      {useEmailField
                        ? "Mode Akun Tim (Email + Sandi pribadi)"
                        : "Mode Kode Instansi (Sandi bersama Admin / Operator / Pimpinan)"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setUseEmailField((prev) => !prev);
                        if (useEmailField) setLoginEmail("");
                        setErrorMsg("");
                      }}
                      className="text-[#f4ce15] hover:text-amber-200 underline underline-offset-4 font-medium cursor-pointer"
                    >
                      {useEmailField ? "Pakai Kode Instansi" : "Masuk dengan Email Akun"}
                    </button>
                  </div>
                  <p className="text-[10px] text-[#9ea3ad]">
                    Anggota baru atau lupa sandi? Hubungi Admin Humas untuk dibuatkan/reset akun di menu Akun.
                  </p>
                </div>
              </>
            ) : selfRegisterEnabled ? (
              <>
                <AccountRegistrationForm
                  endpoint="/api/auth/register"
                  requireInviteCode
                  variant="floating"
                  onSubmittingChange={setRegisterBusy}
                  onSuccess={handleRegistrationSuccess}
                />
                <p className="text-center text-[10px] font-mono tracking-[0.18em] uppercase text-[#8b8f8c]">
                  WAJIB KODE UNDANGAN TIM • KELOLA ROLE VIA ADMIN
                </p>
              </>
            ) : (
              <div className="rounded-2xl border border-white/15 bg-[#29282d]/88 backdrop-blur-2xl p-4 sm:p-5 text-center space-y-3 shadow-2xl">
                <p className="text-xs font-medium text-[#f0f2f0]">
                  Pendaftaran Mandiri Dinonaktifkan
                </p>
                <p className="text-[11px] text-[#a4a8a5] leading-relaxed">
                  Untuk keamanan sistem, pembuatan akun baru hanya dapat dilakukan oleh{" "}
                  <strong className="text-[#f0f2f0]">Administrator</strong> di panel{" "}
                  <code>/akun</code> atau dengan mengaktifkan{" "}
                  <code>REGISTRATION_INVITE_CODE</code> di server.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode("login");
                    setErrorMsg("");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#f0f2f0] hover:bg-white text-[#222124] text-[11px] font-mono font-semibold uppercase tracking-[0.12em] cursor-pointer"
                >
                  <LogIn className="w-3 h-3" />
                  <span>Kembali ke Masuk</span>
                </button>
              </div>
            )}
          </div>

          {/* Bottom Signature Strip */}
          <div className="w-full flex items-center justify-between text-[10px] font-mono tracking-[0.2em] uppercase text-[#8b8f8c]">
            <span className="hidden sm:inline">TANGERANG SELATAN, BANTEN</span>
            <span className="flex items-center gap-2 text-[#f0f2f0]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#f0f2f0] animate-pulse" />
              SESI TERENKRIPSI HMAC-SHA256
            </span>
            <span>8 JAM TTL</span>
          </div>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="h-screen w-full overflow-hidden bg-[#222124] text-[#f0f2f0]">
      <Suspense
        fallback={
          <div className="h-screen w-full bg-[#222124] flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="w-24 h-px bg-white/15 overflow-hidden">
                <div className="h-full w-1/2 bg-[#f0f2f0] animate-pulse" />
              </div>
              <span className="text-[10px] font-mono tracking-[0.25em] uppercase text-[#8b8f8c]">
                Memuat gerbang keamanan...
              </span>
            </div>
          </div>
        }
      >
        <LoginFormInner />
      </Suspense>
    </main>
  );
}
