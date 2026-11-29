"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  AtSign,
  Bell,
  Camera,
  Heart,
  MessageCircle,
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
import type { SocialActivityEvent } from "@/lib/social-storage";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

type NotifKindFilter = "all" | "comment" | "like" | "follow" | "alert";
type NotifPlatformFilter = "all" | "instagram" | "threads" | "youtube";

interface UnifiedNotificationItem {
  id: string;
  kind: "comment" | "like" | "follow";
  platform: "instagram" | "threads" | "youtube";
  actor: string;
  primaryText: string;
  contextText: string;
  targetUrl: string;
  timestampWib: string;
  isNewDelta?: boolean;
  deltaCount?: number;
  isAlert?: boolean;
  likeBadgeCount?: number;
}

interface LiveNotificationFeedProps {
  igProfile: InstagramProfileData | null;
  igPosts: InstagramPostItem[];
  igComments: InstagramCommentItem[];
  igEvents: SocialActivityEvent[];
  threads: LiveChannelState | null;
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
  "instagram" | "threads" | "youtube",
  { label: string; pillClass: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  instagram: {
    label: "Instagram",
    pillClass: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/35",
    Icon: Camera,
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
};

export default function LiveNotificationFeed({
  igProfile,
  igPosts,
  igComments,
  igEvents,
  threads,
  ytChannel,
  ytVideos,
  ytComments,
  ytEvents,
}: LiveNotificationFeedProps) {
  const [kindFilter, setKindFilter] = useState<NotifKindFilter>("all");
  const [platformFilter, setPlatformFilter] = useState<NotifPlatformFilter>("all");

  const items = useMemo<UnifiedNotificationItem[]>(() => {
    const out: UnifiedNotificationItem[] = [];

    // 1. Live Delta Events (Follows + Likes detected across syncs)
    const allDeltaEvents = [
      ...igEvents,
      ...(threads?.activityEvents || []),
      ...ytEvents,
    ];
    for (const ev of allDeltaEvents) {
      out.push({
        id: ev.id,
        kind: ev.kind,
        platform: ev.platform,
        actor: ev.title,
        primaryText: ev.detail,
        contextText:
          ev.kind === "follow"
            ? `Profil @kantahtangsel • Total ${ev.totalCount.toLocaleString("id-ID")}`
            : `Total ${ev.totalCount.toLocaleString("id-ID")} like pada konten ini`,
        targetUrl: sanitizeExternalHttpUrl(ev.targetUrl) || "#",
        timestampWib: ev.timestampWib,
        isNewDelta: true,
        deltaCount: ev.delta,
      });
    }

    // 2. Live Comments — clicking opens exact content URL
    for (const c of igComments) {
      out.push({
        id: `ig-cmt:${c.id}`,
        kind: "comment",
        platform: "instagram",
        actor: c.username,
        primaryText: c.text,
        contextText: `Konten IG: ${c.postCaption || "Postingan @kantahtangsel"}`,
        targetUrl:
          sanitizeExternalHttpUrl(c.postUrl) ||
          `https://www.instagram.com/${igProfile?.username || "kantahtangsel"}/`,
        timestampWib: c.publishedAt,
        isAlert: c.isAlert,
        likeBadgeCount: c.likeCount,
      });
    }

    for (const tc of threads?.comments || []) {
      out.push({
        id: `th-cmt:${tc.id}`,
        kind: "comment",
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
        kind: "comment",
        platform: "threads",
        actor: tm.username,
        primaryText: tm.text,
        contextText: `Mention Publik Threads (${tm.sentiment}) • Query: "${tm.matchedQuery}"`,
        targetUrl: sanitizeExternalHttpUrl(tm.permalink) || "https://www.threads.com/",
        timestampWib: tm.publishedAt,
        isAlert: tm.isAlert || tm.sentiment === "Negatif",
      });
    }

    for (const yc of ytComments) {
      out.push({
        id: `yt-cmt:${yc.id}`,
        kind: "comment",
        platform: "youtube",
        actor: yc.author,
        primaryText: yc.text,
        contextText: `Video YT: ${yc.videoTitle}`,
        targetUrl: sanitizeExternalHttpUrl(yc.videoUrl) || "https://www.youtube.com/@kantahtangsel",
        timestampWib: yc.publishedAt,
        isAlert: yc.isAlert,
        likeBadgeCount: yc.likeCount,
      });
    }

    // 3. Active Like Summaries on Latest Content (clickable straight to content)
    for (const p of igPosts.filter((it) => !it.isArchive && it.likeCount > 0).slice(0, 6)) {
      out.push({
        id: `ig-like-live:${p.id}`,
        kind: "like",
        platform: "instagram",
        actor: `${p.likeCount.toLocaleString("id-ID")} Like`,
        primaryText: p.caption.slice(0, 120) || "Postingan Instagram @kantahtangsel",
        contextText: `${p.commentCount.toLocaleString("id-ID")} komentar pada postingan ini`,
        targetUrl: sanitizeExternalHttpUrl(p.permalink) || "https://www.instagram.com/kantahtangsel/",
        timestampWib: p.publishedAt,
      });
    }

    for (const tp of (threads?.posts || []).filter((it) => it.likes > 0).slice(0, 5)) {
      out.push({
        id: `th-like-live:${tp.id}`,
        kind: "like",
        platform: "threads",
        actor: `${tp.likes.toLocaleString("id-ID")} Like`,
        primaryText: tp.text.slice(0, 120) || "Utas Threads @kantahtangsel",
        contextText: `${tp.comments.toLocaleString("id-ID")} balasan pada utas ini`,
        targetUrl: sanitizeExternalHttpUrl(tp.permalink) || "https://www.threads.net/@kantahtangsel",
        timestampWib: tp.publishedAt,
      });
    }

    for (const yv of ytVideos
      .filter((v) => v.sourceType === "official" && v.likeCount > 0)
      .slice(0, 5)) {
      out.push({
        id: `yt-like-live:${yv.id}`,
        kind: "like",
        platform: "youtube",
        actor: `${yv.likeCount.toLocaleString("id-ID")} Like`,
        primaryText: yv.title,
        contextText: `${yv.viewCount.toLocaleString("id-ID")} views • ${yv.commentCount.toLocaleString("id-ID")} komentar`,
        targetUrl: sanitizeExternalHttpUrl(yv.url) || "https://www.youtube.com/@kantahtangsel",
        timestampWib: yv.publishedAt,
      });
    }

    // 4. Current Follower / Subscriber Live Baseline Cards
    if (igProfile && igProfile.followersCount > 0) {
      out.push({
        id: "follow-base:instagram",
        kind: "follow",
        platform: "instagram",
        actor: `${igProfile.followersCount.toLocaleString("id-ID")} Followers`,
        primaryText: `Akun resmi @${igProfile.username} terpantau aktif`,
        contextText: "Kenaikan pengikut baru (+Δ) otomatis tercatat sebagai notifikasi di atas",
        targetUrl: `https://www.instagram.com/${encodeURIComponent(igProfile.username)}/`,
        timestampWib: "LIVE",
      });
    }

    if (threads?.status === "connected") {
      out.push({
        id: "follow-base:threads",
        kind: "follow",
        platform: "threads",
        actor:
          typeof threads.followersCount === "number"
            ? `${threads.followersCount.toLocaleString("id-ID")} Followers`
            : "Akun Threads Terhubung",
        primaryText: `${threads.handle} siap memantau balasan, like & pengikut baru`,
        contextText: "Klik untuk membuka profil Threads @kantahtangsel",
        targetUrl: sanitizeExternalHttpUrl(threads.profileUrl) || "https://www.threads.net/@kantahtangsel",
        timestampWib: "LIVE",
      });
    }

    if (ytChannel && ytChannel.subscriberCount > 0) {
      out.push({
        id: "follow-base:youtube",
        kind: "follow",
        platform: "youtube",
        actor: `${ytChannel.subscriberCount.toLocaleString("id-ID")} Subscribers`,
        primaryText: `${ytChannel.title} (${ytChannel.customUrl})`,
        contextText: "Kenaikan subscriber baru (+Δ) otomatis tercatat sebagai notifikasi di atas",
        targetUrl: `https://www.youtube.com/channel/${encodeURIComponent(ytChannel.id)}`,
        timestampWib: "LIVE",
      });
    }

    // Sort: New deltas -> Alert comments -> Normal comments -> Live likes -> Baseline follow summary
    return out.sort((a, b) => {
      const weight = (it: UnifiedNotificationItem) => {
        if (it.isNewDelta) return 5;
        if (it.kind === "comment" && it.isAlert) return 4;
        if (it.kind === "comment") return 3;
        if (it.kind === "like") return 2;
        return 1;
      };
      const wa = weight(a);
      const wb = weight(b);
      if (wa !== wb) return wb - wa;
      return b.timestampWib.localeCompare(a.timestampWib);
    });
  }, [igProfile, igPosts, igComments, igEvents, threads, ytChannel, ytVideos, ytComments, ytEvents]);

  const counts = useMemo(() => {
    const platScoped =
      platformFilter === "all" ? items : items.filter((it) => it.platform === platformFilter);
    return {
      all: platScoped.length,
      comment: platScoped.filter((it) => it.kind === "comment").length,
      like: platScoped.filter((it) => it.kind === "like").length,
      follow: platScoped.filter((it) => it.kind === "follow").length,
      alert: platScoped.filter((it) => Boolean(it.isAlert)).length,
    };
  }, [items, platformFilter]);

  const visibleItems = useMemo(() => {
    return items.filter((it) => {
      if (platformFilter !== "all" && it.platform !== platformFilter) return false;
      if (kindFilter === "alert") return Boolean(it.isAlert);
      if (kindFilter !== "all" && it.kind !== kindFilter) return false;
      return true;
    });
  }, [items, kindFilter, platformFilter]);

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="w-8 h-8 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/35 flex items-center justify-center">
            <Bell className="w-4 h-4 text-fuchsia-300" />
          </div>
          <div>
            <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
              Live Notifikasi Interaksi (Komentar, Like &amp; Follow)
            </h2>
            <p className="text-[11px] font-mono text-[#9898a2]">
              Klik notifikasi mana saja untuk langsung membuka postingan / video / profil sumbernya
            </p>
          </div>
        </div>

        {/* Platform Filter */}
        <div className="flex items-center flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: "Semua Kanal" },
              { id: "instagram", label: "Instagram" },
              { id: "threads", label: "Threads" },
              { id: "youtube", label: "YouTube" },
            ] as Array<{ id: NotifPlatformFilter; label: string }>
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlatformFilter(p.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-mono border transition-colors cursor-pointer ${
                platformFilter === p.id
                  ? "bg-white/18 text-white border-white/40 font-semibold"
                  : "bg-white/5 hover:bg-white/10 text-[#b8b8c0] border-white/10"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Kind Filter Tabs */}
      <div className="flex items-center flex-wrap gap-2">
        {(
          [
            { id: "all", label: `Semua (${counts.all})` },
            { id: "comment", label: `Komentar (${counts.comment})` },
            { id: "like", label: `Like (${counts.like})` },
            { id: "follow", label: `Follow / Subs (${counts.follow})` },
            { id: "alert", label: `Perlu Perhatian (${counts.alert})` },
          ] as Array<{ id: NotifKindFilter; label: string }>
        ).map((tab) => {
          const active = kindFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setKindFilter(tab.id)}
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

      {/* Notification Stream (Click anywhere on row to open original link) */}
      {visibleItems.length === 0 ? (
        <div className="p-8 rounded-xl border border-white/10 bg-[#222124]/60 text-center space-y-1.5">
          <p className="text-xs text-[#d4d4dc]">
            Belum ada notifikasi pada filter ini.
          </p>
          <p className="text-[11px] font-mono text-[#8f8f99]">
            Klik &quot;Refresh Live&quot; di kanan atas untuk menarik komentar, like &amp; followers terbaru.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/8 rounded-xl border border-white/10 bg-[#222124]/75 overflow-hidden">
          {visibleItems.map((item) => {
            const pStyle = PLATFORM_STYLE[item.platform];
            const PlatformIcon = pStyle.Icon;

            const kindBadge =
              item.kind === "comment"
                ? {
                    Icon: MessageCircle,
                    iconWrap: item.isAlert
                      ? "bg-rose-500/20 border-rose-400/45 text-rose-300"
                      : "bg-cyan-500/15 border-cyan-400/35 text-cyan-300",
                    label: "KOMENTAR",
                  }
                : item.kind === "like"
                  ? {
                      Icon: Heart,
                      iconWrap: "bg-pink-500/15 border-pink-400/35 text-pink-300",
                      label: "LIKE",
                    }
                  : {
                      Icon: UserPlus,
                      iconWrap: "bg-emerald-500/15 border-emerald-400/35 text-emerald-300",
                      label: "FOLLOW",
                    };

            const KindIcon = kindBadge.Icon;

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
                {/* Kind Icon */}
                <div
                  className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${kindBadge.iconWrap}`}
                >
                  <KindIcon className="w-4 h-4" />
                </div>

                {/* Body */}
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
                      {kindBadge.label}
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

                {/* Right Timestamp & Open Content Cue */}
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
        Info API Resmi: Komentar masuk (nama akun &amp; isi komentar) ditarik langsung dan bisa diklik untuk membuka postingannya. Untuk Like &amp; Follow, Instagram, Threads &amp; YouTube API hanya menyediakan angka total dan kenaikan (+Δ) tanpa membuka nama akun pribadi pemberi like/follow.
      </p>
    </section>
  );
}
