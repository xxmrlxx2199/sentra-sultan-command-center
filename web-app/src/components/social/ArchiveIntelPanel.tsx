"use client";

import React, { useCallback, useEffect, useId, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Database,
  RefreshCw,
  Search,
  Share2,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import type { ArchiveSearchItem } from "@/app/api/mentions/route";
import type { CommandCenterIntelResult } from "@/lib/intel-analytics";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDate, formatDmyDateTime } from "@/lib/wib-time";
import IntelContributorsSection from "@/components/social/IntelContributorsSection";
import IntelNetworkGraph from "@/components/social/IntelNetworkGraph";

interface IntelApiPayload extends CommandCenterIntelResult {
  success: boolean;
  mentionsStats?: {
    total: number;
    byPlatform: Record<string, number>;
    byKind: Record<string, number>;
  };
  error?: string;
}

const SENTIMENT_BADGE: Record<
  "positif" | "netral" | "negatif",
  { label: string; badgeClass: string; chipClass: string }
> = {
  negatif: {
    label: "Negatif",
    badgeClass: "bg-rose-500/15 border-rose-400/40 text-rose-200",
    chipClass: "border-rose-400/35 bg-rose-500/12 text-rose-200 hover:bg-rose-500/20",
  },
  positif: {
    label: "Positif",
    badgeClass: "bg-emerald-500/15 border-emerald-400/40 text-emerald-200",
    chipClass: "border-emerald-400/35 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20",
  },
  netral: {
    label: "Netral",
    badgeClass: "bg-white/10 border-white/20 text-[#d4d4de]",
    chipClass: "border-white/15 bg-white/5 text-[#d4d4de] hover:bg-white/12",
  },
};

interface ArchiveQueryParams {
  q: string;
  scope: "all" | "social" | "news";
  platform: string;
  kind: string;
  sentiment: string;
}

type IntelWindowDays = 1 | 14 | 30;
const INTEL_WINDOW_OPTIONS: IntelWindowDays[] = [1, 14, 30];

export type IntelSubTab = "radar" | "actors" | "network" | "archive";
const INTEL_SUB_TABS: Array<{
  id: IntelSubTab;
  label: string;
  hint: string;
  icon: "radar" | "actors" | "network" | "archive";
}> = [
  {
    id: "radar",
    label: "Tren & Isu Ramai",
    hint: "Pantau topik paling ramai, tren harian, dan peringatan lonjakan isu.",
    icon: "radar",
  },
  {
    id: "actors",
    label: "Aktor & Akun Aktif",
    hint: "Lihat portal berita, akun paling vokal, dan deteksi pola posting tidak wajar.",
    icon: "actors",
  },
  {
    id: "network",
    label: "Peta Jejaring (SNA)",
    hint: "Visualisasi hubungan antar-akun, media, dan topik yang saling terhubung.",
    icon: "network",
  },
  {
    id: "archive",
    label: "Cari Arsip",
    hint: "Telusuri bukti berita dan komentar warga tersimpan secara lengkap.",
    icon: "archive",
  },
];

async function requestIntelPayload(selectedDays: IntelWindowDays): Promise<IntelApiPayload> {
  const res = await fetch(`/api/intel?days=${selectedDays}`, { cache: "no-store" });
  const data = (await res.json().catch(() => null)) as IntelApiPayload | null;
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || "Gagal memuat analitik topik & lonjakan.");
  }
  return data;
}

async function requestArchiveRows(params: ArchiveQueryParams): Promise<ArchiveSearchItem[]> {
  const sp = new URLSearchParams();
  sp.set("scope", params.scope);
  sp.set("limit", "60");
  if (params.q.trim()) sp.set("q", params.q.trim());
  if (params.platform) sp.set("platform", params.platform);
  if (params.kind) sp.set("kind", params.kind);
  if (params.sentiment) sp.set("sentiment", params.sentiment);

  const res = await fetch(`/api/mentions?${sp.toString()}`, { cache: "no-store" });
  const data = (await res.json().catch(() => null)) as {
    success?: boolean;
    archive?: ArchiveSearchItem[];
    error?: string;
  } | null;
  if (!res.ok || !data?.success) {
    throw new Error(data?.error || "Gagal mencari arsip dari PostgreSQL.");
  }
  return Array.isArray(data.archive) ? data.archive : [];
}

