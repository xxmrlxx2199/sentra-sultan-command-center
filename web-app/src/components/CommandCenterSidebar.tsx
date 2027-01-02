"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  Clock,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanSearch,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import { logoutCommandCenter, type ClientRole } from "@/components/SessionControls";
import ThemeToggle from "@/components/ThemeToggle";
import { formatWibClockLabel } from "@/lib/wib-time";

export type CommandCenterModule = "ringkasan" | "portal" | "socmed" | "analytic" | "akun";

export type CommandCenterNavKey =
  | "ringkasan"
  | "portal"
  | "socmed"
  | "analytic"
  | "analytic-ai"
  | "akun";

interface SidebarContextValue {
  mobileOpen: boolean;
  openMobile: () => void;
}

const SidebarContext = createContext<SidebarContextValue>({
  mobileOpen: false,
  openMobile: () => {},
});

const MODULE_ACCENTS: Record<CommandCenterModule, string> = {
  ringkasan: "text-[#f4ce15]",
  portal: "text-[#379777]",
  socmed: "text-fuchsia-300",
  analytic: "text-cyan-300",
  akun: "text-amber-300",
};

const DEFAULT_ACTIVE_KEY: Record<CommandCenterModule, CommandCenterNavKey> = {
  ringkasan: "ringkasan",
  portal: "portal",
  socmed: "socmed",
  analytic: "analytic",
  akun: "akun",
};

