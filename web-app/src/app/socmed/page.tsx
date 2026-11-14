"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Camera,
  ExternalLink,
  Eye,
  MessageCircle,
  Radio,
  RefreshCw,
  Star,
  ThumbsUp,
  Video
} from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import StardustCursor from "@/components/StardustCursor";
import type { YouTubeVideoItem, YouTubeCommentItem } from "@/app/api/youtube/route";
import type { InstagramPostItem, InstagramCommentItem } from "@/app/api/instagram/route";

type SocmedTab = "all" | "instagram" | "youtube";

export default function SocmedPage() {
  const [activeTab, setActiveTab] = useState<SocmedTab>("all");

  // YouTube State
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState("");
  const [ytChannel, setYtChannel] = useState<{
    id: string;
    title: string;
    customUrl: string;
    thumbnail: string;
    subscriberCount: number;
    viewCount: number;
    videoCount: number;
  } | null>(null);
  const [ytVideos, setYtVideos] = useState<YouTubeVideoItem[]>([]);
  const [ytComments, setYtComments] = useState<YouTubeCommentItem[]>([]);
  const [ytAlertCount, setYtAlertCount] = useState(0);

  // Instagram State
  const [igLoading, setIgLoading] = useState(false);
  const [igError, setIgError] = useState("");
  const [igProfile, setIgProfile] = useState<{
    id: string;
    username: string;
    name: string;
    followersCount: number;
    followsCount: number;
    mediaCount: number;
    profilePictureUrl: string;
  } | null>(null);
  const [igPosts, setIgPosts] = useState<InstagramPostItem[]>([]);
  const [igComments, setIgComments] = useState<InstagramCommentItem[]>([]);
  const [igAlertCount, setIgAlertCount] = useState(0);

  const fetchYouTube = async () => {
    setYtLoading(true);
    setYtError("");
    try {
      const res = await fetch("/api/youtube", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setYtError(data.error || "Gagal memuat data YouTube API.");
      } else {
        setYtChannel(data.channel || null);
        setYtVideos(data.videos || []);
        setYtComments(data.comments || []);
        setYtAlertCount(data.alertCount || 0);
      }
    } catch {
      setYtError("Koneksi ke endpoint /api/youtube gagal.");
    } finally {
      setYtLoading(false);
    }
  };

  const fetchInstagram = async () => {
    setIgLoading(true);
    setIgError("");
    try {
      const res = await fetch("/api/instagram", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setIgError(data.error || "Gagal memuat data Instagram API.");
      } else {
        setIgProfile(data.profile || null);
        setIgPosts(data.posts || []);
        setIgComments(data.comments || []);
        setIgAlertCount(data.alertCount || 0);
      }
    } catch {
      setIgError("Koneksi ke endpoint /api/instagram gagal.");
    } finally {
      setIgLoading(false);
    }
  };

  const refreshAll = () => {
    fetchInstagram();
    fetchYouTube();
  };

  useEffect(() => {
    let active = true;
    const initFetch = async () => {
      await Promise.resolve();
      if (!active) return;
      refreshAll();
    };
    void initFetch();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRefreshing = ytLoading || igLoading;
  const totalAlerts = ytAlertCount + igAlertCount;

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
                <span className="text-[10px] font-mono text-fuchsia-300 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 animate-pulse" />
                  SOCMED LIVE
                </span>
              </div>
              <h1 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
                Command Center Media Sosial Resmi &amp; Publik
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
              href="/google-review"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/12 bg-white/5 hover:bg-white/10 text-[#d4d4dc] hover:text-white transition-colors"
            >
              <Star className="w-3.5 h-3.5 text-amber-400" />
              <span>Google Review</span>
            </Link>
            <button
              onClick={refreshAll}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 font-medium bg-[#f4f4f6] hover:bg-white text-[#222124] px-3.5 py-1.5 rounded-full transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>{isRefreshing ? "Sinkronisasi..." : "Refresh Semua"}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* SUMMARY BENTO CARDS + PLATFORM SWITCHER */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            onClick={() => setActiveTab("instagram")}
            className={`text-left rounded-2xl p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              activeTab === "instagram"
                ? "bg-[#2e2c33]/95 border-fuchsia-400/70 shadow-[0_20px_50px_-15px_rgba(232,121,249,0.22)]"
                : "bg-[#29282c]/85 hover:bg-[#2f2e34]/90 border-white/10 hover:border-white/25"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                {igProfile?.profilePictureUrl ? (
                  <img
                    src={igProfile.profilePictureUrl}
                    alt={igProfile.username}
                    className="w-10 h-10 rounded-full border border-fuchsia-400/40 object-cover"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/30 flex items-center justify-center">
                    <Camera className="w-4 h-4 text-fuchsia-300" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-medium text-[#f4f4f6]">Instagram Resmi</p>
                  <p className="text-[11px] font-mono text-[#9898a2]">@{igProfile?.username || "kantahtangsel"}</p>
                </div>
              </div>
              <span className="text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-400/30 whitespace-nowrap shrink-0">
                GRAPH API
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Followers</p>
                <p className="text-base font-medium font-mono text-white">
                  {(igProfile?.followersCount ?? 0).toLocaleString("id-ID")}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Postingan</p>
                <p className="text-base font-medium font-mono text-white">
                  {(igProfile?.mediaCount ?? 0).toLocaleString("id-ID")}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Alert</p>
                <p className={`text-base font-medium font-mono ${igAlertCount > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                  {igAlertCount}
                </p>
              </div>
            </div>
          </button>

          <button
            onClick={() => setActiveTab("youtube")}
            className={`text-left rounded-2xl p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              activeTab === "youtube"
                ? "bg-[#312b2d]/95 border-rose-400/70 shadow-[0_20px_50px_-15px_rgba(251,113,133,0.22)]"
                : "bg-[#29282c]/85 hover:bg-[#2f2e34]/90 border-white/10 hover:border-white/25"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                {ytChannel?.thumbnail ? (
                  <img
                    src={ytChannel.thumbnail}
                    alt={ytChannel.title}
                    className="w-10 h-10 rounded-full border border-rose-400/40 object-cover"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-400/30 flex items-center justify-center">
                    <Video className="w-4 h-4 text-rose-300" />
                  </div>
                )}
                <div>
                  <p className="text-xs font-medium text-[#f4f4f6]">YouTube Channel</p>
                  <p className="text-[11px] font-mono text-[#9898a2]">{ytChannel?.customUrl || "@kantahtangsel"}</p>
                </div>
              </div>
              <span className="text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-400/30 whitespace-nowrap shrink-0">
                DATA API v3
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Subscribers</p>
                <p className="text-base font-medium font-mono text-white">
                  {(ytChannel?.subscriberCount ?? 0).toLocaleString("id-ID")}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Views</p>
                <p className="text-base font-medium font-mono text-white">
                  {(ytChannel?.viewCount ?? 0).toLocaleString("id-ID")}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Alert</p>
                <p className={`text-base font-medium font-mono ${ytAlertCount > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                  {ytAlertCount}
                </p>
              </div>
            </div>
          </button>

          <button
            onClick={() => setActiveTab("all")}
            className={`text-left rounded-2xl p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              activeTab === "all"
                ? "bg-[#313036]/95 border-white/55 shadow-[0_20px_50px_-15px_rgba(255,255,255,0.12)]"
                : "bg-[#29282c]/85 hover:bg-[#2f2e34]/90 border-white/10 hover:border-white/25"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs font-medium text-[#f4f4f6]">Gabungan Semua Kanal</p>
                <p className="text-[11px] font-mono text-[#9898a2]">
                  Instagram + YouTube Live
                </p>
              </div>
              <span
                className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full border ${
                  totalAlerts > 0
                    ? "bg-rose-500/20 border-rose-400/50 text-rose-300"
                    : "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                }`}
              >
                {totalAlerts > 0 ? `${totalAlerts} ALERT` : "AMAN"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Konten IG</p>
                <p className="text-base font-medium font-mono text-white">{igPosts.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Video YT</p>
                <p className="text-base font-medium font-mono text-white">{ytVideos.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Komentar</p>
                <p className="text-base font-medium font-mono text-white">{igComments.length + ytComments.length}</p>
              </div>
            </div>
          </button>
        </section>

        {/* INSTAGRAM SECTION */}
        {(activeTab === "all" || activeTab === "instagram") && (
          <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <Camera className="w-4 h-4 text-fuchsia-300" />
                <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
                  Instagram Live @{igProfile?.username || "kantahtangsel"} ({igPosts.length} Postingan Terbaru)
                </h2>
              </div>
              <button
                onClick={fetchInstagram}
                disabled={igLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/8 hover:bg-white/15 border border-white/12 text-[#f4f4f6] cursor-pointer disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${igLoading ? "animate-spin" : ""}`} />
                <span>Refresh IG</span>
              </button>
            </div>

            {igError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{igError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {igPosts.map((post) => (
                <a
                  key={post.id}
                  href={post.permalink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group border border-white/10 rounded-xl overflow-hidden bg-[#222124]/80 hover:bg-[#2f2e34] hover:border-white/30 transition-all flex flex-col justify-between"
                >
                  <div>
                    {post.thumbnail && (
                      <div className="relative aspect-square bg-[#1c1b1e] overflow-hidden">
                        <img
                          src={post.thumbnail}
                          alt={post.caption.slice(0, 60)}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-[#222124]/85 border border-white/20 text-white backdrop-blur-md">
                          {post.mediaType}
                        </span>
                      </div>
                    )}
                    <div className="p-4">
                      <p className="text-xs text-[#d4d4dc] line-clamp-3 leading-relaxed group-hover:text-white transition-colors">
                        {post.caption}
                      </p>
                      <p className="text-[11px] text-[#8f8f99] mt-2 font-mono">
                        {post.publishedAt} WIB
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 border-t border-white/10 bg-[#252428] flex items-center justify-between text-[11px] text-[#a6a6b0] font-mono">
                    <span className="inline-flex items-center gap-1.5">
                      <ThumbsUp className="w-3.5 h-3.5 text-[#8f8f99]" />
                      {post.likeCount.toLocaleString("id-ID")}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-[#8f8f99]" />
                      {post.commentCount.toLocaleString("id-ID")}
                    </span>
                    <span className="inline-flex items-center gap-1 text-fuchsia-300 font-medium">
                      Buka IG <ArrowUpRight className="w-3 h-3" />
                    </span>
                  </div>
                </a>
              ))}
            </div>

            {igComments.length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#9898a2]">
                  Komentar Warga Instagram ({igComments.length})
                </h3>
                {igComments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl p-4 border ${
                      c.isAlert
                        ? "bg-rose-500/10 border-rose-400/35"
                        : "bg-[#222124]/70 border-white/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-medium text-white">{c.username}</span>
                        {c.isAlert && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-rose-500 text-white">
                            PERLU PERHATIAN
                          </span>
                        )}
                      </div>
                      <a
                        href={c.postUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#9898a2] hover:text-fuchsia-300 font-mono"
                      >
                        <span>{c.publishedAt} WIB</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-xs text-[#d4d4dc] whitespace-pre-line leading-relaxed">{c.text}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* YOUTUBE SECTION */}
        {(activeTab === "all" || activeTab === "youtube") && (
          <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <Video className="w-4 h-4 text-rose-400" />
                <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
                  YouTube Live Monitor ({ytVideos.length} Video Resmi &amp; Publik Tangsel)
                </h2>
              </div>
              <button
                onClick={fetchYouTube}
                disabled={ytLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/8 hover:bg-white/15 border border-white/12 text-[#f4f4f6] cursor-pointer disabled:opacity-50 transition-colors"
              >
                <RefreshCw className={`w-3 h-3 ${ytLoading ? "animate-spin" : ""}`} />
                <span>Refresh YouTube</span>
              </button>
            </div>

            {ytError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{ytError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ytVideos.map((vid) => (
                <a
                  key={vid.id}
                  href={vid.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group border border-white/10 rounded-xl overflow-hidden bg-[#222124]/80 hover:bg-[#2f2e34] hover:border-white/30 transition-all flex flex-col justify-between"
                >
                  <div>
                    {vid.thumbnail && (
                      <div className="relative aspect-video bg-[#1c1b1e] overflow-hidden">
                        <img
                          src={vid.thumbnail}
                          alt={vid.title}
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                        />
                        <span
                          className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider backdrop-blur-md border ${
                            vid.sourceType === "official"
                              ? "bg-[#222124]/85 text-white border-white/25"
                              : "bg-amber-500/90 text-[#222124] border-amber-300 font-semibold"
                          }`}
                        >
                          {vid.sourceType === "official" ? "Resmi Kantah" : "Berita Publik"}
                        </span>
                      </div>
                    )}
                    <div className="p-4">
                      <h3 className="text-xs font-medium text-[#f4f4f6] line-clamp-2 group-hover:text-white leading-snug transition-colors">
                        {vid.title}
                      </h3>
                      <p className="text-[11px] text-[#8f8f99] mt-2 font-mono">
                        {vid.channelTitle} • {vid.publishedAt} WIB
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-2.5 border-t border-white/10 bg-[#252428] flex items-center justify-between text-[11px] text-[#a6a6b0] font-mono">
                    <span className="inline-flex items-center gap-1.5" title="Views">
                      <Eye className="w-3.5 h-3.5 text-[#8f8f99]" />
                      {vid.viewCount.toLocaleString("id-ID")}
                    </span>
                    <span className="inline-flex items-center gap-1.5" title="Likes">
                      <ThumbsUp className="w-3.5 h-3.5 text-[#8f8f99]" />
                      {vid.likeCount.toLocaleString("id-ID")}
                    </span>
                    <span className="inline-flex items-center gap-1.5" title="Komentar">
                      <MessageCircle className="w-3.5 h-3.5 text-[#8f8f99]" />
                      {vid.commentCount.toLocaleString("id-ID")}
                    </span>
                  </div>
                </a>
              ))}
            </div>

            {ytComments.length > 0 && (
              <div className="space-y-3 pt-2">
                <h3 className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#9898a2]">
                  Komentar Warga YouTube ({ytComments.length})
                </h3>
                {ytComments.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded-xl p-4 border ${
                      c.isAlert
                        ? "bg-rose-500/10 border-rose-400/35"
                        : "bg-[#222124]/70 border-white/10"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium text-white">{c.author}</span>
                        {c.isAlert && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-rose-500 text-white">
                            PERLU PERHATIAN
                          </span>
                        )}
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/8 border border-white/12 text-[#b8b8c0] font-mono">
                          {c.sourceType === "official" ? "Channel Resmi" : "Berita Publik"}
                        </span>
                      </div>
                      <a
                        href={c.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-[#9898a2] hover:text-rose-300 font-mono"
                      >
                        <span>{c.publishedAt} WIB</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                    <p className="text-xs text-[#d4d4dc] whitespace-pre-line leading-relaxed">{c.text}</p>
                    <p className="text-[11px] text-[#8f8f99] mt-1.5 truncate font-mono">Video: {c.videoTitle}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
