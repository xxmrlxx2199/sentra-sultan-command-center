"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  AtSign,
  Camera,
  Globe,
  Heart,
  LayoutList,
  MessageCircle,
  MessageSquareText,
  UserPlus,
  Video,
} from "lucide-react";
import type {
  InstagramCommentItem,
  InstagramPostItem,
  InstagramProfileData,
} from "@/app/api/instagram/route";
import type { LiveChannelState } from "@/app/api/social-other/route";
import type { YouTubeCommentItem, YouTubeVideoItem } from "@/app/api/youtube/route";
import type { SocialActivityEvent, TrackedSocialPost } from "@/lib/social-storage";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

type NotifViewMode = "comments" | "alert" | "posts" | "activity";
export type NotifPlatformFilter =
  | "all"
  | "instagram"
  | "facebook"
  | "threads"
  | "youtube"
  | "tiktok"
  | "twitter";

interface UnifiedFeedItem {
  id: string;
  viewGroup: "comment" | "post" | "activity";
  activityKind?: "like" | "follow";
  platform: Exclude<NotifPlatformFilter, "all">;
  actor: string;
  primaryText: string;
  contextText: string;
  targetUrl: string;
  timestampWib: string;
  isNewDelta?: boolean;
  deltaCount?: number;
  isAlert?: boolean;
  likeBadgeCount?: number;
  commentBadgeCount?: number;
}

interface LiveNotificationFeedProps {
  platformFilter: NotifPlatformFilter;
  onResetPlatformFilter?: () => void;
  igProfile: InstagramProfileData | null;
  igPosts: InstagramPostItem[];
  igComments: InstagramCommentItem[];
  igEvents: SocialActivityEvent[];
  facebook: LiveChannelState | null;
  threads: LiveChannelState | null;
  trackedPosts?: TrackedSocialPost[];
  ytChannel: {
    id: string;
    title: string;
    customUrl: string;
    subscriberCount: number;
  } | null;
  ytVideos: YouTubeVideoItem[];
  ytComments: YouTubeCommentItem[];
  ytEvents: SocialActivityEvent[];
}

const PLATFORM_STYLE: Record<
  Exclude<NotifPlatformFilter, "all">,
  { label: string; pillClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  instagram: {
    label: "Instagram",
    pillClass: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/35",
    Icon: Camera,
  },
  facebook: {
    label: "Facebook",
    pillClass: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    Icon: Globe,
  },
  threads: {
    label: "Threads",
    pillClass: "bg-white/12 text-white border-white/30",
    Icon: AtSign,
  },
  youtube: {
    label: "YouTube",
    pillClass: "bg-rose-500/15 text-rose-300 border-rose-400/35",
    Icon: Video,
  },
  tiktok: {
    label: "TikTok",
    pillClass: "bg-cyan-500/15 text-cyan-300 border-cyan-400/35",
    Icon: Video,
  },
  twitter: {
    label: "X / Twitter",
    pillClass: "bg-white/10 text-[#e2e2ea] border-white/25",
    Icon: Globe,
  },
};

