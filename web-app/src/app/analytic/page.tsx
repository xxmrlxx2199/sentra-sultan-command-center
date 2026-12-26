"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import CommandCenterSidebar, {
  SidebarMobileTrigger,
  type CommandCenterNavKey,
} from "@/components/CommandCenterSidebar";
import ArchiveIntelPanel, {
  type IntelSubTab,
} from "@/components/social/ArchiveIntelPanel";
import GeminiSentimentCard from "@/components/social/GeminiSentimentCard";
import SocialWebSearchCard from "@/components/social/SocialWebSearchCard";
import SessionControls, {
  ClientRole,
  getCachedClientRole,
} from "@/components/SessionControls";
import StardustCursor from "@/components/StardustCursor";

const INTEL_TABS = new Set<IntelSubTab>(["radar", "actors", "network", "archive"]);

function AnalyticPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const isAiOsint = rawTab === "ai-osint";
  const intelTab: IntelSubTab =
    rawTab && INTEL_TABS.has(rawTab as IntelSubTab) ? (rawTab as IntelSubTab) : "radar";

  const [userRole, setUserRole] = useState<ClientRole>(() => getCachedClientRole());

  const selectIntelTab = (next: IntelSubTab) => {
    router.replace(next === "radar" ? "/analytic" : `/analytic?tab=${next}`, {
      scroll: false,
    });
  };

  const showingAiOsint = isAiOsint && userRole === "admin";
  const activeNavKey: CommandCenterNavKey = showingAiOsint
    ? "analytic-ai"
    : (`analytic-${intelTab}` as CommandCenterNavKey);

  return (
    <main className="relative min-h-screen overflow-x-clip bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124]">
      <AmbientParticleBackdrop />
      <StardustCursor />

      <CommandCenterSidebar
        activeModule="analytic"
        activeNavKey={activeNavKey}
        userRole={userRole}
      >
        {/* STICKY MINIMAL DARK HEADER */}
        <header className="border-b border-white/10 bg-[#222124]/80 backdrop-blur-xl sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SidebarMobileTrigger />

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
                  {showingAiOsint ? "OSINT & Sentimen AI" : "Analytic & Intelijen"}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs shrink-0">
              <SessionControls compact onRoleChange={setUserRole} />
            </div>
          </div>
        </header>

        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
          {!showingAiOsint ? (
            <div>
              <ArchiveIntelPanel activeTab={intelTab} onTabChange={selectIntelTab} />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => selectIntelTab("radar")}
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
      </CommandCenterSidebar>
    </main>
  );
}

export default function AnalyticPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#222124]" />}>
      <AnalyticPageInner />
    </Suspense>
  );
}
