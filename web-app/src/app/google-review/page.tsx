"use client";

import React from "react";
import Image from "next/image";
import { ExternalLink, Star } from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import CommandCenterTabSwitch from "@/components/CommandCenterTabSwitch";
import GoogleReviewAuditPanel from "@/components/GoogleReviewAuditPanel";
import SessionControls from "@/components/SessionControls";
import StardustCursor from "@/components/StardustCursor";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { GOOGLE_MAPS_DIRECT_PLACE_URL } from "@/types/news";

export default function GoogleReviewPage() {
  return (
    <main className="relative min-h-screen bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124]">
      <AmbientParticleBackdrop />
      <StardustCursor />

      {/* MINIMAL HAIRLINE HEADER */}
      <header className="border-b border-white/10 bg-[#222124]/85 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-white/5 shrink-0">
              <Image
                src="/logo-badge-only.png"
                alt="Command Center"
                fill
                sizes="32px"
                className="object-contain"
              />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#9898a2]">
                  ATR / BPN TANGSEL
                </span>
                <span className="text-[10px] text-amber-300 font-mono flex items-center gap-1">
                  <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" /> GOOGLE REVIEW AUDIT
                </span>
              </div>
              <h1 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
                Audit Ulasan Bintang 1 Google Maps &amp; Draf Respons Resmi
              </h1>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2.5 text-xs">
            <CommandCenterTabSwitch activeTab="review" />
            <a
              href={sanitizeExternalHttpUrl(GOOGLE_MAPS_DIRECT_PLACE_URL) || "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-[#222124] text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka Google Review</span>
            </a>
            <SessionControls compact />
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <GoogleReviewAuditPanel variant="page" />
      </div>
    </main>
  );
}
