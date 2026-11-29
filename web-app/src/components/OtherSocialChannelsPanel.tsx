"use client";

import React, { useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, AtSign, PlusCircle, RefreshCw, Share2 } from "lucide-react";
import ChannelConfigBox from "@/components/social/ChannelConfigBox";
import FbPagePublisherPanel from "@/components/social/FbPagePublisherPanel";
import TrackedPostsSection, {
  OTHER_PLATFORM_META,
} from "@/components/social/TrackedPostsSection";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import type { InstagramPostItem } from "@/app/api/instagram/route";
import type { LiveChannelState } from "@/app/api/social-other/route";
import type { TrackedSocialPost } from "@/lib/social-storage";

interface OtherSocialChannelsPanelProps {
  facebook: LiveChannelState | null;
  threads: LiveChannelState | null;
  igPosts?: InstagramPostItem[];
  trackedPosts: TrackedSocialPost[];
  loading: boolean;
  error: string;
  userRole: "admin" | "operator" | "viewer" | null;
  serverlessEnvironment: boolean;
  onRefresh: () => void;
  onTrackedPostsChange: (items: TrackedSocialPost[]) => void;
}

export default function OtherSocialChannelsPanel({
  facebook,
  threads,
  igPosts = [],
  trackedPosts,
  loading,
  error,
  userRole,
  serverlessEnvironment,
  onRefresh,
  onTrackedPostsChange,
}: OtherSocialChannelsPanelProps) {
  const isAdmin = userRole === "admin";
  const canMutate = userRole === "admin" || userRole === "operator";

  const [openConfigTarget, setOpenConfigTarget] = useState<"facebook" | "threads" | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showFbPublisher, setShowFbPublisher] = useState(false);
  const [mentionFilter, setMentionFilter] = useState<"all" | "Negatif" | "Positif" | "Netral">("all");

  const threadsPublicMentions = useMemo(() => threads?.publicMentions || [], [threads?.publicMentions]);
  const filteredMentions = useMemo(() => {
    if (mentionFilter === "all") return threadsPublicMentions;
    return threadsPublicMentions.filter((m) => m.sentiment === mentionFilter);
  }, [threadsPublicMentions, mentionFilter]);

  const trackedCounts = useMemo(
    () => ({
      all: trackedPosts.length,
      facebook: trackedPosts.filter((p) => p.platform === "facebook").length,
      threads: trackedPosts.filter((p) => p.platform === "threads").length,
      tiktok: trackedPosts.filter((p) => p.platform === "tiktok").length,
      twitter: trackedPosts.filter((p) => p.platform === "twitter").length,
    }),
    [trackedPosts]
  );

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Share2 className="w-4 h-4 text-cyan-300" />
          <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
            Kanal Lintas Platform: Facebook, Threads, TikTok &amp; X ({trackedPosts.length} Pantauan)
          </h2>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {canMutate && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#f4f4f6] hover:bg-white text-[#222124] cursor-pointer transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{showAddForm ? "Tutup Form" : "Tambah Link TikTok / X / FB"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/8 hover:bg-white/15 border border-white/12 text-[#f4f4f6] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh Kanal Lain</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Official Platform Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Facebook */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">
                {facebook?.status === "connected" ? "Facebook Page" : "Facebook"}
              </p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">
                {facebook?.accountName || "Kantah Tangerang Selatan"}
              </p>
            </div>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                facebook?.status === "connected"
                  ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                  : facebook?.status === "error"
                    ? "bg-rose-500/15 border-rose-400/35 text-rose-300"
                    : "bg-blue-500/15 border-blue-400/30 text-blue-200"
              }`}
            >
              {facebook?.status === "connected"
                ? "LIVE PAGE API"
                : facebook?.status === "error"
                  ? "TOKEN ERROR"
                  : "PROFIL AKTIF"}
            </span>
          </div>

          {facebook?.status !== "connected" && (
            <p className="text-[10px] font-mono text-blue-200/80 truncate">
              Pantauan Manual • Profil Pribadi
            </p>
          )}

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>
              {facebook?.status === "connected"
                ? `${(facebook.followersCount ?? 0).toLocaleString("id-ID")} Pengikut • ${facebook.posts.length} Post`
                : `${trackedCounts.facebook} Pantauan Tercatat`}
            </span>
            <div className="flex items-center gap-2">
              {canMutate && (
                <button
                  type="button"
                  onClick={() => setShowFbPublisher((v) => !v)}
                  className="text-sky-300 hover:text-sky-200 underline cursor-pointer"
                >
                  {showFbPublisher ? "Tutup Post" : "Mirror / Post"}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setOpenConfigTarget((t) => (t === "facebook" ? null : "facebook"))}
                  className="text-blue-300 hover:text-blue-200 underline cursor-pointer"
                >
                  Atur
                </button>
              )}
              <a
                href={sanitizeExternalHttpUrl(facebook?.profileUrl) || OTHER_PLATFORM_META.facebook.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[#d4d4dc] hover:text-white"
              >
                Buka <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Threads */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Threads</p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">
                {threads?.handle || "@kantahtangsel"}
              </p>
            </div>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                threads?.status === "connected"
                  ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                  : threads?.status === "error"
                    ? "bg-rose-500/15 border-rose-400/35 text-rose-300"
                    : "bg-white/10 border-white/25 text-[#e2e2ea]"
              }`}
            >
              {threads?.status === "connected"
                ? "LIVE THREADS"
                : threads?.status === "error"
                  ? "TOKEN ERROR"
                  : "SIAP TOKEN META"}
            </span>
          </div>

          {threads?.status === "connected" && threads.tokenNotice && (
            <p className="text-[10px] font-mono text-emerald-300/85 truncate" title={threads.tokenNotice}>
              {threads.tokenNotice}
            </p>
          )}

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>
              {threads?.status === "connected"
                ? `${threads.posts.length} Utas • ${threadsPublicMentions.length} Mention`
                : `${trackedCounts.threads} Pantauan Tercatat`}
            </span>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setOpenConfigTarget((t) => (t === "threads" ? null : "threads"))}
                  className="text-white hover:text-[#d4d4dc] underline cursor-pointer"
                >
                  API
                </button>
              )}
              <a
                href={OTHER_PLATFORM_META.threads.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[#d4d4dc] hover:text-white"
              >
                Buka <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        {/* TikTok */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">TikTok</p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">@kantahtangsel</p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border bg-cyan-500/15 border-cyan-400/35 text-cyan-300 whitespace-nowrap shrink-0">
              AUTO OEMBED
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>{trackedCounts.tiktok} Konten Terpantau</span>
            <a
              href={OTHER_PLATFORM_META.tiktok.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-cyan-300 hover:text-cyan-200"
            >
              Buka <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* X / Twitter */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">X / Twitter</p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">@kantahtangsel</p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border bg-sky-500/15 border-sky-400/35 text-sky-300 whitespace-nowrap shrink-0">
              AUTO OEMBED
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>{trackedCounts.twitter} Cuitan Terpantau</span>
            <a
              href={OTHER_PLATFORM_META.twitter.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-sky-300 hover:text-sky-200"
            >
              Buka <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {isAdmin && openConfigTarget && (
        <ChannelConfigBox
          key={openConfigTarget}
          target={openConfigTarget}
          facebook={facebook}
          threads={threads}
          serverlessEnvironment={serverlessEnvironment}
          onRefresh={onRefresh}
          onClose={() => setOpenConfigTarget(null)}
        />
      )}

      {showFbPublisher && canMutate && (
        <FbPagePublisherPanel facebook={facebook} igPosts={igPosts} onRefresh={onRefresh} />
      )}

      {threads?.status === "connected" && threads.keywordSearchStatus && (
        <div className="rounded-xl p-4 sm:p-5 border border-white/10 bg-[#222124]/80 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <AtSign className="w-4 h-4 text-white" />
              <h3 className="text-xs font-semibold text-white">
                Pantauan Publik Threads — Keyword Search ({threadsPublicMentions.length} Mention)
              </h3>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                  threads.keywordSearchStatus === "active"
                    ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                    : threads.keywordSearchStatus === "pending_review"
                      ? "bg-amber-500/15 border-amber-400/35 text-amber-200"
                      : "bg-rose-500/15 border-rose-400/35 text-rose-300"
                }`}
              >
                {threads.keywordSearchStatus === "active"
                  ? "AKTIF"
                  : threads.keywordSearchStatus === "pending_review"
                    ? "MENUNGGU APP REVIEW META"
                    : threads.keywordSearchStatus === "no_permission"
                      ? "IZIN BELUM AKTIF"
                      : "ERROR"}
              </span>
            </div>

            {threadsPublicMentions.length > 0 && (
              <div className="flex items-center gap-1.5 text-[11px]">
                {(["all", "Negatif", "Positif", "Netral"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setMentionFilter(f)}
                    className={`px-2.5 py-1 rounded-full border cursor-pointer transition-colors ${
                      mentionFilter === f
                        ? "bg-white text-[#222124] border-white font-medium"
                        : "bg-white/5 text-[#c8c8d2] border-white/10 hover:bg-white/10"
                    }`}
                  >
                    {f === "all" ? "Semua" : f}
                  </button>
                ))}
              </div>
            )}
          </div>

          {threads.keywordSearchNote && (
            <p className="text-[11px] font-mono text-[#a6a6b2]">{threads.keywordSearchNote}</p>
          )}

          {filteredMentions.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredMentions.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-xl p-3.5 border space-y-2 ${
                    m.isAlert || m.sentiment === "Negatif"
                      ? "bg-rose-500/8 border-rose-400/30"
                      : m.sentiment === "Positif"
                        ? "bg-emerald-500/8 border-emerald-400/25"
                        : "bg-[#1a191c]/80 border-white/10"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span className="text-white font-semibold truncate">{m.username}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] ${
                          m.sentiment === "Negatif"
                            ? "bg-rose-500/20 border-rose-400/40 text-rose-200"
                            : m.sentiment === "Positif"
                              ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                              : "bg-white/10 border-white/20 text-[#d4d4dc]"
                        }`}
                      >
                        {m.sentiment}
                      </span>
                      <span className="text-[#8e8e99]">{m.publishedAt}</span>
                    </div>
                  </div>
                  <p className="text-xs text-[#e6e6ec] leading-relaxed whitespace-pre-line break-words">
                    {m.text}
                  </p>
                  {m.followUpNote && (
                    <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-400/25 rounded-lg px-2.5 py-1.5">
                      {m.followUpNote}
                    </p>
                  )}
                  <div className="flex items-center justify-between text-[10px] font-mono text-[#9898a2] pt-1">
                    <span>Query: &ldquo;{m.matchedQuery}&rdquo;</span>
                    <a
                      href={sanitizeExternalHttpUrl(m.permalink) || "https://www.threads.com/"}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-cyan-300 hover:text-cyan-200"
                    >
                      Buka Utas <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <TrackedPostsSection
        trackedPosts={trackedPosts}
        trackedCounts={trackedCounts}
        canMutate={canMutate}
        showAddForm={showAddForm}
        onCloseAddForm={() => setShowAddForm(false)}
        onTrackedPostsChange={onTrackedPostsChange}
      />
    </section>
  );
}