interface NavItem {
  key: CommandCenterNavKey;
  label: string;
  href: string;
  iconClass: string;
  Icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_GROUPS: Array<{
  title: string;
  adminOnly?: boolean;
  items: NavItem[];
}> = [
  {
    title: "Modul Utama",
    items: [
      {
        key: "ringkasan",
        label: "Ringkasan",
        href: "/ringkasan",
        iconClass: "text-[#f4ce15]",
        Icon: LayoutDashboard,
      },
      {
        key: "portal",
        label: "Portal Web",
        href: "/portal",
        iconClass: "text-[#379777]",
        Icon: Globe,
      },
      {
        key: "socmed",
        label: "Socmed & Review",
        href: "/socmed",
        iconClass: "text-fuchsia-300",
        Icon: Share2,
      },
      {
        key: "analytic",
        label: "Analytic & Intelijen",
        href: "/analytic",
        iconClass: "text-cyan-300",
        Icon: Activity,
      },
    ],
  },
  {
    title: "Pengaturan & Admin",
    adminOnly: true,
    items: [
      {
        key: "analytic-ai",
        label: "Pengaturan API (Serper & AI)",
        href: "/analytic?tab=ai-osint",
        iconClass: "text-cyan-200",
        Icon: ScanSearch,
        adminOnly: true,
      },
      {
        key: "akun",
        label: "Manajemen Akun",
        href: "/akun",
        iconClass: "text-amber-300",
        Icon: ShieldCheck,
        adminOnly: true,
      },
    ],
  },
];

export function SidebarMobileTrigger() {
  const { mobileOpen, openMobile } = useContext(SidebarContext);
  return (
    <button
      type="button"
      onClick={openMobile}
      aria-label="Buka menu navigasi"
      aria-expanded={mobileOpen}
      aria-controls="command-center-sidebar"
      className="lg:hidden inline-flex items-center justify-center p-2 rounded-full border border-white/15 bg-white/[0.05] hover:bg-white/[0.12] text-[#d4d4dc] hover:text-white transition-colors cursor-pointer shrink-0"
    >
      <Menu className="w-4 h-4" />
    </button>
  );
}

interface CommandCenterSidebarProps {
  activeModule: CommandCenterModule;
  activeNavKey?: CommandCenterNavKey;
  userRole: ClientRole;
  children: React.ReactNode;
}

export default function CommandCenterSidebar({
  activeModule,
  activeNavKey,
  userRole,
  children,
}: CommandCenterSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [clockLabel, setClockLabel] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const currentKey = activeNavKey ?? DEFAULT_ACTIVE_KEY[activeModule];

  useEffect(() => {
    const updateClock = () => setClockLabel(formatWibClockLabel());
    updateClock();
    const timer = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const closeMobile = () => setMobileOpen(false);
  const visibleGroups = NAV_GROUPS.filter((g) => !g.adminOnly || userRole === "admin");

  return (
    <SidebarContext.Provider
      value={{ mobileOpen, openMobile: () => setMobileOpen(true) }}
    >
      <div className="min-h-screen flex print:block">
        {mobileOpen && (
          <div
            onClick={closeMobile}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden print:hidden"
          />
        )}

        <aside
          id="command-center-sidebar"
          role={mobileOpen ? "dialog" : undefined}
          aria-modal={mobileOpen ? true : undefined}
          aria-label="Navigasi Sentra Sultan Command Center"
          className={`fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] bg-[#1d1c20]/95 backdrop-blur-2xl border-r border-white/10 shadow-2xl flex flex-col justify-between p-4 overflow-y-auto transition-transform duration-200 ease-out print:hidden lg:sticky lg:top-0 lg:z-30 lg:h-screen lg:w-64 lg:max-w-none lg:shrink-0 lg:shadow-none lg:bg-[#1d1c20]/85 ${
            mobileOpen
              ? "translate-x-0 visible"
              : "-translate-x-full invisible lg:translate-x-0 lg:visible"
          }`}
        >
          <div className="space-y-4">
            {/* Brand Header */}
            <div className="flex items-center justify-between pb-3.5 border-b border-white/10">
              <Link
                href="/ringkasan"
                onClick={closeMobile}
                className="flex items-center gap-3 min-w-0 group"
              >
                <div className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-white/5 p-0.5 shrink-0">
                  <Image
                    src="/logo-badge-only.png"
                    alt="Logo SSCC"
                    fill
                    sizes="32px"
                    priority
                    className="object-contain"
                  />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-white truncate group-hover:text-[#f4ce15] transition-colors">
                    Sentra Sultan
                  </p>
                  <p className="text-[10px] font-mono leading-tight text-[#9898a2]">
                    COMMAND CENTER KANTAH TANGSEL
                  </p>
                </div>
              </Link>

              <button
                type="button"
                onClick={closeMobile}
                aria-label="Tutup menu"
                className="lg:hidden p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-[#a6a6b0] hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live WIB Clock (hydration-safe) */}
            <div className="flex items-center px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
              <span className="font-mono text-[11px] text-[#d4d4dc] flex items-center gap-1.5 min-w-0">
                <Clock className={`w-3 h-3 shrink-0 ${MODULE_ACCENTS[activeModule]}`} />
                <span className="truncate">
                  {clockLabel ? (
                    <>
                      {clockLabel}{" "}
                      <span className="text-[10px] uppercase tracking-wider text-[#9898a2]">
                        WIB
                      </span>
                    </>
                  ) : (
                    "Sinkronisasi..."
                  )}
                </span>
              </span>
            </div>

            {/* Unified Menu Tree */}
            <nav aria-label="Menu Command Center" className="space-y-4">
              {visibleGroups.map((group) => {
                const items = group.items.filter(
                  (item) => !item.adminOnly || userRole === "admin"
                );
                if (items.length === 0) return null;
                return (
                  <div key={group.title} className="space-y-1">
                    <p className="px-2.5 text-[10px] font-mono uppercase tracking-[0.16em] text-[#9898a2]">
                      {group.title}
                    </p>
                    {items.map(({ key, label, href, iconClass, Icon }) => {
                      const isActive = currentKey === key;
                      return (
                        <Link
                          key={key}
                          href={href}
                          onClick={closeMobile}
                          aria-current={isActive ? "page" : undefined}
                          className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs transition-colors border ${
                            isActive
                              ? "bg-white/10 text-white font-medium border-white/15"
                              : "border-transparent text-[#d4d4dc] hover:bg-white/[0.07] hover:text-white"
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${iconClass}`} />
                          <span className="truncate">{label}</span>
                        </Link>
                      );
                    })}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="pt-3.5 mt-4 border-t border-white/10 space-y-1.5">
            <ThemeToggle showLabel />
            <button
              type="button"
              onClick={() => {
                setLoggingOut(true);
                void logoutCommandCenter();
              }}
              disabled={loggingOut}
              className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-xs border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
              title="Akhiri sesi dan keluar dari Command Center"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{loggingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          </div>
        </aside>

        {/* No z-index here so page modals (z-50) always stack above the docked sidebar (lg:z-30) */}
        <div className="flex-1 min-w-0 flex flex-col">{children}</div>
      </div>
    </SidebarContext.Provider>
  );
}
