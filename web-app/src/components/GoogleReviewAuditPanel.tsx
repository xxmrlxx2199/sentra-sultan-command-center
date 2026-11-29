"use client";

import React, { useMemo, useState } from "react";
import { ArrowUpRight, Calendar, Check, Copy, ExternalLink, Star } from "lucide-react";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import {
  GOOGLE_MAPS_DIRECT_PLACE_URL,
  GOOGLE_REVIEWS_BINTANG_SATU,
} from "@/types/news";

interface GoogleReviewAuditPanelProps {
  variant?: "page" | "inline";
}

const YEAR_OPTIONS = ["all", "2026", "2025", "2024", "2023"] as const;

export default function GoogleReviewAuditPanel({
  variant = "inline",
}: GoogleReviewAuditPanelProps) {
  const [yearFilter, setYearFilter] = useState<(typeof YEAR_OPTIONS)[number]>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);

  const countsByYear = useMemo(() => {
    return {
      all: GOOGLE_REVIEWS_BINTANG_SATU.length,
      "2026": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2026").length,
      "2025": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2025").length,
      "2024": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2024").length,
      "2023": GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2023").length,
    };
  }, []);

  const filteredReviews = useMemo(() => {
    return GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => {
      const matchYear = yearFilter === "all" || String(r.year) === yearFilter;
      const matchCat = categoryFilter === "all" || r.category === categoryFilter;
      return matchYear && matchCat;
    });
  }, [yearFilter, categoryFilter]);

  const handleCopyReply = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <>
      <div className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center gap-1">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> Google Maps Review
              </span>
              <span className="text-xs text-[#8f8f99] font-mono">
                Kantor Pertanahan Kota Tangerang Selatan
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-medium tracking-tight text-[#f4f4f6] mt-1.5">
              Daftar Ulasan Bintang 1 (⭐ 1.0) Per Tahun ({filteredReviews.length} ulasan)
            </h2>
            {variant === "page" && (
              <p className="text-xs text-[#9898a2] mt-1">
                Dilengkapi tautan pencarian spesifik agar mudah ditemukan di Google Review dan draf respons siap salin.
              </p>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-2 text-xs">
            {variant === "inline" && (
              <>
                <button
                  type="button"
                  onClick={() => setIsFullscreenOpen(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 border border-white/12 text-[#f0f2f0] cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Mode Layar Penuh</span>
                </button>
                <a
                  href={sanitizeExternalHttpUrl(GOOGLE_MAPS_DIRECT_PLACE_URL) || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f4ce15] hover:bg-amber-300 text-[#222124] font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Google Review Langsung</span>
                </a>
              </>
            )}
          </div>
        </div>

        {/* Filter Tahun & Kategori */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#222124]/80 border border-white/10 p-3.5 rounded-xl">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-mono text-[#8f8f99] mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" /> Tahun:
            </span>
            {YEAR_OPTIONS.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setYearFilter(yr)}
                className={`text-xs px-3 py-1 rounded-full font-mono transition-all cursor-pointer ${
                  yearFilter === yr
                    ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                    : "bg-white/5 text-[#a6a6b0] border border-white/10 hover:bg-white/10 hover:text-white"
                }`}
              >
                {yr === "all" ? `Semua (${countsByYear.all})` : `${yr} (${countsByYear[yr]})`}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[#8f8f99]">Topik:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter Kategori Ulasan"
              className="text-xs bg-[#2c2b30] border border-white/15 rounded-lg px-3 py-1.5 text-[#f4f4f6] focus:outline-none focus:border-white/40 cursor-pointer"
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
          {filteredReviews.map((rev) => (
            <div
              key={rev.id}
              className="border border-white/10 rounded-xl p-4 sm:p-5 bg-[#222124]/75 hover:bg-[#27262b] hover:border-white/25 transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3.5 border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center font-medium text-xs shrink-0">
                    {rev.author.charAt(0)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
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
                    href={sanitizeExternalHttpUrl(rev.reviewUrl) || "#"}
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
                        type="button"
                        onClick={() => handleCopyReply(rev.id, rev.officialReply || "")}
                        className="text-[10px] font-mono text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === rev.id ? (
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

      {isFullscreenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md">
          <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-4xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden text-[#f0f2f0]">
            <div className="p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#f4ce15]/15 border border-[#f4ce15]/35 text-[#f4ce15]">
                  GOOGLE MAPS REVIEW • RATING ⭐ 1.0
                </span>
                <h3 className="text-base font-medium mt-1">Audit Ulasan Bintang 1 (2023–2026)</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreenOpen(false)}
                className="px-3 py-1 rounded-full border border-white/15 hover:bg-white/10 text-xs font-mono cursor-pointer self-start sm:self-auto"
              >
                ✕ Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
              {filteredReviews.map((rev) => (
                <div key={rev.id} className="bg-[#222124] border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between pb-2.5 border-b border-white/10 text-xs">
                    <span className="font-medium text-white">
                      {rev.author} • {rev.dateStr}
                    </span>
                    <span className="font-mono text-[#f4ce15]">TAHUN {rev.year}</span>
                  </div>
                  <p className="mt-2.5 text-xs text-[#e4e4ec] italic">&ldquo;{rev.reviewText}&rdquo;</p>
                </div>
              ))}
            </div>

            <div className="p-4 bg-[#222124] border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-[#8b8f8c] font-mono">{filteredReviews.length} ulasan</span>
              <a
                href={sanitizeExternalHttpUrl(GOOGLE_MAPS_DIRECT_PLACE_URL) || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#f4ce15] text-[#222124] font-semibold px-4 py-1.5 rounded-full"
              >
                Buka Maps Kantah Tangsel
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
