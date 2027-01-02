"use client";

import React, { useEffect } from "react";

export type ClientRole = "admin" | "operator" | "viewer" | null;

// In-memory session cache prevents sidebar role items from flickering across SPA navigations.
// Always null on SSR & first page load (hydration-safe) and revalidated on mount.
let cachedRole: ClientRole = null;

export function getCachedClientRole(): ClientRole {
  return cachedRole;
}

export async function logoutCommandCenter(): Promise<void> {
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } finally {
    cachedRole = null;
    try {
      sessionStorage.removeItem("kantah_welcome_seamless");
    } catch {
      // Ignore storage errors
    }
    // Hard navigation prevents Next.js cacheComponents from restoring prior /login state
    window.location.replace("/login");
  }
}

interface SessionControlsProps {
  onRoleChange?: (role: ClientRole) => void;
  compact?: boolean;
}

export default function SessionControls({ onRoleChange }: SessionControlsProps) {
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
          window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        const data = (await res.json().catch(() => null)) as {
          authenticated?: boolean;
          role?: string;
        } | null;
        if (!active) return;
        if (data && data.authenticated === false) {
          cachedRole = null;
          window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        const nextRole: ClientRole =
          data?.authenticated &&
          (data.role === "admin" || data.role === "operator" || data.role === "viewer")
            ? data.role
            : null;
        cachedRole = nextRole;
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

  // Controls moved to sidebar footer; component stays mounted solely to revalidate sessions.
  return null;
}
