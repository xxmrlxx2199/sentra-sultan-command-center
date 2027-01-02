"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { HelpCircle, LogOut, ShieldCheck, Users } from "lucide-react";
import HandoverGuideModal from "@/components/HandoverGuideModal";
import ThemeToggle from "@/components/ThemeToggle";

export type ClientRole = "admin" | "operator" | "viewer" | null;

// In-memory session cache prevents sidebar role items from flickering across SPA navigations.
// Always null on SSR & first page load (hydration-safe) and revalidated on mount.
let cachedRole: ClientRole = null;
let cachedUserName: string | null = null;

export function getCachedClientRole(): ClientRole {
  return cachedRole;
}

const ROLE_LABELS: Record<Exclude<ClientRole, null>, string> = {
  admin: "ADMIN",
  operator: "OPERATOR",
  viewer: "VIEWER",
};

interface SessionControlsProps {
  onRoleChange?: (role: ClientRole) => void;
  compact?: boolean;
}

export default function SessionControls({ onRoleChange, compact = false }: SessionControlsProps) {
  const [role, setRole] = useState<ClientRole>(() => cachedRole);
  const [userName, setUserName] = useState<string | null>(() => cachedUserName);
  const [loggingOut, setLoggingOut] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const onRoleChangeRef = React.useRef(onRoleChange);
  useEffect(() => {
    onRoleChangeRef.current = onRoleChange;
  }, [onRoleChange]);

  useEffect(() => {
    let active = true;
    const loadSession = async () => {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (!active) return;
        if (res.status === 401) {
          cachedRole = null;
          cachedUserName = null;
          window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        const data = (await res.json().catch(() => null)) as {
          authenticated?: boolean;
          role?: string;
          user?: { name?: string | null } | null;
        } | null;
        if (!active) return;
        if (data && data.authenticated === false) {
          cachedRole = null;
          cachedUserName = null;
          window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        const nextRole: ClientRole =
          data?.authenticated &&
          (data.role === "admin" || data.role === "operator" || data.role === "viewer")
            ? data.role
            : null;
        const nextName =
          typeof data?.user?.name === "string" && data.user.name ? data.user.name : null;
        cachedRole = nextRole;
        cachedUserName = nextName;
        setRole(nextRole);
        setUserName(nextName);
        onRoleChangeRef.current?.(nextRole);
      } catch {
        // Ignore transient network errors during initial mount
      }
    };
    void loadSession();
    return () => {
      active = false;
    };
  }, []);

  const handleLogout = async () => {
    try {
      setLoggingOut(true);
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      cachedRole = null;
      cachedUserName = null;
      try {
        sessionStorage.removeItem("kantah_welcome_seamless");
      } catch {
        // Ignore storage errors
      }
      // Hard navigation prevents Next.js cacheComponents from restoring prior /login state
      window.location.replace("/login");
    }
  };

  return (
    <>
      <div className="inline-flex items-center gap-1.5">
        {role && !compact && (
          <span
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono tracking-wider uppercase border border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
            title={`Role aktif: ${ROLE_LABELS[role]}${userName ? ` (${userName})` : ""}`}
          >
            <ShieldCheck className="w-3 h-3" />
            <span>{userName ? `${userName} • ${ROLE_LABELS[role]}` : ROLE_LABELS[role]}</span>
          </span>
        )}
        <ThemeToggle />
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-white/15 bg-white/5 hover:bg-white/15 text-[#f0f2f0] transition-colors cursor-pointer whitespace-nowrap"
          title="Buka Panduan Penggunaan &amp; Serah Terima Tim"
        >
          <HelpCircle className="w-3.5 h-3.5 text-[#f4ce15]" />
          <span className={compact ? "hidden md:inline" : ""}>Panduan</span>
        </button>
        {role === "admin" && (
          <Link
            href="/akun"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-white/15 bg-white/5 hover:bg-white/15 text-[#f0f2f0] transition-colors whitespace-nowrap"
            title="Buka Tools Daftar & Manajemen Akun"
          >
            <Users className="w-3.5 h-3.5" />
            <span className={compact ? "hidden md:inline" : ""}>Akun</span>
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          title="Akhiri sesi dan keluar dari Command Center"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span className={compact ? "hidden sm:inline" : ""}>{loggingOut ? "Keluar..." : "Keluar"}</span>
        </button>
      </div>
      <HandoverGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />
    </>
  );
}