export default function LiveNotificationFeed({
  platformFilter,
  onResetPlatformFilter,
  igProfile,
  igPosts,
  igComments,
  igEvents,
  facebook,
  threads,
  trackedPosts = [],
  ytChannel,
  ytVideos,
  ytComments,
  ytEvents,
}: LiveNotificationFeedProps) {
  const [viewMode, setViewMode] = useState<NotifViewMode>("comments");

  const items = useMemo<UnifiedFeedItem[]>(() => {
    const out: UnifiedFeedItem[] = [];

    // 1. Komentar & Mention Warga (Instagram, Facebook, Threads, YouTube)
    for (const c of igComments) {
      out.push({
        id: `ig-cmt:${c.id}`,
        viewGroup: "comment",
        platform: "instagram",
        actor: c.username,
        primaryText: c.text,
        contextText: `Postingan IG: ${c.postCaption || "Konten @kantahtangsel"}`,
        targetUrl:
          sanitizeExternalHttpUrl(c.postUrl) ||
          `https://www.instagram.com/${igProfile?.username || "kantahtangsel"}/`,
        timestampWib: c.publishedAt,
        isAlert: c.isAlert,
        likeBadgeCount: c.likeCount,
      });
    }

    for (const fc of facebook?.comments || []) {
      out.push({
        id: `fb-cmt:${fc.id}`,
        viewGroup: "comment",
        platform: "facebook",
        actor: fc.username,
        primaryText: fc.text,
        contextText: `Postingan FB: ${fc.postText || "Facebook Page Kantah Tangsel"}`,
        targetUrl: sanitizeExternalHttpUrl(fc.postUrl) || "https://www.facebook.com/",
        timestampWib: fc.publishedAt,
        isAlert: fc.isAlert,
      });
    }

    for (const tc of threads?.comments || []) {
      out.push({
        id: `th-cmt:${tc.id}`,
        viewGroup: "comment",
        platform: "threads",
        actor: tc.username,
        primaryText: tc.text,
        contextText: `Utas Threads: ${tc.postText || "Utas @kantahtangsel"}`,
        targetUrl:
          sanitizeExternalHttpUrl(tc.postUrl) || "https://www.threads.net/@kantahtangsel",
        timestampWib: tc.publishedAt,
        isAlert: tc.isAlert,
      });
    }

    for (const tm of threads?.publicMentions || []) {
      out.push({
        id: `th-mention:${tm.id}`,
        viewGroup: "comment",
        platform: "threads",
        actor: tm.username,
        primaryText: tm.text,
        contextText: `Mention Publik Threads (${tm.sentiment}) • Kata kunci: "${tm.matchedQuery}"`,
        targetUrl: sanitizeExternalHttpUrl(tm.permalink) || "https://www.threads.com/",
        timestampWib: tm.publishedAt,
        isAlert: tm.isAlert || tm.sentiment === "Negatif",
      });
    }

    for (const yc of ytComments) {
      out.push({
        id: `yt-cmt:${yc.id}`,
        viewGroup: "comment",
        platform: "youtube",
        actor: yc.author,
        primaryText: yc.text,
        contextText: `Video YouTube: ${yc.videoTitle}`,
        targetUrl: sanitizeExternalHttpUrl(yc.videoUrl) || "https://www.youtube.com/@kantahtangsel",
        timestampWib: yc.publishedAt,
        isAlert: yc.isAlert,
        likeBadgeCount: yc.likeCount,
      });
    }

    // 2. Postingan Terbaru Lintas Kanal (Instagram, Facebook Page, Threads, YouTube)
    for (const p of igPosts.filter((it) => !it.isArchive).slice(0, 8)) {
      out.push({
        id: `ig-post:${p.id}`,
        viewGroup: "post",
        platform: "instagram",
        actor: `@${igProfile?.username || "kantahtangsel"}`,
        primaryText: p.caption.slice(0, 180) || "Postingan Instagram @kantahtangsel",
        contextText: `${p.likeCount.toLocaleString("id-ID")} suka • ${p.commentCount.toLocaleString("id-ID")} komentar`,
        targetUrl: sanitizeExternalHttpUrl(p.permalink) || "https://www.instagram.com/kantahtangsel/",
        timestampWib: p.publishedAt,
        likeBadgeCount: p.likeCount,
        commentBadgeCount: p.commentCount,
      });
    }

    for (const fp of (facebook?.posts || []).slice(0, 8)) {
      out.push({
        id: `fb-post:${fp.id}`,
        viewGroup: "post",
        platform: "facebook",
        actor: facebook?.accountName || "Facebook Page Kantah Tangsel",
        primaryText: fp.text.slice(0, 180) || "Unggahan Facebook Page",
        contextText: `${fp.likes.toLocaleString("id-ID")} suka • ${fp.comments.toLocaleString("id-ID")} komentar • ${fp.shares.toLocaleString("id-ID")} bagikan`,
        targetUrl: sanitizeExternalHttpUrl(fp.permalink) || "https://www.facebook.com/",
        timestampWib: fp.publishedAt,
        likeBadgeCount: fp.likes,
        commentBadgeCount: fp.comments,
      });
    }

    for (const tp of (threads?.posts || []).slice(0, 8)) {
      out.push({
        id: `th-post:${tp.id}`,
        viewGroup: "post",
        platform: "threads",
        actor: threads?.handle || "@kantahtangsel",
        primaryText: tp.text.slice(0, 180) || "Utas Threads @kantahtangsel",
        contextText: `${tp.likes.toLocaleString("id-ID")} suka • ${tp.comments.toLocaleString("id-ID")} balasan`,
        targetUrl: sanitizeExternalHttpUrl(tp.permalink) || "https://www.threads.net/@kantahtangsel",
        timestampWib: tp.publishedAt,
        likeBadgeCount: tp.likes,
        commentBadgeCount: tp.comments,
      });
    }

    for (const yv of ytVideos.filter((v) => v.sourceType === "official").slice(0, 8)) {
      out.push({
        id: `yt-post:${yv.id}`,
        viewGroup: "post",
        platform: "youtube",
        actor: ytChannel?.title || "YouTube Kantah Tangsel",
        primaryText: yv.title,
        contextText: `${yv.viewCount.toLocaleString("id-ID")} tayangan • ${yv.likeCount.toLocaleString("id-ID")} suka • ${yv.commentCount.toLocaleString("id-ID")} komentar`,
        targetUrl: sanitizeExternalHttpUrl(yv.url) || "https://www.youtube.com/@kantahtangsel",
        timestampWib: yv.publishedAt,
        likeBadgeCount: yv.likeCount,
        commentBadgeCount: yv.commentCount,
      });
    }

    for (const tp of trackedPosts.filter((p) => p.platform === "tiktok" || p.platform === "twitter")) {
      out.push({
        id: `tracked:${tp.id}`,
        viewGroup: "post",
        platform: tp.platform,
        actor: tp.authorHandle || tp.authorName,
        primaryText: (tp.title || tp.caption || "Pantauan konten").slice(0, 180),
        contextText: `${tp.views.toLocaleString("id-ID")} tayangan • ${tp.likes.toLocaleString("id-ID")} suka • ${tp.comments.toLocaleString("id-ID")} komentar`,
        targetUrl: sanitizeExternalHttpUrl(tp.url) || "#",
        timestampWib: tp.publishedAt,
        isAlert: tp.isAlert,
        likeBadgeCount: tp.likes,
        commentBadgeCount: tp.comments,
      });
    }

    // 3. Log Aktivitas Pertumbuhan (Like & Pengikut Baru — terpisah agar tidak memenuhi layar utama)
    const allDeltaEvents = [
      ...igEvents,
      ...(threads?.activityEvents || []),
      ...ytEvents,
    ];
    for (const ev of allDeltaEvents) {
      out.push({
        id: ev.id,
        viewGroup: "activity",
        activityKind: ev.kind,
        platform: ev.platform,
        actor: ev.title,
        primaryText: ev.detail,
        contextText:
          ev.kind === "follow"
            ? `Profil resmi • Total kini ${ev.totalCount.toLocaleString("id-ID")} pengikut`
            : `Total ${ev.totalCount.toLocaleString("id-ID")} suka pada konten ini`,
        targetUrl: sanitizeExternalHttpUrl(ev.targetUrl) || "#",
        timestampWib: ev.timestampWib,
        isNewDelta: true,
        deltaCount: ev.delta,
      });
    }

    if (igProfile && igProfile.followersCount > 0) {
      out.push({
        id: "follow-base:instagram",
        viewGroup: "activity",
        activityKind: "follow",
        platform: "instagram",
        actor: `${igProfile.followersCount.toLocaleString("id-ID")} Pengikut`,
        primaryText: `Akun Instagram @${igProfile.username} aktif`,
        contextText: `${igProfile.mediaCount.toLocaleString("id-ID")} total unggahan`,
        targetUrl: `https://www.instagram.com/${encodeURIComponent(igProfile.username)}/`,
        timestampWib: "LIVE",
      });
    }

    if (facebook?.status === "connected") {
      out.push({
        id: "follow-base:facebook",
        viewGroup: "activity",
        activityKind: "follow",
        platform: "facebook",
        actor: `${(facebook.followersCount ?? 0).toLocaleString("id-ID")} Pengikut`,
        primaryText: `${facebook.accountName} terhubung`,
        contextText: `${facebook.posts.length} postingan terbaru dimuat`,
        targetUrl: sanitizeExternalHttpUrl(facebook.profileUrl) || "https://www.facebook.com/",
        timestampWib: "LIVE",
      });
    }

    if (threads?.status === "connected") {
      out.push({
        id: "follow-base:threads",
        viewGroup: "activity",
        activityKind: "follow",
        platform: "threads",
        actor:
          typeof threads.followersCount === "number"
            ? `${threads.followersCount.toLocaleString("id-ID")} Pengikut`
            : "Akun Threads Terhubung",
        primaryText: `${threads.handle} aktif`,
        contextText: `${threads.posts.length} utas terbaru dimuat`,
        targetUrl: sanitizeExternalHttpUrl(threads.profileUrl) || "https://www.threads.net/@kantahtangsel",
        timestampWib: "LIVE",
      });
    }

    if (ytChannel && ytChannel.subscriberCount > 0) {
      out.push({
        id: "follow-base:youtube",
        viewGroup: "activity",
        activityKind: "follow",
        platform: "youtube",
        actor: `${ytChannel.subscriberCount.toLocaleString("id-ID")} Subscribers`,
        primaryText: `${ytChannel.title} (${ytChannel.customUrl}) aktif`,
        contextText: "Pemantauan kanal YouTube resmi & komentar video",
        targetUrl: `https://www.youtube.com/channel/${encodeURIComponent(ytChannel.id)}`,
        timestampWib: "LIVE",
      });
    }

    // Sort: Alert paling atas -> terbaru
    return out.sort((a, b) => {
      if (a.viewGroup === "comment" && b.viewGroup === "comment") {
        if (Boolean(a.isAlert) !== Boolean(b.isAlert)) {
          return a.isAlert ? -1 : 1;
        }
      }
      if (a.viewGroup === "activity" && b.viewGroup === "activity") {
        if (Boolean(a.isNewDelta) !== Boolean(b.isNewDelta)) {
          return a.isNewDelta ? -1 : 1;
        }
      }
      return b.timestampWib.localeCompare(a.timestampWib);
    });
  }, [igProfile, igPosts, igComments, igEvents, facebook, threads, trackedPosts, ytChannel, ytVideos, ytComments, ytEvents]);

  const counts = useMemo(() => {
    const platScoped =
      platformFilter === "all" ? items : items.filter((it) => it.platform === platformFilter);
    return {
      comments: platScoped.filter((it) => it.viewGroup === "comment").length,
      alert: platScoped.filter((it) => Boolean(it.isAlert)).length,
      posts: platScoped.filter((it) => it.viewGroup === "post").length,
      activity: platScoped.filter((it) => it.viewGroup === "activity").length,
    };
  }, [items, platformFilter]);

  const visibleItems = useMemo(() => {
    return items.filter((it) => {
      if (platformFilter !== "all" && it.platform !== platformFilter) return false;
      if (viewMode === "comments") return it.viewGroup === "comment";
      if (viewMode === "alert") return Boolean(it.isAlert);
      if (viewMode === "posts") return it.viewGroup === "post";
      return it.viewGroup === "activity";
    });
  }, [items, viewMode, platformFilter]);

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-8 h-8 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/35 flex items-center justify-center">
            <MessageSquareText className="w-4 h-4 text-fuchsia-300" />
          </div>
          <div>
            <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
              Kotak Masuk Komentar &amp; Pantauan Konten Sosmed
            </h2>
            <p className="text-[11px] font-mono text-[#9898a2]">
              Fokus pada komentar warga dan postingan terbaru lintas kanal. Klik baris mana saja untuk langsung membuka sumbernya.
            </p>
          </div>
        </div>

        {/* Active Card Filter Indicator (from clicking 6 channel cards above) */}
        {platformFilter !== "all" && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-[#d4d4dc] px-2.5 py-1 rounded-full bg-white/8 border border-white/15">
              Filter: {PLATFORM_STYLE[platformFilter].label}
            </span>
            {onResetPlatformFilter && (
              <button
                type="button"
                onClick={onResetPlatformFilter}
                className="px-3 py-1 rounded-full text-[11px] font-mono bg-white/5 hover:bg-white/12 text-[#d4d4dc] hover:text-white border border-white/12 transition-colors cursor-pointer"
              >
                Tampilkan Semua
              </button>
            )}
          </div>
        )}
      </div>

      {/* View Mode Tabs */}
      <div className="flex items-center flex-wrap gap-2">
        {(
          [
            { id: "comments", label: `Komentar & Aduan (${counts.comments})` },
            { id: "alert", label: `Perlu Perhatian (${counts.alert})` },
            { id: "posts", label: `Postingan Terbaru (${counts.posts})` },
            { id: "activity", label: `Aktivitas & Pertumbuhan (${counts.activity})` },
          ] as Array<{ id: NotifViewMode; label: string }>
        ).map((tab) => {
          const active = viewMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-mono border transition-all cursor-pointer ${
                active
                  ? tab.id === "alert" && counts.alert > 0
                    ? "bg-rose-500 text-white border-rose-400 font-semibold"
                    : "bg-[#f4f4f6] text-[#222124] border-[#f4f4f6] font-semibold"
                  : tab.id === "alert" && counts.alert > 0
                    ? "bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border-rose-400/35"
                    : "bg-[#222124]/80 hover:bg-[#313036] text-[#c2c2cc] border-white/12"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Stream */}
      {visibleItems.length === 0 ? (
        <div className="p-8 rounded-xl border border-white/10 bg-[#222124]/60 text-center space-y-1.5">
          <p className="text-xs text-[#d4d4dc]">
            {viewMode === "alert"
              ? "Tidak ada komentar yang memicu kata kunci peringatan saat ini."
              : "Belum ada data pada tampilan ini."}
          </p>
          <p className="text-[11px] font-mono text-[#8f8f99]">
            Coba ganti filter kanal atau klik &quot;Refresh Live&quot; di kanan atas untuk menarik data terbaru.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/8 rounded-xl border border-white/10 bg-[#222124]/75 overflow-hidden">
          {visibleItems.map((item) => {
            const pStyle = PLATFORM_STYLE[item.platform];
            const PlatformIcon = pStyle.Icon;

            const badge =
              item.viewGroup === "comment"
                ? {
                    Icon: MessageCircle,
                    iconWrap: item.isAlert
                      ? "bg-rose-500/20 border-rose-400/45 text-rose-300"
                      : "bg-cyan-500/15 border-cyan-400/35 text-cyan-300",
                    label: "KOMENTAR",
                  }
                : item.viewGroup === "post"
                  ? {
                      Icon: LayoutList,
                      iconWrap: "bg-indigo-500/15 border-indigo-400/35 text-indigo-300",
                      label: "POSTINGAN",
                    }
                  : item.activityKind === "like"
                    ? {
                        Icon: Heart,
                        iconWrap: "bg-pink-500/15 border-pink-400/35 text-pink-300",
                        label: "LIKE",
                      }
                    : {
                        Icon: item.isNewDelta ? UserPlus : Activity,
                        iconWrap: "bg-emerald-500/15 border-emerald-400/35 text-emerald-300",
                        label: "PENGIKUT",
                      };

            const RowIcon = badge.Icon;

            return (
              <a
                key={item.id}
                href={item.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`group flex items-start gap-3.5 px-4 py-3.5 transition-colors ${
                  item.isAlert
                    ? "bg-rose-500/8 hover:bg-rose-500/15"
                    : item.isNewDelta
                      ? "bg-emerald-500/6 hover:bg-emerald-500/12"
                      : "hover:bg-white/5"
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${badge.iconWrap}`}
                >
                  <RowIcon className="w-4 h-4" />
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center flex-wrap gap-2">
                    <span className="text-xs font-semibold text-white">{item.actor}</span>

                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full border ${pStyle.pillClass}`}
                    >
                      <PlatformIcon className="w-2.5 h-2.5" />
                      {pStyle.label}
                    </span>

                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/8 border border-white/12 text-[#b8b8c0]">
                      {badge.label}
                    </span>

                    {item.isNewDelta && (
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500 text-[#18171b] font-bold">
                        BARU +{item.deltaCount}
                      </span>
                    )}

                    {item.isAlert && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500 text-white font-semibold">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        PERLU PERHATIAN
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-[#e6e6ee] leading-relaxed whitespace-pre-line break-words">
                    {item.primaryText}
                  </p>

                  <p className="text-[11px] font-mono text-[#8f8f99] truncate">
                    {item.contextText}
                  </p>
                </div>

                <div className="flex flex-col items-end gap-1 shrink-0 text-right">
                  <span className="text-[10px] font-mono text-[#8f8f99] whitespace-nowrap">
                    {item.timestampWib === "LIVE" ? "LIVE" : `${item.timestampWib} WIB`}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono text-cyan-300/85 group-hover:text-cyan-200 transition-colors">
                    Buka <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      )}

      <p className="text-[11px] font-mono text-[#8f8f99] leading-relaxed">
        Catatan: Tab utama menampilkan komentar warga agar tim Humas cepat merespons aduan/pertanyaan. Untuk melihat postingan terbaru atau catatan pertumbuhan (+like / +pengikut), pilih tab Postingan Terbaru atau Aktivitas &amp; Pertumbuhan.
      </p>
    </section>
  );
}
