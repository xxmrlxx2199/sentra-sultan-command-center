"use client";

import React, { useEffect, useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";

export type ClientRole = "admin" | "operator" | "viewer" | null;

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
  const [role, setRole] = useState<ClientRole>(null);
  const [loggingOut, setLoggingOut] = useState(false);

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
          window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
          return;
        }
        const data = await res.json().catch(() => null);
        if (!active) return;
        const nextRole: ClientRole =
          data?.authenticated && (data.role === "admin" || data.role === "operator" || data.role === "viewer")
            ? data.role
            : null;
        setRole(nextRole);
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
      window.location.href = "/login";
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5">
      {role && !compact && (
        <span
          className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-mono tracking-wider uppercase border border-emerald-400/25 bg-emerald-500/10 text-emerald-300"
          title={`Role aktif: ${ROLE_LABELS[role]}`}
        >
          <ShieldCheck className="w-3 h-3" />
          <span>{ROLE_LABELS[role]}</span>
        </span>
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
  );
}
