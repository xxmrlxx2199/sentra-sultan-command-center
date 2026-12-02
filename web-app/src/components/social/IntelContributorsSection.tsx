"use client";

import React from "react";
import {
  AlertTriangle,
  Copy,
  Newspaper,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import type {
  IntelActorStat,
  IntelDuplicateCluster,
  IntelFrequencyAnomaly,
  IntelTargetStat,
} from "@/lib/intel-analytics";

interface IntelContributorsSectionProps {
  days: number;
  topPortals: IntelActorStat[];
  topVoices: IntelActorStat[];
  topTargets: IntelTargetStat[];
  duplicateClusters: IntelDuplicateCluster[];
  frequencySpikes: IntelFrequencyAnomaly[];
  onInspectQuery: (term: string, scope: "all" | "news" | "social") => void;
}

const SENTIMENT_STYLE: Record<
  "positif" | "netral" | "negatif",
  { label: string; badgeClass: string }
> = {
  negatif: {
    label: "Negatif",
    badgeClass: "bg-rose-500/15 border-rose-400/40 text-rose-200",
  },
  positif: {
    label: "Positif",
    badgeClass: "bg-emerald-500/15 border-emerald-400/40 text-emerald-200",
  },
  netral: {
    label: "Netral",
    badgeClass: "bg-white/10 border-white/20 text-[#d4d4de]",
  },
};

function extractSearchPhrase(sampleText: string): string {
  return sampleText
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/@[a-z0-9._-]+/gi, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 3)
    .slice(0, 4)
    .join(" ");
}