interface ArchiveIntelPanelProps {
  activeTab?: IntelSubTab;
  onTabChange?: (tab: IntelSubTab) => void;
}

export default function ArchiveIntelPanel({
  activeTab: controlledTab,
  onTabChange,
}: ArchiveIntelPanelProps = {}) {
  const formHeadingId = useId();
  const tableCaptionId = useId();
  const qInputId = useId();
  const scopeSelectId = useId();
  const platformSelectId = useId();
  const kindSelectId = useId();
  const sentimentSelectId = useId();

  const [internalSubTab, setInternalSubTab] = useState<IntelSubTab>("radar");
  const subTab = controlledTab ?? internalSubTab;
  const setSubTab = (tab: IntelSubTab) => {
    setInternalSubTab(tab);
    onTabChange?.(tab);
  };
  const [days, setDays] = useState<IntelWindowDays>(14);
  const [intelLoading, setIntelLoading] = useState(true);
  const [intelError, setIntelError] = useState("");
  const [intel, setIntel] = useState<IntelApiPayload | null>(null);

  const [queryText, setQueryText] = useState("");
  const [scope, setScope] = useState<"all" | "social" | "news">("all");
  const [platform, setPlatform] = useState("");
  const [itemKind, setItemKind] = useState("");
  const [sentiment, setSentiment] = useState("");

  const [archiveLoading, setArchiveLoading] = useState(true);
  const [archiveError, setArchiveError] = useState("");
  const [archiveItems, setArchiveItems] = useState<ArchiveSearchItem[]>([]);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");

  const loadIntel = useCallback(async (selectedDays: IntelWindowDays) => {
    setIntelLoading(true);
    setIntelError("");
    try {
      setIntel(await requestIntelPayload(selectedDays));
    } catch (err) {
      setIntelError(err instanceof Error ? err.message : "Terjadi gangguan jaringan saat memuat /api/intel.");
    } finally {
      setIntelLoading(false);
    }
  }, []);

  const runArchiveSearch = useCallback(async (params: ArchiveQueryParams) => {
    setArchiveLoading(true);
    setArchiveError("");
    try {
      const rows = await requestArchiveRows(params);
      setArchiveItems(rows);
      setStatusAnnouncement(
        params.q.trim()
          ? `Menampilkan ${rows.length} hasil arsip untuk kata kunci "${params.q.trim()}".`
          : `Menampilkan ${rows.length} item arsip terbaru dari PostgreSQL.`
      );
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : "Gagal terhubung ke server untuk memuat arsip.");
      setStatusAnnouncement("Pencarian arsip gagal.");
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    requestIntelPayload(days)
      .then((data) => {
        if (!active) return;
        setIntelError("");
        setIntel(data);
      })
      .catch((err) => {
        if (active) setIntelError(err instanceof Error ? err.message : "Gagal memuat /api/intel.");
      })
      .finally(() => {
        if (active) setIntelLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  useEffect(() => {
    let active = true;
    requestArchiveRows({ q: "", scope: "all", platform: "", kind: "", sentiment: "" })
      .then((rows) => {
        if (!active) return;
        setArchiveError("");
        setArchiveItems(rows);
        setStatusAnnouncement(`Menampilkan ${rows.length} item arsip terbaru dari PostgreSQL.`);
      })
      .catch((err) => {
        if (!active) return;
        setArchiveError(err instanceof Error ? err.message : "Gagal mencari arsip dari PostgreSQL.");
        setStatusAnnouncement("Pencarian arsip gagal.");
      })
      .finally(() => {
        if (active) setArchiveLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function handleFormSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void runArchiveSearch({
      q: queryText,
      scope,
      platform,
      kind: itemKind,
      sentiment,
    });
  }

  function handleQuickKeyword(term: string, targetScope: "all" | "social" | "news" = scope) {
    setSubTab("archive");
    setQueryText(term);
    if (targetScope !== scope) setScope(targetScope);
    if (targetScope === "news") {
      setPlatform("");
      setItemKind("");
    }
    void runArchiveSearch({
      q: term,
      scope: targetScope,
      platform: targetScope === "news" ? "" : platform,
      kind: targetScope === "news" ? "" : itemKind,
      sentiment,
    });
  }

  function handleResetFilters() {
    setQueryText("");
    setScope("all");
    setPlatform("");
    setItemKind("");
    setSentiment("");
    void runArchiveSearch({
      q: "",
      scope: "all",
      platform: "",
      kind: "",
      sentiment: "",
    });
  }

  const maxDailyTotal = Math.max(
    1,
    ...(intel?.dailySeries.map((d) => d.total) || [1])
  );
  const maxKeywordCount = Math.max(
    1,
    ...(intel?.topKeywords.map((k) => k.count) || [1])
  );

  const activeSubTabMeta = INTEL_SUB_TABS.find((t) => t.id === subTab) || INTEL_SUB_TABS[0];

  return (
    <div className="space-y-6">
      {/* SUB-TAB NAVIGATION & SHARED PERIOD CONTROLS */}
      <div className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Sub-halaman analitik"
            className="flex flex-wrap items-center gap-2"
          >
            {INTEL_SUB_TABS.map((tab) => {
              const active = subTab === tab.id;
              const Icon =
                tab.icon === "radar"
                  ? Sparkles
                  : tab.icon === "actors"
                  ? Users
                  : tab.icon === "network"
                  ? Share2
                  : Database;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs sm:text-sm transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                    active
                      ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                      : "bg-white/5 border border-white/15 text-[#d4d4de] hover:text-white hover:bg-white/12"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {subTab !== "archive" && (
            <div className="flex items-center flex-wrap gap-2">
              <div
                role="group"
                aria-label="Jendela waktu analisis"
                className="inline-flex items-center rounded-full border border-white/15 bg-white/5 p-0.5"
              >
                {INTEL_WINDOW_OPTIONS.map((opt) => {
                  const active = days === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        if (opt !== days) {
                          setIntelLoading(true);
                          setDays(opt);
                        }
                      }}
                      className={`px-3 py-1 rounded-full text-xs font-mono transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                        active
                          ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                          : "text-[#d4d4de] hover:text-white hover:bg-white/10"
                      }`}
                    >
                      {opt} Hari
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => void loadIntel(days)}
                disabled={intelLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono border border-white/15 bg-white/5 hover:bg-white/12 text-white cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${intelLoading ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>Hitung Ulang</span>
              </button>
            </div>
          )}
        </div>

        <p className="text-xs text-[#b8b8c0]">{activeSubTabMeta.hint}</p>
      </div>

      {/* TAB 1: SPIKE ALERT BANNER & KPI SUMMARY */}
      {subTab === "radar" && (
        <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[#f4ce15]" aria-hidden="true" />
              <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
                Radar Topik Lokal, Tren Harian &amp; Deteksi Lonjakan Isu
              </h2>
            </div>
          </div>

        {intelError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-rose-200 text-xs flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{intelError}</span>
          </div>
        )}

        {intel && (
          <>
            <div
              className={`rounded-xl p-4 border flex flex-wrap items-center justify-between gap-3 ${
                intel.spike.isSpike
                  ? intel.spike.severity === "critical"
                    ? "bg-rose-500/15 border-rose-400/45 text-rose-100"
                    : "bg-amber-500/12 border-amber-400/40 text-amber-100"
                  : "bg-emerald-500/10 border-emerald-400/30 text-emerald-100"
              }`}
            >
              <div className="flex items-start gap-3">
                {intel.spike.isSpike ? (
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-rose-300" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-300" aria-hidden="true" />
                )}
                <div className="space-y-1 text-xs">
                  <p className="font-mono font-semibold uppercase tracking-wider">
                    {intel.spike.isSpike
                      ? `LONJAKAN ISU TERDETEKSI (${intel.spike.ratio}x baseline)`
                      : "STATUS TRAFIK ISU STABIL"}
                  </p>
                  <p className="opacity-90">
                    24 jam terakhir: <strong>{intel.spike.recent24hCount}</strong> item negatif/alert
                    {" · "}Rata-rata 7 hari sebelumnya: <strong>{intel.spike.baselineDailyAvg}</strong>/hari.
                  </p>
                </div>
              </div>

              {intel.spike.topIssues.length > 0 && (
                <div className="flex items-center flex-wrap gap-1.5">
                  <span className="text-[11px] font-mono opacity-80">Pemicu 24j:</span>
                  {intel.spike.topIssues.map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleQuickKeyword(term)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-mono bg-black/25 hover:bg-black/40 border border-white/20 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      #{term}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-xl p-3.5 bg-[#222124]/80 border border-white/10">
                <p className="text-[11px] font-mono text-[#a2a2ad] uppercase">Data Dianalisis</p>
                <p className="text-xl font-mono font-semibold text-white mt-1">
                  {intel.totalAnalyzed}
                </p>
              </div>
              <div className="rounded-xl p-3.5 bg-[#222124]/80 border border-white/10">
                <p className="text-[11px] font-mono text-[#a2a2ad] uppercase">Arsip Media Berita</p>
                <p className="text-xl font-mono font-semibold text-sky-300 mt-1">
                  {intel.breakdown.news}
                </p>
              </div>
              <div className="rounded-xl p-3.5 bg-[#222124]/80 border border-white/10">
                <p className="text-[11px] font-mono text-[#a2a2ad] uppercase">Histori Sosmed</p>
                <p className="text-xl font-mono font-semibold text-fuchsia-300 mt-1">
                  {intel.breakdown.social}
                </p>
              </div>
              <div className="rounded-xl p-3.5 bg-[#222124]/80 border border-white/10">
                <p className="text-[11px] font-mono text-[#a2a2ad] uppercase">Negatif / Alert</p>
                <p className="text-xl font-mono font-semibold text-rose-300 mt-1">
                  {intel.breakdown.negative} ({intel.breakdown.alerts} alert)
                </p>
              </div>
            </div>

            {/* DAILY TREND CHART + WORD CLOUD */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1">
              <figure className="rounded-xl p-4 bg-[#222124]/75 border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#d4d4de] flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
                    <span>Tren Volume Harian ({intel.days} Hari WIB)</span>
                  </h3>
                  <div className="flex items-center gap-2 text-[11px] text-[#a2a2ad]">
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-rose-400" aria-hidden="true" /> Negatif
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-slate-400" aria-hidden="true" /> Netral
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2 h-2 rounded-xs bg-emerald-400" aria-hidden="true" /> Positif
                    </span>
                  </div>
                </div>

                <div
                  className="h-36 flex items-end gap-1.5 pt-2 px-1 border-b border-white/12"
                  aria-hidden="true"
                >
                  {intel.dailySeries.map((day) => {
                    const heightPct = Math.max(
                      day.total > 0 ? 10 : 2,
                      Math.round((day.total / maxDailyTotal) * 100)
                    );
                    const negFlex = day.negative;
                    const neuFlex = day.neutral;
                    const posFlex = day.positive;
                    return (
                      <div
                        key={day.date}
                        title={`${formatDmyDate(day.date)}: total ${day.total} (negatif ${day.negative}, netral ${day.neutral}, positif ${day.positive})`}
                        className="flex-1 min-w-0 h-full flex flex-col justify-end items-center group"
                      >
                        <div
                          style={{ height: `${heightPct}%` }}
                          className={`w-full ${intel.dailySeries.length === 1 ? "max-w-14" : "max-w-6"} rounded-t-sm overflow-hidden flex flex-col-reverse bg-white/8 transition-all`}
                        >
                          {posFlex > 0 && (
                            <div style={{ flexGrow: posFlex }} className="bg-emerald-400/85" />
                          )}
                          {neuFlex > 0 && (
                            <div style={{ flexGrow: neuFlex }} className="bg-slate-400/65" />
                          )}
                          {negFlex > 0 && (
                            <div style={{ flexGrow: negFlex }} className="bg-rose-400/90" />
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between text-[11px] font-mono text-[#8f8f99]">
                  <span>{formatDmyDate(intel.dailySeries[0]?.date || "")}</span>
                  <span>
                    {intel.dailySeries.length > 1
                      ? formatDmyDate(intel.dailySeries[intel.dailySeries.length - 1]?.date || "")
                      : "Jendela 24 Jam Terakhir (WIB)"}
                  </span>
                </div>
                <figcaption className="text-[11px] text-[#a2a2ad]">
                  Distribusi volume berita dan percakapan media sosial harian berdasarkan tanggal publikasi WIB.
                </figcaption>
                <ul className="sr-only">
                  {intel.dailySeries
                    .filter((d) => d.total > 0)
                    .map((d) => (
                      <li key={d.date}>
                        Tanggal {formatDmyDate(d.date)}: {d.total} item ({d.negative} negatif, {d.neutral} netral, {d.positive} positif)
                      </li>
                    ))}
                </ul>
              </figure>

              <div className="rounded-xl p-4 bg-[#222124]/75 border border-white/10 space-y-3">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#d4d4de] flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#f4ce15]" aria-hidden="true" />
                  <span>Word Cloud Topik &amp; Frasa Populer (Klik untuk Cari)</span>
                </h3>

                <div className="flex flex-wrap gap-2">
                  {intel.topKeywords.slice(0, 18).map((kw) => {
                    const style = SENTIMENT_BADGE[kw.dominantSentiment];
                    const scale = kw.count / maxKeywordCount;
                    const textSize =
                      scale > 0.65 ? "text-sm font-semibold" : scale > 0.3 ? "text-xs font-medium" : "text-[11px]";
                    return (
                      <button
                        key={kw.term}
                        type="button"
                        onClick={() => handleQuickKeyword(kw.term)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${style.chipClass} ${textSize}`}
                      >
                        <span>{kw.term}</span>
                        <span className="font-mono opacity-80 text-[10px]">
                          {kw.count} · {style.label}
                        </span>
                      </button>
                    );
                  })}
                  {intel.topKeywords.length === 0 && (
                    <p className="text-xs text-[#9e9ea9]">Belum ada cukup kata kunci terindeks.</p>
                  )}
                </div>

                {intel.topBigrams.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <p className="text-[11px] font-mono text-[#9e9ea9] uppercase">
                      Frasa Isu (Bigram):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {intel.topBigrams.slice(0, 8).map((bg) => (
                        <button
                          key={bg.term}
                          type="button"
                          onClick={() => handleQuickKeyword(bg.term)}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-mono bg-white/5 hover:bg-white/12 border border-white/12 text-[#e4e4ec] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          &ldquo;{bg.term}&rdquo; ({bg.count})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </section>
      )}

      {/* TAB 2: CONTRIBUTORS & ANOMALY DETECTION */}
      {subTab === "actors" && (
        <>
          {intelError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-rose-200 text-xs flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{intelError}</span>
            </div>
          )}
          {intelLoading && !intel && (
            <div className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-6 text-xs text-[#b8b8c0]">
              Memuat data aktor &amp; akun aktif...
            </div>
          )}
          {intel && (
            <IntelContributorsSection
              days={intel.days}
              topPortals={intel.contributors?.topPortals || []}
              topVoices={intel.contributors?.topVoices || []}
              topTargets={intel.contributors?.topTargets || []}
              duplicateClusters={intel.anomalies?.duplicateClusters || []}
              frequencySpikes={intel.anomalies?.frequencySpikes || []}
              onInspectQuery={(term, targetScope) => handleQuickKeyword(term, targetScope)}
            />
          )}
        </>
      )}

      {/* TAB 3: SOCIAL NETWORK GRAPH (SNA) */}
      {subTab === "network" && (
        <>
          {intelError && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-rose-200 text-xs flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{intelError}</span>
            </div>
          )}
          {intelLoading && !intel && (
            <div className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-6 text-xs text-[#b8b8c0]">
              Memuat peta jejaring (SNA)...
            </div>
          )}
          {intel?.network && (
            <IntelNetworkGraph
              days={intel.days}
              socialGraph={intel.network.social}
              ecosystemGraph={intel.network.ecosystem}
              onInspectQuery={(term, targetScope) => handleQuickKeyword(term, targetScope)}
            />
          )}
        </>
      )}

      {/* TAB 4: UNIFIED ARCHIVE FTS SEARCH + RESPONSIVE TABLE */}
      {subTab === "archive" && (
      <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Database className="w-4 h-4 text-sky-300" aria-hidden="true" />
            <h2 id={formHeadingId} className="text-sm font-medium tracking-tight text-[#f4f4f6]">
              Pencarian Arsip Histori Berita &amp; Media Sosial (Indonesian FTS)
            </h2>
          </div>
          {intel?.mentionsStats && (
            <p className="text-xs font-mono text-[#b8b8c0]">
              Total tersimpan: {intel.mentionsStats.total} mention sosmed &amp; {intel.breakdown.news} berita
            </p>
          )}
        </div>

        <search>
          <form
            aria-labelledby={formHeadingId}
            onSubmit={handleFormSubmit}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="lg:col-span-2 flex flex-col gap-1.5">
                <label htmlFor={qInputId} className="text-xs font-mono text-[#d4d4de]">
                  Kata Kunci Isu / Akun (Full-Text Indonesia)
                </label>
                <input
                  id={qInputId}
                  name="q"
                  type="search"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                      e.preventDefault();
                    }
                  }}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="search"
                  placeholder="cth. sertipikat, ptsl, situ rompong, antri"
                  className="w-full min-h-12 px-3.5 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white placeholder:text-[#8f8f99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor={scopeSelectId} className="text-xs font-mono text-[#d4d4de]">
                  Sumber Data
                </label>
                <select
                  id={scopeSelectId}
                  name="scope"
                  value={scope}
                  onChange={(e) => setScope(e.target.value as "all" | "social" | "news")}
                  className="w-full min-h-12 px-3 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <option value="all">Semua (Berita + Sosmed)</option>
                  <option value="social">Media Sosial Saja</option>
                  <option value="news">Portal Berita Saja</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor={platformSelectId} className="text-xs font-mono text-[#d4d4de]">
                  Platform Sosmed
                </label>
                <select
                  id={platformSelectId}
                  name="platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  disabled={scope === "news"}
                  className="w-full min-h-12 px-3 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <option value="">Semua Platform</option>
                  <option value="youtube">YouTube</option>
                  <option value="instagram">Instagram</option>
                  <option value="threads">Threads</option>
                  <option value="facebook">Facebook</option>
                  <option value="tiktok">TikTok</option>
                  <option value="twitter">X / Twitter</option>
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor={sentimentSelectId} className="text-xs font-mono text-[#d4d4de]">
                  Sentimen
                </label>
                <select
                  id={sentimentSelectId}
                  name="sentiment"
                  value={sentiment}
                  onChange={(e) => setSentiment(e.target.value)}
                  className="w-full min-h-12 px-3 py-2.5 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <option value="">Semua Sentimen</option>
                  <option value="negatif">Negatif</option>
                  <option value="netral">Netral</option>
                  <option value="positif">Positif</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-col gap-1.5 min-w-44">
                <label htmlFor={kindSelectId} className="text-xs font-mono text-[#d4d4de]">
                  Jenis Item Sosmed
                </label>
                <select
                  id={kindSelectId}
                  name="kind"
                  value={itemKind}
                  onChange={(e) => setItemKind(e.target.value)}
                  disabled={scope === "news"}
                  className="min-h-12 px-3 py-2 rounded-xl bg-[#222124] border border-white/25 text-base sm:text-sm text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <option value="">Semua Jenis</option>
                  <option value="post">Post / Video</option>
                  <option value="comment">Komentar</option>
                  <option value="reply">Balasan Thread</option>
                  <option value="mention">Mention Publik</option>
                </select>
              </div>

              <div className="flex items-center flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-12 px-4 py-2.5 rounded-xl text-xs font-mono border border-white/20 bg-white/5 hover:bg-white/12 text-[#d4d4de] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  Reset Filter
                </button>
                <button
                  type="submit"
                  disabled={archiveLoading}
                  className="inline-flex items-center gap-2 min-h-12 px-5 py-2.5 rounded-xl text-xs font-mono font-semibold bg-[#f4f4f6] hover:bg-white text-[#222124] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>{archiveLoading ? "Mencari..." : "Cari Arsip"}</span>
                </button>
              </div>
            </div>
          </form>
        </search>

        <p role="status" aria-live="polite" className="text-xs font-mono text-[#b8b8c0]">
          {statusAnnouncement}
        </p>

        {archiveError && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-rose-500/12 border border-rose-400/35 text-rose-200 text-xs flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{archiveError}</span>
          </div>
        )}

        <div
          tabIndex={0}
          role="region"
          aria-labelledby={tableCaptionId}
          className="intel-table-wrap rounded-xl border border-white/12 bg-[#222124]/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <table className="intel-table text-left text-xs">
            <caption id={tableCaptionId} className="sr-only">
              Hasil pencarian arsip berita media massa dan histori media sosial Command Center
            </caption>
            <thead>
              <tr className="border-b border-white/12 text-[11px] font-mono uppercase tracking-wider text-[#b8b8c0]">
                <th scope="col" className="px-3.5 py-3">Aktor / Media</th>
                <th scope="col" className="px-3.5 py-3">Platform</th>
                <th scope="col" className="px-3.5 py-3">Sentimen</th>
                <th scope="col" className="px-3.5 py-3">Konten &amp; Konteks</th>
                <th scope="col" className="px-3.5 py-3 whitespace-nowrap">Waktu WIB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {archiveItems.map((item) => {
                const sent = SENTIMENT_BADGE[item.sentiment];
                const safeHref = sanitizeExternalHttpUrl(item.url);
                return (
                  <tr key={item.id} className="hover:bg-white/[0.03] align-top">
                    <th scope="row" className="px-3.5 py-3 font-medium text-white min-w-36">
                      <div className="space-y-0.5">
                        <span className="block break-words">{item.author}</span>
                        {item.replyToHandle && (
                          <span className="block text-[11px] font-mono text-[#a2a2ad]">
                            ke {item.replyToHandle}
                          </span>
                        )}
                      </div>
                    </th>
                    <td className="px-3.5 py-3 font-mono text-[#d4d4de] whitespace-nowrap">
                      {item.platform} ({item.itemKind})
                    </td>
                    <td className="px-3.5 py-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-mono ${sent.badgeClass}`}
                        >
                          {item.isAlert && <AlertTriangle className="w-3 h-3" aria-hidden="true" />}
                          <span>{sent.label}{item.isAlert ? " · ALERT" : ""}</span>
                        </span>
                        {item.sentimentSource === "ai" && (
                          <span className="px-2 py-0.5 rounded-full border border-violet-400/35 bg-violet-500/15 text-violet-200 font-mono text-[10px]">
                            AI Gemini
                          </span>
                        )}
                        {item.kaswilBadge && (
                          <span className="px-2 py-0.5 rounded-full border border-sky-400/35 bg-sky-500/15 text-sky-200 font-mono text-[10px]">
                            {item.kaswilBadge}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3.5 py-3 text-[#e4e4ec] min-w-64 max-w-xl">
                      <p className="line-clamp-3 break-words">{item.text}</p>
                      {item.aiReason && (
                        <p className="text-[11px] font-mono text-violet-200/90 mt-1">
                          Analisa AI: {item.aiReason}
                        </p>
                      )}
                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 mt-1.5 text-[11px] font-mono text-sky-300 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                          <span>Buka Sumber</span>
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                    </td>
                    <td className="px-3.5 py-3 font-mono text-[#b8b8c0] whitespace-nowrap">
                      {formatDmyDateTime(item.publishedAt)}
                    </td>
                  </tr>
                );
              })}
              {!archiveLoading && archiveItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-xs text-[#a2a2ad]">
                    Tidak ada arsip yang cocok dengan filter pencarian saat ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      )}
    </div>
  );
}
