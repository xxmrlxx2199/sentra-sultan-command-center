"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowUpRight, Clock, Globe, Share2, Star } from "lucide-react";
import StardustCursor from "@/components/StardustCursor";
import SessionControls from "@/components/SessionControls";
import { GOOGLE_REVIEWS_BINTANG_SATU, INITIAL_NEWS_DATA } from "@/types/news";

const AmbientParticleBackdrop = dynamic(
  () => import("@/components/AmbientParticleBackdrop"),
  { ssr: false }
);

interface SplitScreenModule {
  id: string;
  index: string;
  kicker: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  metricLabel: string;
  href: string;
  accentText: string;
  accentBorder: string;
  accentGlow: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const SPLIT_MODULES: SplitScreenModule[] = [
  {
    id: "portal",
    index: "01",
    kicker: "PORTAL MEDIA & RADAR",
    title: "Portal Web",
    subtitle: "Pantauan Isu & Sentimen Pemberitaan",
    description:
      "Di sini terlampir pantauan berita portal web nasional & lokal Tangerang Selatan, deteksi isu pertanahan berdampak tinggi, klasifikasi sentimen, hingga draf ringkasan laporan pimpinan.",
    highlights: ["Portal Nasional & Tangsel", "Deteksi Atensi Isu", "Brief WA Pimpinan"],
    metricLabel: `${INITIAL_NEWS_DATA.length} Basis Arsip Radar`,
    href: "/portal",
    accentText: "text-[#379777]",
    accentBorder: "group-hover:border-[#379777]/60",
    accentGlow: "from-[#379777]/12 via-transparent to-transparent",
    Icon: Globe,
  },
  {
    id: "socmed",
    index: "02",
    kicker: "MEDIA SOSIAL RESMI",
    title: "Socmed",
    subtitle: "Statistik Instagram & YouTube Kantah",
    description:
      "Di sini terlampir data social media Kantah Tangsel mulai dari performa akun Instagram resmi @kantahtangsel, pemantauan kanal YouTube, hingga analisis komentar dan interaksi publik.",
    highlights: ["Instagram @kantahtangsel", "YouTube Monitor", "Sentimen Komentar"],
    metricLabel: "Graph API & Data API v3",
    href: "/socmed",
    accentText: "text-fuchsia-300",
    accentBorder: "group-hover:border-fuchsia-400/60",
    accentGlow: "from-fuchsia-500/12 via-transparent to-transparent",
    Icon: Share2,
  },
  {
    id: "review",
    index: "03",
    kicker: "EVALUASI PELAYANAN PUBLIK",
    title: "Review",
    subtitle: "Audit Ulasan Google Maps Bintang 1",
    description:
      "Di sini terlampir rekapitulasi ulasan bintang 1 Google Maps Kantor Pertanahan Tangsel per tahun, pemetaan keluhan layanan loket, tindak lanjut humas, dan draf respons resmi.",
    highlights: ["Audit Bintang 1 Maps", "Filter Tahun & Topik", "Draf Balasan Resmi"],
    metricLabel: `${GOOGLE_REVIEWS_BINTANG_SATU.length} Ulasan Teraudit`,
    href: "/google-review",
    accentText: "text-[#f4ce15]",
    accentBorder: "group-hover:border-[#f4ce15]/60",
    accentGlow: "from-[#f4ce15]/12 via-transparent to-transparent",
    Icon: Star,
  },
];

export default function SplitCommandCenterHome() {
  const [currentTime, setCurrentTime] = useState("");

  useEffect(() => {
    try {
      sessionStorage.removeItem("kantah_welcome_seamless");
    } catch {
      // Ignore storage access errors
    }
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "radar") {
      window.location.replace("/portal");
      return;
    }

    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleDateString("id-ID", {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
        }) + " WIB"
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 15000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="relative min-h-screen md:h-screen md:overflow-hidden flex flex-col bg-[#222124] text-[#f0f2f0] font-sans antialiased selection:bg-[#f0f2f0] selection:text-[#222124]">
      <AmbientParticleBackdrop />
      <StardustCursor />

      {/* MINIMAL SLIM TOP HEADER */}
      <header className="relative z-20 shrink-0 border-b border-white/10 bg-[#222124]/85 backdrop-blur-xl">
        <div className="w-full px-5 sm:px-8 lg:px-10 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 shrink-0 bg-white/5 p-0.5">
              <Image
                src="/logo-badge-only.png"
                alt="Logo ATR / BPN Kantah Tangsel"
                fill
                sizes="32px"
                priority
                className="object-contain"
              />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-[0.22em] uppercase text-[#8b8f8c]">
                  ATR / BPN TANGSEL
                </span>
                <span className="text-[10px] text-[#379777] font-mono flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#379777] animate-pulse" />
                  PILIH MODUL LAYAR
                </span>
              </div>
              <h1 className="text-sm font-medium tracking-tight text-[#f0f2f0]">
                Command Center Humas Kantah Tangerang Selatan
              </h1>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2.5 text-xs">
            <div className="hidden xl:flex items-center gap-1.5 text-[#a6a6b0] px-3 py-1 rounded-full font-mono text-[11px] bg-white/5 border border-white/10">
              <Clock className="w-3.5 h-3.5 text-[#8b8f8c]" />
              <span>{currentTime || "Sinkronisasi..."}</span>
            </div>
            <SessionControls />
          </div>
        </div>
      </header>

      {/* 3-SCREEN SPLIT WORKSPACE SELECTOR */}
      <main
        aria-label="Pilihan 3 Layar Command Center"
        className="relative z-10 flex-1 min-h-0 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10"
      >
        {SPLIT_MODULES.map((panel) => {
          const Icon = panel.Icon;
          return (
            <Link
              key={panel.id}
              href={panel.href}
              className="group relative flex flex-col justify-between p-6 md:p-5 lg:p-8 xl:p-11 bg-[#222124]/45 hover:bg-[#2a292e]/75 transition-all duration-500 overflow-hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white/50"
            >
              {/* Top illuminated hairline on hover */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 h-[2px] w-0 bg-[#f0f2f0] group-hover:w-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
              />

              {/* Soft ambient radial wash on hover */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${panel.accentGlow} opacity-0 group-hover:opacity-100 transition-opacity duration-500`}
              />

              {/* Top Row: Screen Number & Icon */}
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] lg:text-xs tracking-[0.2em] text-[#8b8f8c] group-hover:text-[#f0f2f0] transition-colors shrink-0">
                    LAYAR {panel.index}
                  </span>
                  <span className="hidden xl:inline text-white/20">•</span>
                  <span className={`hidden xl:inline font-mono text-[10px] tracking-[0.18em] uppercase truncate ${panel.accentText}`}>
                    {panel.kicker}
                  </span>
                </div>

                <div
                  className={`w-9 h-9 lg:w-10 lg:h-10 rounded-full border border-white/15 bg-white/[0.04] flex items-center justify-center shrink-0 transition-all duration-300 group-hover:scale-105 group-hover:bg-white/[0.09] ${panel.accentBorder}`}
                >
                  <Icon className={`w-4 h-4 ${panel.accentText}`} />
                </div>
              </div>

              {/* Center Block: Big Title + Simple Clear Explanation */}
              <div className="relative z-10 my-6 md:my-auto space-y-3 lg:space-y-4">
                <div>
                  <h2 className="text-3xl md:text-2xl lg:text-4xl xl:text-5xl font-semibold tracking-tight text-[#f4f4f6] group-hover:text-white transition-colors">
                    {panel.title}
                  </h2>
                  <p className="text-xs lg:text-sm font-mono tracking-wide text-[#9898a2] mt-1.5 lg:mt-2">
                    {panel.subtitle}
                  </p>
                </div>

                <p className="text-sm md:text-xs lg:text-sm xl:text-[15px] leading-relaxed text-[#c9cad3] group-hover:text-[#ececef] transition-colors max-w-md">
                  {panel.description}
                </p>

                <div className="flex flex-wrap gap-1.5 lg:gap-2 pt-0.5">
                  {panel.highlights.map((tag) => (
                    <span
                      key={tag}
                      className="text-[10px] font-mono tracking-wider px-2 lg:px-2.5 py-0.5 lg:py-1 rounded-full border border-white/12 bg-white/[0.04] text-[#b4b6c0] group-hover:border-white/25 group-hover:text-[#f0f2f0] transition-colors"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bottom Bar: Concise Status Metric + Enter CTA */}
              <div className="relative z-10 pt-4 border-t border-white/10 flex items-center justify-between gap-2">
                <span className="hidden xl:inline text-[11px] font-mono tracking-wider uppercase text-[#8b8f8c] group-hover:text-[#c9cad3] transition-colors">
                  {panel.metricLabel}
                </span>

                <span className="inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 rounded-full border border-white/20 bg-white/5 text-[#f0f2f0] group-hover:bg-[#f0f2f0] group-hover:text-[#222124] group-hover:border-[#f0f2f0] font-mono text-[10px] lg:text-[11px] tracking-wider uppercase transition-all duration-300 ml-auto xl:ml-0">
                  <span>Buka {panel.title}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>
            </Link>
          );
        })}
      </main>
    </div>
  );
}
