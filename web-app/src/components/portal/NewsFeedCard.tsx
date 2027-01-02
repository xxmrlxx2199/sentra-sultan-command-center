"use client";

import React from "react";
import {
  Check,
  ExternalLink,
  MessageCircle,
  RotateCcw,
  Share2,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime } from "@/lib/wib-time";
import {
  classifyNewsKaswil,
  KASWIL_DEFINITIONS,
  resolveSelectedKaswilValue,
} from "@/lib/kaswil-classification";
import type { KaswilOverrideValue, NewsItem } from "@/types/news";

interface NewsFeedCardProps {
  item: NewsItem;
  canMutate: boolean;
  onSetStatus: (id: string, status: "active" | "resolved") => void;
  onSetKaswil?: (id: string, kaswilOverride: KaswilOverrideValue | "auto") => void;
  onDelete: (id: string) => void;
}

export default function NewsFeedCard({
  item,
  canMutate,
  onSetStatus,
  onSetKaswil,
  onDelete,
}: NewsFeedCardProps) {
  const isHigh = item.sentiment === "negatif" && item.severity === "tinggi";
  const isMed = item.sentiment === "negatif" && item.severity === "sedang";
  const isLow = item.sentiment === "negatif" && item.severity === "rendah";
  const isPos = item.sentiment === "positif";
  const hasMetrics = item.metrics.likes + item.metrics.shares + item.metrics.comments > 0;
  const kaswilInfo = classifyNewsKaswil(item);
  const kaswilTooltip =
    kaswilInfo.matchedLocations.length > 0
      ? [
          `Wilayah terdeteksi: ${kaswilInfo.matchedLocations.map((m) => m.label).join(", ")}`,
          kaswilInfo.ambiguousNote,
        ]
          .filter(Boolean)
          .join(" • ")
      : kaswilInfo.ambiguousNote || "Isu tingkat Kota Tangerang Selatan / Lintas Kaswil";

  return (
    <article
      className={`rounded-xl p-5 transition-all duration-200 border bg-[#29282c]/85 backdrop-blur-md hover:bg-[#2f2e34] ${
        isHigh
          ? "border-l-4 border-l-rose-400 border-white/10"
          : isMed
            ? "border-l-4 border-l-amber-400 border-white/10"
            : isLow
              ? "border-l-4 border-l-yellow-300 border-white/10"
              : isPos
                ? "border-l-4 border-l-[#379777] border-white/10"
                : "border-l-4 border-l-[#9898a2] border-white/10"
      }`}
    >
      <div className="flex flex-col md:flex-row items-start justify-between gap-4">
        <div className="flex-1 space-y-2">
          <div className="flex items-center flex-wrap gap-2 text-[11px]">
            <span className="font-medium text-[#f0f2f0]">{item.sourceName}</span>
            <span className="text-white/20">•</span>
            <span className="text-[#9898a2] font-mono">{item.platform}</span>

            {item.mediaScope === "lokal" && (
              <span className="px-2 py-0.5 rounded-full border border-white/15 text-[#d4d4dc] font-mono text-[10px]">
                Lokal Tangsel
              </span>
            )}
            {item.mediaScope === "nasional" && (
              <span className="px-2 py-0.5 rounded-full border border-white/15 text-[#d4d4dc] font-mono text-[10px]">
                Nasional
              </span>
            )}

            {canMutate && onSetKaswil ? (
              <select
                value={resolveSelectedKaswilValue(item, kaswilInfo)}
                onChange={(e) =>
                  onSetKaswil(item.id, e.target.value as KaswilOverrideValue | "auto")
                }
                title={kaswilTooltip}
                aria-label={`Ubah wilayah Kaswil untuk ${item.title}`}
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 cursor-pointer transition-colors ${
                  kaswilInfo.isGeneralCity
                    ? "bg-[#222124] text-[#b8b8c2] border-white/15 hover:border-white/35"
                    : "bg-sky-500/15 text-sky-200 border-sky-400/35 hover:border-sky-300"
                }`}
              >
                {!item.kaswilOverride && kaswilInfo.kaswils.length > 1 && (
                  <option value="auto" className="bg-[#222124] text-white">
                    {kaswilInfo.badgeLabel}
                  </option>
                )}
                {KASWIL_DEFINITIONS.map((def) => (
                  <option key={def.id} value={String(def.id)} className="bg-[#222124] text-white">
                    {def.code}: {def.shortLabel}
                  </option>
                ))}
                <option value="umum" className="bg-[#222124] text-white">
                  Umum / Kota Tangsel
                </option>
                {item.kaswilOverride && (
                  <option value="auto" className="bg-[#222124] text-white">
                    Reset ke Deteksi Sistem
                  </option>
                )}
              </select>
            ) : (
              <span
                title={kaswilTooltip}
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] border ${
                  kaswilInfo.isGeneralCity
                    ? "bg-white/5 text-[#b8b8c2] border-white/12"
                    : "bg-sky-500/15 text-sky-200 border-sky-400/35"
                }`}
              >
                {kaswilInfo.badgeLabel}
              </span>
            )}

            {item.sentiment === "negatif" && (
              <span
                className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                  isHigh
                    ? "bg-rose-500/15 text-rose-300 border border-rose-400/35"
                    : isMed
                      ? "bg-amber-500/15 text-amber-300 border border-amber-400/35"
                      : "bg-yellow-500/15 text-yellow-200 border border-yellow-400/35"
                }`}
              >
                {isHigh ? "Perhatian Tinggi" : isMed ? "Perhatian Sedang" : "Perhatian Rendah"}
              </span>
            )}
            {item.sentiment === "positif" && (
              <span className="px-2 py-0.5 rounded-full font-mono text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-400/35">
                Positif
              </span>
            )}
            {item.sentiment === "netral" && (
              <span className="px-2 py-0.5 rounded-full font-mono text-[10px] bg-white/8 text-[#a6a6b0] border border-white/15">
                Netral
              </span>
            )}
            {item.sentimentSource === "ai" && (
              <span
                title={item.aiReason || "Sentimen dinilai otomatis oleh Gemini AI (Google AI Studio)"}
                className="px-2 py-0.5 rounded-full font-mono text-[10px] bg-violet-500/15 text-violet-200 border border-violet-400/35"
              >
                AI Gemini
              </span>
            )}

            {item.status === "resolved" && (
              <span className="px-2 py-0.5 rounded-full font-mono text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-400/35">
                SELESAI
              </span>
            )}

            <span className="text-white/20">•</span>
            <span className="text-[#9898a2] font-mono text-[10px]">{formatDmyDateTime(item.publishedAt)}</span>
          </div>

          <h3 className="text-sm sm:text-base font-medium text-white tracking-tight leading-snug">
            <a
              href={sanitizeExternalHttpUrl(item.sourceUrl) || "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline hover:text-[#f4ce15] inline-flex items-center gap-1.5 transition-colors"
            >
              {item.title}
              <ExternalLink className="w-3.5 h-3.5 text-[#9898a2] shrink-0" />
            </a>
          </h3>

          <p className="text-xs text-[#b8b8c2] leading-relaxed">{item.summary}</p>

          {item.aiReason && (
            <p className="text-[11px] text-violet-200/90 font-mono">
              Analisa AI: {item.aiReason}
            </p>
          )}

          {item.followUpNote && (
            <div className="text-xs bg-[#222124]/80 border border-white/10 rounded-lg p-2.5 text-[#d4d4dc] flex items-start gap-2 mt-2">
              <span className="font-mono text-[#f4ce15] shrink-0 text-[11px]">Rekomendasi:</span>
              <span>{item.followUpNote}</span>
            </div>
          )}
        </div>

        {(hasMetrics || canMutate) && (
          <div className="flex md:flex-col items-center md:items-end justify-between w-full md:w-auto gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-white/10">
            {hasMetrics && (
              <div className="flex items-center gap-3 text-xs font-mono text-[#9898a2]">
                <div className="flex items-center gap-1" title="Likes">
                  <ThumbsUp className="w-3 h-3" />
                  <span>{item.metrics.likes.toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-1" title="Shares">
                  <Share2 className="w-3 h-3" />
                  <span>{item.metrics.shares.toLocaleString()}</span>
                </div>
                <div className="flex items-center gap-1 text-[#d4d4dc]" title="Komentar">
                  <MessageCircle className="w-3 h-3" />
                  <span>{item.metrics.comments.toLocaleString()}</span>
                </div>
              </div>
            )}

            {canMutate && (
              <div className="flex items-center gap-1.5">
                {item.status === "resolved" ? (
                  <button
                    onClick={() => onSetStatus(item.id, "active")}
                    className="text-xs bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 px-2.5 py-1 rounded-full transition-colors cursor-pointer flex items-center gap-1"
                    title="Buka kembali ke Pantauan Aktif"
                  >
                    <RotateCcw className="w-3 h-3 text-amber-300" />
                    <span>Buka Kembali</span>
                  </button>
                ) : (
                  <button
                    onClick={() => onSetStatus(item.id, "resolved")}
                    className="text-xs bg-white/8 hover:bg-emerald-500/20 text-[#f0f2f0] border border-white/15 hover:border-emerald-400/40 px-2.5 py-1 rounded-full transition-colors cursor-pointer flex items-center gap-1"
                    title="Tandai Sudah Ditangani"
                  >
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Selesai</span>
                  </button>
                )}

                <button
                  onClick={() => onDelete(item.id)}
                  className="p-1.5 bg-white/5 hover:bg-rose-500/20 text-[#9898a2] hover:text-rose-300 border border-white/12 hover:border-rose-400/40 rounded-full transition-colors cursor-pointer"
                  title="Hapus"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