function ActorLeaderboardColumn({
  title,
  icon,
  items,
  emptyLabel,
  scope,
  onInspectQuery,
}: {
  title: string;
  icon: React.ReactNode;
  items: IntelActorStat[];
  emptyLabel: string;
  scope: "news" | "social";
  onInspectQuery: (term: string, scope: "all" | "news" | "social") => void;
}) {
  const maxCount = Math.max(1, ...items.map((item) => item.count));

  return (
    <div className="rounded-xl p-4 bg-[#222124]/75 border border-white/10 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-mono uppercase tracking-wider text-[#d4d4de] flex items-center gap-1.5">
          {icon}
          <span>{title}</span>
        </h3>
        <span className="text-[11px] font-mono text-[#8f8f99]">Klik untuk filter</span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-[#9e9ea9] py-3">{emptyLabel}</p>
      ) : (
        <ul className="space-y-2.5">
          {items.map((item, idx) => {
            const sent = SENTIMENT_STYLE[item.dominantSentiment];
            const barWidth = Math.max(10, Math.round((item.count / maxCount) * 100));
            return (
              <li key={`${scope}-${item.actor}`}>
                <button
                  type="button"
                  onClick={() => onInspectQuery(item.actor, scope)}
                  className="w-full text-left rounded-lg p-2.5 bg-white/[0.03] hover:bg-white/[0.08] border border-white/8 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-white truncate">
                      <span className="font-mono text-[#8f8f99] mr-1.5">#{idx + 1}</span>
                      {item.actor}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono ${sent.badgeClass}`}>
                        {sent.label}
                      </span>
                      <span className="font-mono font-semibold text-[#f4ce15] text-[11px]">
                        {item.count}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1.5 flex items-center gap-2">
                    <div
                      className="h-1.5 flex-1 rounded-full bg-white/8 overflow-hidden"
                      aria-hidden="true"
                    >
                      <div
                        style={{ width: `${barWidth}%` }}
                        className="h-full flex rounded-full overflow-hidden"
                      >
                        {item.positive > 0 && (
                          <div style={{ flexGrow: item.positive }} className="bg-emerald-400/85" />
                        )}
                        {item.neutral > 0 && (
                          <div style={{ flexGrow: item.neutral }} className="bg-slate-400/65" />
                        )}
                        {item.negative > 0 && (
                          <div style={{ flexGrow: item.negative }} className="bg-rose-400/90" />
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-[#a2a2ad] shrink-0">
                      {item.negative > 0 ? `${item.negative} neg (${item.negativeShare}%)` : `${item.positive} pos`}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function IntelContributorsSection({
  days,
  topPortals,
  topVoices,
  topTargets,
  duplicateClusters,
  frequencySpikes,
  onInspectQuery,
}: IntelContributorsSectionProps) {
  const hasAnomalies = duplicateClusters.length > 0 || frequencySpikes.length > 0;

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <Users className="w-4 h-4 text-sky-300" aria-hidden="true" />
          <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
            Top Kontributor Media, Akun Vokal &amp; Deteksi Pola Tidak Wajar ({days} Hari)
          </h2>
        </div>
        <span className="text-[11px] font-mono text-[#b8b8c0]">
          Analisis otomatis Node.js &amp; SQL (tanpa kuota AI)
        </span>
      </div>

      {/* TOP MEDIA & TOP VOICES LEADERBOARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <ActorLeaderboardColumn
          title={`Top Media Berita (${topPortals.length})`}
          icon={<Newspaper className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />}
          items={topPortals}
          emptyLabel="Belum ada portal berita pada rentang waktu ini."
          scope="news"
          onInspectQuery={onInspectQuery}
        />

        <div className="space-y-3">
          <ActorLeaderboardColumn
            title={`Top Akun Sosmed Publik / Vokal (${topVoices.length})`}
            icon={<Users className="w-3.5 h-3.5 text-fuchsia-300" aria-hidden="true" />}
            items={topVoices}
            emptyLabel="Belum ada akun warga teridentifikasi pada rentang waktu ini."
            scope="social"
            onInspectQuery={onInspectQuery}
          />

          {topTargets.length > 0 && (
            <div className="rounded-xl px-4 py-3 bg-[#222124]/75 border border-white/10 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-[#a2a2ad] uppercase">
                Target Mention:
              </span>
              {topTargets.map((target) => (
                <button
                  key={target.target}
                  type="button"
                  onClick={() => onInspectQuery(target.target, "social")}
                  className="px-2.5 py-1 rounded-full text-[11px] font-mono border border-white/15 bg-white/5 hover:bg-white/12 text-[#e4e4ec] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {target.target} ({target.count})
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ANOMALY DETECTION: COPY-PASTE CLUSTERS & BURST ACCOUNTS */}
      <div className="rounded-xl p-4 bg-[#222124]/75 border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-mono uppercase tracking-wider text-[#d4d4de] flex items-center gap-1.5">
            {hasAnomalies ? (
              <ShieldAlert className="w-4 h-4 text-amber-300" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-300" aria-hidden="true" />
            )}
            <span>Deteksi Narasi Duplikat (Copy-Paste) &amp; Anomali Frekuensi</span>
          </h3>
          <span className="text-[11px] font-mono text-[#a2a2ad]">
            {duplicateClusters.length} klaster mirip · {frequencySpikes.length} lonjakan akun
          </span>
        </div>

        {!hasAnomalies ? (
          <p className="text-xs text-emerald-200/90 bg-emerald-500/10 border border-emerald-400/25 rounded-lg px-3.5 py-2.5">
            Tidak ditemukan komentar copy-paste berulang atau akun dengan lonjakan frekuensi spam pada jendela {days} hari.
          </p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {duplicateClusters.map((cluster) => {
              const sent = SENTIMENT_STYLE[cluster.sentiment];
              const searchQuery = extractSearchPhrase(cluster.sampleText);
              return (
                <div
                  key={cluster.id}
                  className="rounded-lg p-3.5 bg-amber-500/8 border border-amber-400/30 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-amber-200">
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {cluster.similarityPct >= 99 ? "100% Identik" : `Mirip ${cluster.similarityPct}%`} · {cluster.count}x ({cluster.distinctActors} akun)
                      </span>
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono ${sent.badgeClass}`}>
                      {sent.label}
                    </span>
                  </div>
                  <p className="text-[#e4e4ec] italic line-clamp-2 break-words">
                    &ldquo;{cluster.sampleText}&rdquo;
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#b8b8c0]">
                    <span className="font-mono truncate">
                      {cluster.platforms.join(", ")}
                      {cluster.actors.length > 0 ? ` · ${cluster.actors.join(", ")}` : ""}
                    </span>
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => onInspectQuery(searchQuery, "social")}
                        className="px-2.5 py-1 rounded-md font-mono bg-white/8 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
                      >
                        Cek di Arsip
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {frequencySpikes.map((spike) => {
              const sent = SENTIMENT_STYLE[spike.dominantSentiment];
              return (
                <div
                  key={`freq-${spike.actor}`}
                  className="rounded-lg p-3.5 bg-rose-500/8 border border-rose-400/30 space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-rose-200">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{spike.actor}</span>
                    </span>
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-mono ${sent.badgeClass}`}>
                      {spike.reason}
                    </span>
                  </div>
                  <p className="text-[#e4e4ec] line-clamp-2 break-words">
                    {spike.sampleText}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#b8b8c0]">
                    <span className="font-mono">
                      Total {spike.count} item ({spike.negative} negatif) · {spike.platforms.join(", ")}
                    </span>
                    <button
                      type="button"
                      onClick={() => onInspectQuery(spike.actor, "social")}
                      className="px-2.5 py-1 rounded-md font-mono bg-white/8 hover:bg-white/15 border border-white/15 text-white cursor-pointer"
                    >
                      Lacak Akun
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
