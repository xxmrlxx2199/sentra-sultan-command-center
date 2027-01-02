"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Globe,
  RefreshCw,
  Share2,
  Sparkles,
  Star,
} from "lucide-react";
import CommandCenterSidebar, {
  SidebarMobileTrigger,
} from "@/components/CommandCenterSidebar";
import SessionControls, {
  type ClientRole,
  getCachedClientRole,
} from "@/components/SessionControls";
import StardustCursor from "@/components/StardustCursor";
import type { DailySummaryResponse } from "@/lib/daily-summary";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime } from "@/lib/wib-time";
import { estimateFiveStarReviewsForNextRating } from "@/types/news";

const AmbientParticleBackdrop = dynamic(
  () => import("@/components/AmbientParticleBackdrop"),
  { ssr: false }
);

const PLATFORM_LABELS: Record<string, string> = {
  instagram: "Instagram",
  threads: "Threads",
  youtube: "YouTube",
  facebook: "Facebook",
  tiktok: "TikTok",
  twitter: "X",
};

export default function RingkasanPage() {
  const [userRole, setUserRole] = useState<ClientRole>(() => getCachedClientRole());
  const [data, setData] = useState<DailySummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshingNarrative, setRefreshingNarrative] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedBrief, setCopiedBrief] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/summary", { cache: "no-store" })
      .then((res) =>
        res
          .json()
          .catch(() => null)
          .then((json) => ({ ok: res.ok, json }))
      )
      .then(({ ok, json }) => {
        if (!active) return;
        const payload = json as
          | (DailySummaryResponse & { success?: boolean; error?: string })
          | null;
        if (!ok || !payload?.success) {
          setErrorMsg(payload?.error || "Gagal memuat ringkasan harian.");
          return;
        }
        setData(payload);
      })
      .catch(() => {
        if (active) setErrorMsg("Gagal terhubung ke server ringkasan.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRegenerateNarrative = async () => {
    if (refreshingNarrative) return;
    setRefreshingNarrative(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refresh" }),
      });
      const json = (await res.json().catch(() => null)) as
        | (DailySummaryResponse & { success?: boolean; error?: string })
        | null;
      if (!res.ok || !json?.success) {
        setErrorMsg(json?.error || "Gagal memperbarui narasi kesimpulan.");
        return;
      }
      setData(json);
    } catch {
      setErrorMsg("Gagal terhubung ke server saat memperbarui narasi.");
    } finally {
      setRefreshingNarrative(false);
    }
  };

  const handleCopyBriefing = () => {
    if (!data?.waBriefing) return;
    navigator.clipboard?.writeText(data.waBriefing).catch(() => {});
    setCopiedBrief(true);
    window.setTimeout(() => setCopiedBrief(false), 2000);
  };

  const canRefreshNarrative = userRole === "admin" || userRole === "operator";
  const snapshot = data?.snapshot;
  const narrative = data?.narrative;
  const ratingUpgrade = snapshot
    ? estimateFiveStarReviewsForNextRating(
        snapshot.reviews.placeRating,
        snapshot.reviews.placeRatingCount,
        snapshot.reviews.starBreakdown
      )
    : null;

  return (
    <div className="relative min-h-screen bg-[#222124] text-[#f0f2f0] font-sans antialiased selection:bg-[#f0f2f0] selection:text-[#222124]">
      <StardustCursor />
      <AmbientParticleBackdrop />

      <CommandCenterSidebar
        activeModule="ringkasan"
        activeNavKey="ringkasan"
        userRole={userRole}
      >
        <header className="border-b border-white/10 bg-[#222124]/80 backdrop-blur-xl sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SidebarMobileTrigger />
              <div className="min-w-0">
                <span className="text-[10px] font-mono tracking-[0.18em] uppercase text-[#9898a2] block truncate">
                  KANTAH TANGSEL
                </span>
                <h1 className="text-sm font-medium tracking-tight text-[#f0f2f0] truncate">
                  Ringkasan
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs shrink-0">
              <button
                type="button"
                onClick={handleCopyBriefing}
                disabled={!data?.waBriefing}
                className="inline-flex items-center gap-1.5 font-medium bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] px-3.5 py-1.5 rounded-full transition-colors cursor-pointer disabled:opacity-50"
                title="Salin ringkasan gabungan untuk WhatsApp pimpinan"
              >
                {copiedBrief ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Briefing WA</span>
                  </>
                )}
              </button>
              <SessionControls compact onRoleChange={setUserRole} />
            </div>
          </div>
        </header>

        <main className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Hero Executive Narrative Card */}
          <section className="rounded-2xl border border-white/15 bg-[#29282c]/85 backdrop-blur-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border border-white/15 bg-white/5 text-[#d4d4dc]">
                  <Calendar className="w-3 h-3" aria-hidden="true" />
                  {snapshot?.todayLabel || "Memuat tanggal..."}
                </span>
                {narrative && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider border ${
                      narrative.source === "ai"
                        ? "border-violet-400/35 bg-violet-500/12 text-violet-200"
                        : "border-white/15 bg-white/5 text-[#a6a6b0]"
                    }`}
                  >
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    {narrative.source === "ai" ? "Kesimpulan AI Gemini" : "Kesimpulan Otomatis"}
                  </span>
                )}
                {narrative?.generatedAtWib && (
                  <span className="text-[10px] font-mono text-[#9898a2]">
                    Diperbarui: {formatDmyDateTime(narrative.generatedAtWib)} WIB
                    {narrative.cached ? " (cache)" : ""}
                  </span>
                )}
              </div>

              {canRefreshNarrative && (
                <button
                  type="button"
                  onClick={() => void handleRegenerateNarrative()}
                  disabled={loading || refreshingNarrative}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/12 text-xs text-[#f0f2f0] transition-colors cursor-pointer disabled:opacity-50 self-start sm:self-auto shrink-0"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${refreshingNarrative ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>{refreshingNarrative ? "Menyusun..." : "Perbarui Narasi"}</span>
                </button>
              )}
            </div>

            {loading && !data ? (
              <div className="space-y-2.5 py-2">
                <div className="h-5 w-2/3 rounded bg-white/8" />
                <div className="h-4 w-full rounded bg-white/5" />
                <div className="h-4 w-5/6 rounded bg-white/5" />
              </div>
            ) : narrative ? (
              <div className="space-y-3.5">
                <h2 className="text-lg sm:text-xl font-medium tracking-tight text-[#f0f2f0] leading-snug">
                  {narrative.headline}
                </h2>
                <p className="text-sm text-[#d4d4dc] leading-relaxed">{narrative.summary}</p>
                {narrative.priorities.length > 0 && (
                  <div className="pt-1 space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#9898a2]">
                      Prioritas Tindak Lanjut
                    </p>
                    <ul className="space-y-1.5 text-xs sm:text-[13px] text-[#e4e4ec]">
                      {narrative.priorities.map((point, idx) => (
                        <li
                          key={`${idx}-${point.slice(0, 16)}`}
                          className="flex items-start gap-2.5 rounded-lg border border-white/8 bg-[#222124]/60 px-3 py-2"
                        >
                          <span className="font-mono text-[11px] font-semibold text-[#f4ce15] shrink-0">
                            {idx + 1}.
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {narrative.fallbackReason && (
                  <p className="text-[11px] text-[#9898a2]">{narrative.fallbackReason}</p>
                )}
              </div>
            ) : null}
          </section>

          {/* 4 Executive Module KPI Cards */}
          {snapshot && (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <Link
                href="/portal"
                className="group rounded-2xl border border-white/12 bg-[#29282c]/80 hover:border-white/30 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#9898a2]">
                    Portal Web
                  </span>
                  <Globe className="w-4 h-4 text-[#379777]" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-2xl font-medium text-rose-300">
                    {snapshot.news.highCount}{" "}
                    <span className="text-xs font-normal text-[#a6a6b0]">isu tinggi</span>
                  </p>
                  <p className="text-[11px] text-[#9898a2] mt-1">
                    {snapshot.news.todayCount} baru hari ini · {snapshot.news.activeCount} aktif
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#d4d4dc] group-hover:text-[#f0f2f0]">
                  <span>Buka Portal Web</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href="/socmed"
                className="group rounded-2xl border border-white/12 bg-[#29282c]/80 hover:border-white/30 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#9898a2]">
                    Socmed Publik
                  </span>
                  <Share2 className="w-4 h-4 text-fuchsia-300" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-2xl font-medium text-amber-300">
                    {snapshot.socmed.publicAlertCount}{" "}
                    <span className="text-xs font-normal text-[#a6a6b0]">alert</span>
                  </p>
                  <p className="text-[11px] text-[#9898a2] mt-1">
                    {snapshot.socmed.todayCount} baru hari ini · {snapshot.socmed.publicTotal} publik
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#d4d4dc] group-hover:text-[#f0f2f0]">
                  <span>Buka Socmed &amp; Review</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href="/socmed?channel=google-review"
                className="group rounded-2xl border border-white/12 bg-[#29282c]/80 hover:border-white/30 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#9898a2]">
                    Google Review
                  </span>
                  <Star className="w-4 h-4 text-amber-300" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-2xl font-medium text-[#f0f2f0]">
                    {snapshot.reviews.unrepliedOneStar}{" "}
                    <span className="text-xs font-normal text-[#a6a6b0]">belum dibalas</span>
                  </p>
                  <p className="text-[11px] text-[#9898a2] mt-1">
                    {snapshot.reviews.totalOneStar} ulasan ★1
                    {snapshot.reviews.placeRating !== null
                      ? ` · Rating ${snapshot.reviews.placeRating.toFixed(1)}`
                      : ""}
                  </p>
                  {ratingUpgrade && (
                    <p className="text-[10px] font-mono text-emerald-300 mt-1">
                      {ratingUpgrade.label}
                    </p>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#d4d4dc] group-hover:text-[#f0f2f0]">
                  <span>Tinjau Ulasan ★1</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </span>
              </Link>

              <Link
                href={userRole === "admin" ? "/analytic?tab=ai-osint" : "/analytic"}
                className="group rounded-2xl border border-white/12 bg-[#29282c]/80 hover:border-white/30 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase tracking-wider text-[#9898a2]">
                    Status Radar
                  </span>
                  <Sparkles className="w-4 h-4 text-cyan-300" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-2xl font-medium text-emerald-300">
                    {userRole === "admin" &&
                    typeof snapshot.radar.serperEstimatedRemaining === "number"
                      ? snapshot.radar.serperEstimatedRemaining.toLocaleString("id-ID")
                      : snapshot.socmed.activePlatforms}
                    <span className="text-xs font-normal text-[#a6a6b0] ml-1.5">
                      {userRole === "admin" &&
                      typeof snapshot.radar.serperEstimatedRemaining === "number"
                        ? "est. kredit"
                        : "platform aktif"}
                    </span>
                  </p>
                  <p className="text-[11px] text-[#9898a2] mt-1 truncate">
                    Sinkron: {snapshot.radar.lastSocialSyncWib ? formatDmyDateTime(snapshot.radar.lastSocialSyncWib) : "Belum tercatat"}
                    {userRole === "admin" && (snapshot.radar.pendingDomainsCount || 0) > 0
                      ? ` · +${snapshot.radar.pendingDomainsCount} usulan portal`
                      : ""}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#d4d4dc] group-hover:text-[#f0f2f0]">
                  <span>{userRole === "admin" ? "Pengaturan API" : "Buka Analytic"}</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </span>
              </Link>
            </section>
          )}

          {/* 3-Column Highlights */}
          {snapshot && (
            <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
              {/* Top News */}
              <div className="rounded-2xl border border-white/12 bg-[#29282c]/80 backdrop-blur-xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#f0f2f0]">
                    Isu Berita Prioritas
                  </h3>
                  <Link
                    href="/portal"
                    className="text-[11px] text-[#9898a2] hover:text-[#f0f2f0] shrink-0"
                  >
                    Semua
                  </Link>
                </div>
                {!snapshot.news.hasToday && (
                  <p className="text-[11px] text-[#9898a2]">
                    Belum ada berita baru bertanggal hari ini; menampilkan isu aktif teratas.
                  </p>
                )}
                {snapshot.news.highlights.length === 0 ? (
                  <p className="text-xs text-[#9898a2] py-4">Tidak ada berita aktif saat ini.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {snapshot.news.highlights.map((item) => {
                      const safeUrl = sanitizeExternalHttpUrl(item.sourceUrl);
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-white/10 bg-[#222124]/70 p-3 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                            <span
                              className={`px-2 py-0.5 rounded-full border ${
                                item.sentiment === "negatif" && item.severity === "tinggi"
                                  ? "border-rose-400/35 bg-rose-500/12 text-rose-300"
                                  : item.sentiment === "negatif"
                                    ? "border-amber-400/35 bg-amber-500/12 text-amber-300"
                                    : item.sentiment === "positif"
                                      ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-300"
                                      : "border-white/15 bg-white/5 text-[#a6a6b0]"
                              }`}
                            >
                              {item.sentiment === "negatif"
                                ? item.severity === "tinggi"
                                  ? "Tinggi"
                                  : item.severity === "sedang"
                                    ? "Sedang"
                                    : "Rendah"
                                : item.sentiment}
                            </span>
                            <span className="text-[#9898a2] truncate">{item.sourceName}</span>
                          </div>
                          {safeUrl ? (
                            <a
                              href={safeUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-medium text-[#f0f2f0] hover:underline leading-snug inline-flex items-start gap-1"
                            >
                              <span>{item.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0 mt-0.5 text-[#9898a2]" aria-hidden="true" />
                            </a>
                          ) : (
                            <p className="text-xs font-medium text-[#f0f2f0] leading-snug">
                              {item.title}
                            </p>
                          )}
                          <p className="text-[10px] font-mono text-[#9898a2]">
                            {item.kaswilBadge} · {formatDmyDateTime(item.publishedAt)}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Top Social Mentions */}
              <div className="rounded-2xl border border-white/12 bg-[#29282c]/80 backdrop-blur-xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#f0f2f0]">
                    Mention Publik Terbaru
                  </h3>
                  <Link
                    href="/socmed"
                    className="text-[11px] text-[#9898a2] hover:text-[#f0f2f0] shrink-0"
                  >
                    Semua
                  </Link>
                </div>
                {!snapshot.socmed.hasToday && (
                  <p className="text-[11px] text-[#9898a2]">
                    Belum ada mention bertanggal hari ini; menampilkan alert dan post terbaru.
                  </p>
                )}
                {snapshot.socmed.highlights.length === 0 ? (
                  <p className="text-xs text-[#9898a2] py-4">Belum ada mention publik.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {snapshot.socmed.highlights.map((m) => {
                      const safeUrl = sanitizeExternalHttpUrl(m.url);
                      return (
                        <li
                          key={m.id}
                          className="rounded-xl border border-white/10 bg-[#222124]/70 p-3 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                            <span className="px-2 py-0.5 rounded-full border border-white/15 bg-white/5 text-[#d4d4dc]">
                              {PLATFORM_LABELS[m.platform] || m.platform}
                            </span>
                            {m.isAlert && (
                              <span className="px-2 py-0.5 rounded-full border border-rose-400/35 bg-rose-500/12 text-rose-300">
                                Alert
                              </span>
                            )}
                            <span className="text-[#9898a2] truncate">{m.author}</span>
                          </div>
                          <p className="text-xs text-[#d4d4dc] leading-relaxed">{m.text}</p>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#9898a2]">
                            <span>{formatDmyDateTime(m.publishedAt)}</span>
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:text-[#f0f2f0]"
                              >
                                <span>Buka</span>
                                <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Top Unreplied 1-Star Reviews */}
              <div className="rounded-2xl border border-white/12 bg-[#29282c]/80 backdrop-blur-xl p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#f0f2f0]">
                    Ulasan ★1 Perlu Respons
                  </h3>
                  <Link
                    href="/socmed?channel=google-review"
                    className="text-[11px] text-[#9898a2] hover:text-[#f0f2f0] shrink-0"
                  >
                    Semua
                  </Link>
                </div>
                {snapshot.reviews.highlights.length === 0 ? (
                  <p className="text-xs text-[#9898a2] py-4">Tidak ada ulasan bintang 1.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {snapshot.reviews.highlights.map((r) => {
                      const safeUrl = sanitizeExternalHttpUrl(r.reviewUrl);
                      return (
                        <li
                          key={r.id}
                          className="rounded-xl border border-white/10 bg-[#222124]/70 p-3 space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
                            <span className="font-medium text-[#f0f2f0] truncate">{r.author}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full border shrink-0 ${
                                r.hasOwnerReply
                                  ? "border-emerald-400/35 bg-emerald-500/12 text-emerald-300"
                                  : "border-amber-400/35 bg-amber-500/12 text-amber-300"
                              }`}
                            >
                              {r.hasOwnerReply ? "Sudah Dibalas" : "Belum Dibalas"}
                            </span>
                          </div>
                          <p className="text-xs text-[#d4d4dc] italic leading-relaxed">
                            &ldquo;{r.reviewText}&rdquo;
                          </p>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#9898a2]">
                            <span className="truncate">
                              {r.category} · {formatDmyDateTime(r.dateStr)}
                            </span>
                            {safeUrl && (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:text-[#f0f2f0] shrink-0"
                              >
                                <span>Maps</span>
                                <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          )}
        </main>
      </CommandCenterSidebar>
    </div>
  );
}
