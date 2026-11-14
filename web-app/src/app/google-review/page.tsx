"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Radio,
  Share2,
  Star
} from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import StardustCursor from "@/components/StardustCursor";
import {
  GOOGLE_REVIEWS_BINTANG_SATU,
  GOOGLE_MAPS_DIRECT_PLACE_URL
} from "@/types/news";

export default function GoogleReviewPage() {
  const [reviewYearFilter, setReviewYearFilter] = useState<"all" | "2026" | "2025" | "2024" | "2023">("all");
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<string>("all");
  const [copiedReviewReplyId, setCopiedReviewReplyId] = useState<string | null>(null);

  const reviewCountsByYear = useMemo(() => {
    return {
      all: GOOGLE_REVIEWS_BINTANG_SATU.length,
      "2026": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2026").length,
      "2025": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2025").length,
      "2024": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2024").length,
      "2023": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2023").length
    };
  }, []);

  const filteredGoogleReviews = useMemo(() => {
    return GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => {
      const matchYear = reviewYearFilter === "all" || String(r.year) === reviewYearFilter;
      const matchCat = reviewCategoryFilter === "all" || r.category === reviewCategoryFilter;
      return matchYear && matchCat;
    });
  }, [reviewYearFilter, reviewCategoryFilter]);

  const handleCopyReviewReply = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedReviewReplyId(id);
    setTimeout(() => setCopiedReviewReplyId(null), 2000);
  };

  return (
    <main className="relative min-h-screen bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124]">
      <AmbientParticleBackdrop />
      <StardustCursor />

      {/* MINIMAL HAIRLINE HEADER */}
      <header className="border-b border-white/10 bg-[#222124]/80 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Link
              href="/"
              className="p-2 rounded-full border border-white/15 bg-white/5 hover:bg-white/15 hover:border-white/35 text-[#f4f4f6] transition-all"
              title="Kembali ke Beranda Command Center"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <div className="relative w-7 h-7 rounded-full overflow-hidden border border-white/20 bg-white/5 shrink-0 hidden sm:block">
              <Image
                src="/logo-badge-only.png"
                alt="Command Center"
                fill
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

          <div className="flex items-center gap-2 text-xs">
            <Link
              href="/?view=radar"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/12 bg-white/5 hover:bg-white/10 text-[#d4d4dc] hover:text-white transition-colors"
            >
              <Radio className="w-3.5 h-3.5 text-emerald-400" />
              <span>Portal Media</span>
            </Link>
            <Link
              href="/socmed"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/12 bg-white/5 hover:bg-white/10 text-[#d4d4dc] hover:text-white transition-colors"
            >
              <Share2 className="w-3.5 h-3.5 text-fuchsia-300" />
              <span>Social Media</span>
            </Link>
            <a
              href={GOOGLE_MAPS_DIRECT_PLACE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-[#222124] text-xs font-semibold transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka Google Review</span>
            </a>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-7 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-5 border-b border-white/10">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center gap-1">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> Google Maps Review
                </span>
                <span className="text-xs text-[#8f8f99] font-mono">
                  Kantor Pertanahan Kota Tangerang Selatan
                </span>
              </div>
              <h2 className="text-lg font-medium tracking-tight text-[#f4f4f6] mt-2">
                Daftar Ulasan Bintang 1 (⭐ 1.0) Digolongkan Per Tahun ({filteredGoogleReviews.length} ulasan)
              </h2>
              <p className="text-xs text-[#9898a2] mt-1">
                Dilengkapi tautan pencarian spesifik agar mudah ditemukan di Google Review dan draf respons siap salin.
              </p>
            </div>
          </div>

          {/* Filter Tahun & Kategori */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#222124]/80 border border-white/10 p-3.5 rounded-xl">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-mono text-[#8f8f99] mr-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Tahun:
              </span>
              {(["all", "2026", "2025", "2024", "2023"] as const).map((yr) => (
                <button
                  key={yr}
                  onClick={() => setReviewYearFilter(yr)}
                  className={`text-xs px-3 py-1 rounded-full font-mono transition-all cursor-pointer ${
                    reviewYearFilter === yr
                      ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                      : "bg-white/5 text-[#a6a6b0] border border-white/10 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {yr === "all" ? `Semua (${reviewCountsByYear.all})` : `${yr} (${reviewCountsByYear[yr]})`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono text-[#8f8f99]">Topik:</span>
              <select
                value={reviewCategoryFilter}
                onChange={(e) => setReviewCategoryFilter(e.target.value)}
                className="text-xs bg-[#2c2b30] border border-white/15 rounded-lg px-3 py-1.5 text-[#f4f4f6] focus:outline-none focus:border-white/40"
              >
                <option value="all">Semua Kategori</option>
                <option value="Antrean & Loket">Antrean &amp; Loket</option>
                <option value="Waktu Berkas (Roya/Balik Nama)">Waktu Berkas (Roya/Balik Nama)</option>
                <option value="PTSL & Sengketa">PTSL &amp; Sengketa</option>
                <option value="Petugas & Komunikasi">Petugas &amp; Komunikasi</option>
                <option value="Oknum / Calo">Oknum / Calo</option>
              </select>
            </div>
          </div>

          {/* Daftar Kartu Ulasan */}
          <div className="space-y-4">
            {filteredGoogleReviews.map((rev) => (
              <div
                key={rev.id}
                className="border border-white/10 rounded-xl p-4 sm:p-5 bg-[#222124]/75 hover:bg-[#27262b] hover:border-white/25 transition-all"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center font-medium text-xs">
                      {rev.author.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-xs text-[#f4f4f6]">{rev.author}</span>
                        {rev.authorDetails && (
                          <span className="text-[10px] text-[#8f8f99]">({rev.authorDetails})</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="flex items-center text-amber-400 text-[11px] font-mono font-semibold">
                          ⭐ 1.0 / 5.0
                        </span>
                        <span className="text-white/20">•</span>
                        <span className="text-[11px] text-[#8f8f99] font-mono">{rev.dateStr}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/10 border border-white/15 text-[#f4f4f6]">
                      TAHUN {rev.year}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-rose-500/15 text-rose-300 border border-rose-400/30">
                      {rev.category}
                    </span>
                    <a
                      href={rev.reviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/8 hover:bg-white/15 text-white border border-white/20 transition-colors"
                      title="Buka popout pencarian langsung ulasan ini di Google"
                    >
                      <span>Popout Ulasan</span>
                      <ExternalLink className="w-2.5 h-2.5 text-[#a6a6b0]" />
                    </a>
                  </div>
                </div>

                <p className="mt-3.5 text-xs text-[#e4e4ec] leading-relaxed italic bg-[#1c1b1e]/80 p-3.5 rounded-lg border border-white/8">
                  &ldquo;{rev.reviewText}&rdquo;
                </p>

                <div className="mt-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="bg-amber-500/10 border border-amber-400/25 rounded-lg p-3">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 block mb-1">
                      🔍 Tindak Lanjut Humas:
                    </span>
                    <p className="text-[11px] text-amber-100/90 leading-relaxed">
                      {rev.recommendedAction}
                    </p>
                  </div>

                  {rev.officialReply && (
                    <div className="bg-sky-500/10 border border-sky-400/25 rounded-lg p-3 flex flex-col justify-between">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-sky-300">
                          💬 Draf Respons Resmi:
                        </span>
                        <button
                          onClick={() => handleCopyReviewReply(rev.id, rev.officialReply || "")}
                          className="text-[10px] font-mono text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                        >
                          {copiedReviewReplyId === rev.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" /> Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Salin Balasan
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-sky-100/90 leading-relaxed">
                        {rev.officialReply}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
