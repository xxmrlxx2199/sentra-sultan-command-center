"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  RefreshCw,
  Star,
} from "lucide-react";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime } from "@/lib/wib-time";
import {
  estimateFiveStarReviewsForNextRating,
  GOOGLE_MAPS_DIRECT_PLACE_URL,
  GOOGLE_REVIEWS_BINTANG_SATU,
  type GoogleReviewItem,
  type GoogleReviewStarBreakdown,
} from "@/types/news";

interface GoogleReviewAuditPanelProps {
  variant?: "page" | "inline";
  reviews?: GoogleReviewItem[];
  allReviews?: GoogleReviewItem[];
  loading?: boolean;
  error?: string;
  mode?: "live" | "fallback";
  lastSyncedAtWib?: string | null;
  placeRating?: number | null;
  placeRatingCount?: number | null;
  starBreakdown?: GoogleReviewStarBreakdown | null;
  mapsUrl?: string;
  canRefresh?: boolean;
  onRefresh?: () => void;
}

type ReplyFilter = "all" | "unreplied" | "replied";
type RatingFilter = "all" | "1" | "2" | "3" | "4" | "5";

export default function GoogleReviewAuditPanel({
  variant = "inline",
  reviews = GOOGLE_REVIEWS_BINTANG_SATU,
  allReviews,
  loading = false,
  error = "",
  mode = "fallback",
  lastSyncedAtWib = null,
  placeRating = null,
  placeRatingCount = null,
  starBreakdown = null,
  mapsUrl = GOOGLE_MAPS_DIRECT_PLACE_URL,
  canRefresh = false,
  onRefresh,
}: GoogleReviewAuditPanelProps) {
  const [ratingFilter, setRatingFilter] = useState<RatingFilter>("all");
  const [yearFilter, setYearFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [replyFilter, setReplyFilter] = useState<ReplyFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState(false);

  const reviewPool = useMemo(
    () => (Array.isArray(allReviews) && allReviews.length > 0 ? allReviews : reviews),
    [allReviews, reviews]
  );

  const ratingCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of reviewPool) {
      const k = Math.max(1, Math.min(5, Math.round(r.rating || 1)));
      counts[k] = (counts[k] || 0) + 1;
    }
    return counts;
  }, [reviewPool]);

  const ratingScopedReviews = useMemo(() => {
    if (ratingFilter === "all") return reviewPool;
    const target = Number(ratingFilter);
    return reviewPool.filter((r) => Math.round(r.rating || 1) === target);
  }, [reviewPool, ratingFilter]);

  const { availableYears, countsByYear, unrepliedCount, repliedCount } = useMemo(() => {
    const map = new Map<string, number>();
    let unreplied = 0;
    let replied = 0;
    for (const r of ratingScopedReviews) {
      const y = String(r.year);
      map.set(y, (map.get(y) || 0) + 1);
      if (r.hasOwnerReply) replied += 1;
      else unreplied += 1;
    }
    const years = Array.from(map.keys()).sort((a, b) => Number(b) - Number(a));
    return {
      availableYears: years,
      countsByYear: map,
      unrepliedCount: unreplied,
      repliedCount: replied,
    };
  }, [ratingScopedReviews]);

  const effectiveYearFilter =
    yearFilter === "all" || availableYears.includes(yearFilter) ? yearFilter : "all";

  const filteredReviews = useMemo(() => {
    return ratingScopedReviews.filter((r) => {
      const matchYear =
        effectiveYearFilter === "all" || String(r.year) === effectiveYearFilter;
      const matchCat = categoryFilter === "all" || r.category === categoryFilter;
      const matchReply =
        replyFilter === "all" ||
        (replyFilter === "unreplied" ? !r.hasOwnerReply : Boolean(r.hasOwnerReply));
      return matchYear && matchCat && matchReply;
    });
  }, [ratingScopedReviews, effectiveYearFilter, categoryFilter, replyFilter]);

  const safeMapsUrl = sanitizeExternalHttpUrl(mapsUrl) || GOOGLE_MAPS_DIRECT_PLACE_URL;
  const ratingUpgrade = estimateFiveStarReviewsForNextRating(
    placeRating,
    placeRatingCount,
    starBreakdown
  );

  const handleCopyReply = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <>
      <div className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center gap-1">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" /> Google Maps Review
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border ${
                  mode === "live"
                    ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                    : "bg-amber-500/12 border-amber-400/30 text-amber-200"
                }`}
              >
                {mode === "live" ? "LIVE SERPER" : "SAMPEL ARSIP"}
              </span>
              {placeRating !== null && (
                <span className="text-[11px] font-mono text-[#d4d4dc]">
                  {placeRating.toFixed(1)}★
                  {placeRatingCount !== null
                    ? ` · ${placeRatingCount.toLocaleString("id-ID")} ulasan`
                    : ""}
                </span>
              )}
              {ratingUpgrade && (
                <span
                  title={
                    ratingUpgrade.isExact && ratingUpgrade.exactAvg !== null
                      ? `Rata-rata hitung dari rincian ★1-★5: ${ratingUpgrade.exactAvg.toFixed(3)}. Target ≥ ${ratingUpgrade.thresholdAvg.toFixed(2)} untuk tampil ${ratingUpgrade.targetRating.toFixed(1)} di Google Maps.`
                      : `Target rata-rata ≥ ${ratingUpgrade.thresholdAvg.toFixed(2)} untuk tampil ${ratingUpgrade.targetRating.toFixed(1)} di Google Maps (rentang ${ratingUpgrade.min}-${ratingUpgrade.max} ulasan karena pembulatan 1 desimal).`
                  }
                  className="text-[10px] font-mono px-2 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 text-emerald-300"
                >
                  {ratingUpgrade.label}
                </span>
              )}
              {lastSyncedAtWib && (
                <span className="text-[10px] font-mono text-[#8f8f99]">
                  Sinkron: {formatDmyDateTime(lastSyncedAtWib)} WIB
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-medium tracking-tight text-[#f4f4f6] mt-1.5">
              {ratingFilter === "all"
                ? `Daftar Ulasan Google Maps (${filteredReviews.length} dari ${reviewPool.length} ulasan tersimpan)`
                : `Daftar Ulasan Bintang ${ratingFilter} (${filteredReviews.length} dari ${ratingScopedReviews.length} ulasan)`}
            </h2>
            {starBreakdown && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] font-mono text-[#a6a6b0]">
                {starBreakdown.isComplete && (
                  <span>
                    ★5: <strong className="text-emerald-300">{starBreakdown.star5}</strong>
                  </span>
                )}
                <span>
                  ★4: <strong className="text-[#f4f4f6]">{starBreakdown.star4}</strong>
                </span>
                <span>
                  ★3: <strong className="text-[#f4f4f6]">{starBreakdown.star3}</strong>
                </span>
                <span>
                  ★2: <strong className="text-amber-300">{starBreakdown.star2}</strong>
                </span>
                <span>
                  ★1: <strong className="text-rose-300">{starBreakdown.star1}</strong>
                </span>
                {starBreakdown.exactAvg !== null && (
                  <span className="text-[#9898a2]">
                    (rata-rata {starBreakdown.exactAvg.toFixed(3)})
                  </span>
                )}
                {!starBreakdown.isComplete && (
                  <span className="text-amber-300">(parsial)</span>
                )}
              </div>
            )}
            {variant === "page" && (
              <p className="text-xs text-[#9898a2] mt-1">
                Tersinkron otomatis via Serper.dev, dilengkapi filter status balasan &amp; draf respons siap salin.
              </p>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-2 text-xs">
            {canRefresh && onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 border border-white/12 text-[#f0f2f0] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                <span>{loading ? "Menyinkron..." : "Sync Serper"}</span>
              </button>
            )}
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
                  href={safeMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f4ce15] hover:bg-amber-300 text-[#222124] font-semibold"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Buka Google Maps</span>
                </a>
              </>
            )}
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>Google Review: {error}</span>
          </div>
        )}

        {/* Filter Bintang, Tahun, Status Balasan & Kategori */}
        <div className="space-y-3 bg-[#222124]/80 border border-white/10 p-3.5 rounded-xl">
          <div className="flex items-center gap-1.5 flex-wrap pb-2.5 border-b border-white/10">
            <span className="text-[11px] font-mono text-[#8f8f99] mr-1 flex items-center gap-1">
              <Star className="w-3.5 h-3.5" /> Bintang:
            </span>
            {(["all", "1", "2", "3", "4", "5"] as const).map((key) => {
              const count = key === "all" ? reviewPool.length : ratingCounts[Number(key)] || 0;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRatingFilter(key)}
                  className={`text-xs px-3 py-1 rounded-full font-mono transition-all cursor-pointer ${
                    ratingFilter === key
                      ? "bg-[#f4ce15] text-[#222124] font-semibold"
                      : "bg-white/5 text-[#a6a6b0] border border-white/10 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {key === "all" ? `Semua (${count})` : `★${key} (${count})`}
                </button>
              );
            })}
          </div>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-mono text-[#8f8f99] mr-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Tahun:
              </span>
              <button
                type="button"
                onClick={() => setYearFilter("all")}
                className={`text-xs px-3 py-1 rounded-full font-mono transition-all cursor-pointer ${
                  effectiveYearFilter === "all"
                    ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                    : "bg-white/5 text-[#a6a6b0] border border-white/10 hover:bg-white/10 hover:text-white"
                }`}
              >
                Semua ({ratingScopedReviews.length})
              </button>
              {availableYears.map((yr) => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setYearFilter(yr)}
                  className={`text-xs px-3 py-1 rounded-full font-mono transition-all cursor-pointer ${
                    effectiveYearFilter === yr
                      ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                      : "bg-white/5 text-[#a6a6b0] border border-white/10 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {yr} ({countsByYear.get(yr) || 0})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 bg-[#1b1a1e] p-0.5 rounded-lg border border-white/10 text-[11px] font-mono">
                {(
                  [
                    { key: "all", label: `Semua (${ratingScopedReviews.length})` },
                    { key: "unreplied", label: `Belum Dibalas (${unrepliedCount})` },
                    { key: "replied", label: `Sudah Dibalas (${repliedCount})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setReplyFilter(opt.key)}
                    className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                      replyFilter === opt.key
                        ? "bg-white/15 text-white font-semibold"
                        : "text-[#8f8f99] hover:text-white"
                    }`}
                  >
                    {opt.label}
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
                  <option value="Pelayanan Umum">Pelayanan Umum</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Daftar Kartu Ulasan */}
        {loading && reviewPool.length === 0 ? (
          <div className="py-12 text-center text-xs font-mono text-[#8f8f99] border border-dashed border-white/10 rounded-xl bg-[#222124]/50">
            Menarik ulasan Google Maps via Serper...
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2 border border-dashed border-white/12 rounded-xl bg-[#222124]/50">
            <p className="text-sm text-[#e4e4ec]">
              Tidak ada ulasan yang cocok dengan filter aktif.
            </p>
            <button
              type="button"
              onClick={() => {
                setRatingFilter("all");
                setYearFilter("all");
                setCategoryFilter("all");
                setReplyFilter("all");
              }}
              className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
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
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span
                          className={`flex items-center text-[11px] font-mono font-semibold ${
                            rev.rating >= 4
                              ? "text-emerald-300"
                              : rev.rating <= 2
                                ? "text-rose-300"
                                : "text-amber-400"
                          }`}
                        >
                          ⭐ {rev.rating.toFixed(1)} / 5.0
                        </span>
                        <span className="text-white/20">•</span>
                        <span className="text-[11px] text-[#8f8f99] font-mono">{formatDmyDateTime(rev.dateStr)}</span>
                        {typeof rev.likes === "number" && rev.likes > 0 && (
                          <>
                            <span className="text-white/20">•</span>
                            <span className="text-[10px] text-[#8f8f99] font-mono">
                              {rev.likes} terbantu
                            </span>
                          </>
                        )}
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
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono border ${
                        rev.hasOwnerReply
                          ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/30"
                          : "bg-amber-500/15 text-amber-200 border-amber-400/30"
                      }`}
                    >
                      {rev.hasOwnerReply ? "SUDAH DIBALAS" : "BELUM DIBALAS"}
                    </span>
                    <a
                      href={sanitizeExternalHttpUrl(rev.reviewUrl) || safeMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/8 hover:bg-white/15 text-white border border-white/20 transition-colors"
                      title="Buka ulasan langsung di Google Maps"
                    >
                      <span>Buka Ulasan</span>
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
                    <div
                      className={`rounded-lg p-3 flex flex-col justify-between border ${
                        rev.hasOwnerReply
                          ? "bg-emerald-500/10 border-emerald-400/25"
                          : "bg-sky-500/10 border-sky-400/25"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1 gap-2">
                        <span
                          className={`text-[10px] font-mono uppercase tracking-wider inline-flex items-center gap-1 ${
                            rev.hasOwnerReply ? "text-emerald-300" : "text-sky-300"
                          }`}
                        >
                          {rev.hasOwnerReply ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Balasan Resmi Terpublikasi di Maps:
                            </>
                          ) : (
                            <>💬 Draf Respons Resmi (Belum Dibalas):</>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyReply(rev.id, rev.officialReply || "")}
                          className={`text-[10px] font-mono hover:text-white flex items-center gap-1 cursor-pointer shrink-0 ${
                            rev.hasOwnerReply ? "text-emerald-300" : "text-sky-300"
                          }`}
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
                      <p
                        className={`text-[11px] leading-relaxed ${
                          rev.hasOwnerReply ? "text-emerald-100/90" : "text-sky-100/90"
                        }`}
                      >
                        {rev.officialReply}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {isFullscreenOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md">
          <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-4xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden text-[#f0f2f0]">
            <div className="p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#f4ce15]/15 border border-[#f4ce15]/35 text-[#f4ce15]">
                  GOOGLE MAPS REVIEW • {ratingFilter === "all" ? "SEMUA BINTANG" : `RATING ⭐ ${ratingFilter}.0`}
                </span>
                <h3 className="text-base font-medium mt-1">
                  Audit Ulasan ({filteredReviews.length} ulasan)
                </h3>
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
                  <div className="flex items-center justify-between pb-2.5 border-b border-white/10 text-xs gap-2 flex-wrap">
                    <span className="font-medium text-white">
                      {rev.author} • ⭐ {rev.rating.toFixed(1)} • {formatDmyDateTime(rev.dateStr)}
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
                href={safeMapsUrl}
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
