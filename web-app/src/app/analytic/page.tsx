"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Clock,
  Globe,
  Home,
  Menu,
  Share2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import ArchiveIntelPanel from "@/components/social/ArchiveIntelPanel";
import GeminiSentimentCard from "@/components/social/GeminiSentimentCard";
import SocialWebSearchCard from "@/components/social/SocialWebSearchCard";
import SessionControls, { ClientRole } from "@/components/SessionControls";
import StardustCursor from "@/components/StardustCursor";
import { formatWibClockLabel } from "@/lib/wib-time";

type AnalyticTab = "intel" | "ai-osint";

export default function AnalyticPage() {
  const [activeTab, setActiveTab] = useState<AnalyticTab>("intel");
  const [userRole, setUserRole] = useState<ClientRole>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSidebarOpen]);

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124]">
      <AmbientParticleBackdrop />
      <StardustCursor />

      {/* STICKY MINIMAL DARK HEADER */}
      <header className="border-b border-white/10 bg-[#222124]/80 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Buka menu Command Center"
              aria-expanded={isSidebarOpen}
              title="Buka menu Command Center"
              className="group flex items-center gap-2.5 rounded-full pr-3 pl-1 py-1 bg-white/[0.04] hover:bg-white/[0.1] border border-white/12 hover:border-white/30 transition-all cursor-pointer shrink-0"
            >
              <div className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-white/5 p-0.5 shrink-0">
                <Image
                  src="/logo-badge-only.png"
                  alt="Logo SSCC"
                  fill
                  sizes="32px"
                  className="object-contain"
                />
              </div>
              <Menu className="w-3.5 h-3.5 text-[#a6a6b0] group-hover:text-white transition-colors" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-[0.18em] uppercase text-[#9898a2] truncate">
                  KANTAH TANGSEL
                </span>
                <span className="text-[10px] font-mono text-cyan-300 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  ANALYTIC
                </span>
              </div>
              <h1 className="text-sm font-medium tracking-tight text-[#f4f4f6] truncate">
                Sentra Sultan Command Center
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
            <SessionControls compact onRoleChange={setUserRole} />
          </div>
        </div>
      </header>

      {/* SSCC LOGO SIDEBAR DRAWER */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-label="Menu Sentra Sultan Command Center"
            className="relative z-10 w-80 max-w-[88vw] h-full bg-[#222124]/95 backdrop-blur-2xl border-r border-white/12 shadow-2xl flex flex-col justify-between p-5 overflow-y-auto"
          >
            <div className="space-y-6">
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-9 h-9 rounded-full overflow-hidden border border-white/20 bg-white/5 p-0.5 shrink-0">
                    <Image
                      src="/logo-badge-only.png"
                      alt="Logo SSCC"
                      fill
                      sizes="36px"
                      className="object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-tight text-white truncate">
                      Sentra Sultan
                    </p>
                    <p className="text-[10px] font-mono text-[#8b8f8c] truncate">
                      HUMAS KANTAH TANGSEL
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(false)}
                  aria-label="Tutup menu"
                  className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-[#a6a6b0] hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Live Clock inside Drawer */}
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8b8f8c]">
                  Waktu Server
                </span>
                <span className="font-mono text-[#d4d4dc] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-cyan-300" />
                  {formatWibClockLabel()}
                </span>
              </div>

              {/* Navigasi Modul */}
              <div className="space-y-1.5">
                <p className="px-2 text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                  Modul Command Center
                </p>
                <Link
                  href="/"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                >
                  <Home className="w-4 h-4 text-[#8b8f8c]" />
                  <span>Beranda Utama</span>
                </Link>
                <Link
                  href="/portal"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                >
                  <Globe className="w-4 h-4 text-[#379777]" />
                  <span>Portal Web</span>
                </Link>
                <Link
                  href="/socmed"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                >
                  <Share2 className="w-4 h-4 text-fuchsia-300" />
                  <span>Socmed</span>
                </Link>
                <Link
                  href="/analytic"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs bg-white/10 text-white font-medium border border-white/15"
                >
                  <Activity className="w-4 h-4 text-cyan-300" />
                  <span>Analytic &amp; Intelijen</span>
                </Link>
                {userRole === "admin" && (
                  <Link
                    href="/akun"
                    onClick={() => setIsSidebarOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                  >
                    <Users className="w-4 h-4 text-amber-300" />
                    <span>Manajemen Akun</span>
                  </Link>
                )}
              </div>

              {userRole === "admin" && (
                <div className="space-y-1.5">
                  <p className="px-2 text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                    Tools Admin
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSidebarOpen(false);
                      setActiveTab((prev) => (prev === "ai-osint" ? "intel" : "ai-osint"));
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer border ${
                      activeTab === "ai-osint"
                        ? "bg-white/12 border-white/25 text-white font-medium"
                        : "border-transparent text-[#d4d4dc] hover:bg-white/8 hover:text-white"
                    }`}
                  >
                    <Sparkles className="w-4 h-4 text-cyan-300" />
                    <span>OSINT &amp; Sentimen AI</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {activeTab === "intel" || userRole !== "admin" ? (
          <div>
            <ArchiveIntelPanel />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab("intel")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-white/12 text-xs text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Analitik</span>
              </button>
              <span className="text-[11px] font-mono uppercase tracking-wider text-cyan-300/90">
                OSINT &amp; Sentimen AI (Admin)
              </span>
            </div>
            <SocialWebSearchCard />
            <GeminiSentimentCard />
          </div>
        )}
      </div>
    </main>
  );
}
