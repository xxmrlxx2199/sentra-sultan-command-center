"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  MessageSquareText,
  Radio,
  RefreshCw,
  Settings2,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Video,
} from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import CommandCenterTabSwitch from "@/components/CommandCenterTabSwitch";
import LiveNotificationFeed from "@/components/LiveNotificationFeed";
import OtherSocialChannelsPanel from "@/components/OtherSocialChannelsPanel";
import ArchiveIntelPanel from "@/components/social/ArchiveIntelPanel";
import GeminiSentimentCard from "@/components/social/GeminiSentimentCard";
import SocialWebSearchCard from "@/components/social/SocialWebSearchCard";
import { WhatsAppBriefModal } from "@/components/portal/PortalModals";
import StardustCursor from "@/components/StardustCursor";
import SessionControls, { ClientRole } from "@/components/SessionControls";
import { resolveAdaptiveSocmedSyncPolicy } from "@/lib/socmed-sync-policy";
import { formatWibLongDate } from "@/lib/wib-time";
import type { LiveChannelState } from "@/app/api/social-other/route";
import type { SocialActivityEvent, TrackedSocialPost } from "@/lib/social-storage";
import type { YouTubeVideoItem, YouTubeCommentItem } from "@/app/api/youtube/route";
import type {
  InstagramApiDiagnostics,
  InstagramPostItem,
  InstagramCommentItem,
  InstagramProfileData,
} from "@/app/api/instagram/route";

type SocmedTab = "notifications" | "intel" | "channels";

export default function SocmedPage() {
  const [activeTab, setActiveTab] = useState<SocmedTab>("notifications");
  const [userRole, setUserRole] = useState<ClientRole>(null);
  const [autoLiveSync, setAutoLiveSync] = useState(true);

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
  const [ytEvents, setYtEvents] = useState<SocialActivityEvent[]>([]);
  const [ytAlertCount, setYtAlertCount] = useState(0);

  // Instagram State + Resilience Diagnostics
  const [igLoading, setIgLoading] = useState(false);
  const [igError, setIgError] = useState("");
  const [igProfile, setIgProfile] = useState<InstagramProfileData | null>(null);
  const [igPosts, setIgPosts] = useState<InstagramPostItem[]>([]);
  const [igComments, setIgComments] = useState<InstagramCommentItem[]>([]);
  const [igEvents, setIgEvents] = useState<SocialActivityEvent[]>([]);
  const [igAlertCount, setIgAlertCount] = useState(0);
  const [igDiagnostics, setIgDiagnostics] = useState<InstagramApiDiagnostics | null>(null);
  const [showIgConfigPanel, setShowIgConfigPanel] = useState(false);

  // Admin Token Test & Update Form State
  const [tokenInput, setTokenInput] = useState("");
  const [igIdInput, setIgIdInput] = useState("");
  const [showTokenText, setShowTokenText] = useState(false);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenFeedback, setTokenFeedback] = useState<{
    type: "ok" | "err";
    text: string;
    hint?: string;
  } | null>(null);

  // Other Social Channels State (Facebook, Threads, TikTok, X)
  const [otherFb, setOtherFb] = useState<LiveChannelState | null>(null);
  const [otherThreads, setOtherThreads] = useState<LiveChannelState | null>(null);
  const [trackedPosts, setTrackedPosts] = useState<TrackedSocialPost[]>([]);
  const [otherLoading, setOtherLoading] = useState(false);
  const [otherError, setOtherError] = useState("");
  const [otherServerless, setOtherServerless] = useState(false);
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [todayString, setTodayString] = useState("Hari Ini");

  const fetchYouTube = useCallback(async (forceRefresh = false) => {
    setYtLoading(true);
    setYtError("");
    try {
      const url = forceRefresh ? "/api/youtube?refresh=1" : "/api/youtube";
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setYtError(data.error || "Gagal memuat data YouTube API.");
      } else {
        setYtChannel(data.channel || null);
        setYtVideos(data.videos || []);
        setYtComments(data.comments || []);
        setYtEvents(Array.isArray(data.activityEvents) ? data.activityEvents : []);
        setYtAlertCount(data.alertCount || 0);
      }
    } catch {
      setYtError("Koneksi ke endpoint /api/youtube gagal.");
    } finally {
      setYtLoading(false);
    }
  }, []);

  const fetchInstagram = useCallback(async (forceRefresh = false) => {
    setIgLoading(true);
    setIgError("");
    try {
      const url = forceRefresh ? "/api/instagram?refresh=1" : "/api/instagram";
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        setIgError(data.error || "Gagal memuat data Instagram API.");
      } else {
        setIgProfile(data.profile || null);
        setIgPosts(data.posts || []);
        setIgComments(data.comments || []);
        setIgEvents(Array.isArray(data.activityEvents) ? data.activityEvents : []);
        setIgAlertCount(data.alertCount || 0);
        setIgDiagnostics(data.diagnostics || null);
      }
    } catch {
      setIgError("Koneksi ke endpoint /api/instagram gagal.");
    } finally {
      setIgLoading(false);
    }
  }, []);

  const fetchOtherChannels = useCallback(async (forceRefresh = false) => {
    setOtherLoading(true);
    setOtherError("");
    try {
      const url = forceRefresh ? "/api/social-other?refresh=1" : "/api/social-other";
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        facebook?: LiveChannelState;
        threads?: LiveChannelState;
        trackedPosts?: TrackedSocialPost[];
        serverlessEnvironment?: boolean;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setOtherError(data.error || "Gagal memuat kanal sosial media lainnya.");
      } else {
        setOtherFb(data.facebook || null);
        setOtherThreads(data.threads || null);
        setTrackedPosts(data.trackedPosts || []);
        setOtherServerless(Boolean(data.serverlessEnvironment));
      }
    } catch {
      setOtherError("Koneksi ke endpoint /api/social-other gagal.");
    } finally {
      setOtherLoading(false);
    }
  }, []);

  const handleSaveInstagramToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim() || tokenBusy) return;
    setTokenBusy(true);
    setTokenFeedback(null);
    try {
      const res = await fetch("/api/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_and_save",
          token: tokenInput.trim(),
          igAccountId: igIdInput.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
        hint?: string;
      };
      if (!res.ok || !data.success) {
        setTokenFeedback({
          type: "err",
          text: data.error || "Token gagal diverifikasi oleh Meta Graph API.",
          hint: data.hint,
        });
        return;
      }
      setTokenInput("");
      setTokenFeedback({
        type: "ok",
        text: data.message || "Token Instagram terverifikasi & aktif.",
      });
      await fetchInstagram(true);
    } catch {
      setTokenFeedback({
        type: "err",
        text: "Gagal menghubungi endpoint konfigurasi /api/instagram.",
      });
    } finally {
      setTokenBusy(false);
    }
  };

  const handleClearTokenOverride = async () => {
    if (tokenBusy) return;
    setTokenBusy(true);
    setTokenFeedback(null);
    try {
      const res = await fetch("/api/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clear_override" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.success) {
        setTokenFeedback({ type: "err", text: data.error || "Gagal mereset konfigurasi token." });
        return;
      }
      setTokenFeedback({ type: "ok", text: data.message || "Kembali memakai .env server." });
      await fetchInstagram(true);
    } finally {
      setTokenBusy(false);
    }
  };

  const refreshAll = useCallback(
    (forceRefresh = true) => {
      void fetchInstagram(forceRefresh);
      void fetchYouTube(forceRefresh);
      void fetchOtherChannels(forceRefresh);
    },
    [fetchInstagram, fetchYouTube, fetchOtherChannels]
  );

  useEffect(() => {
    let active = true;
    const initFetch = async () => {
      await Promise.resolve();
      if (!active) return;
      void fetchInstagram(false);
      void fetchYouTube(false);
      void fetchOtherChannels();
    };
    void initFetch();
    return () => {
      active = false;
    };
  }, [fetchInstagram, fetchYouTube, fetchOtherChannels]);

  const syncPolicy = useMemo(
    () =>
      resolveAdaptiveSocmedSyncPolicy({
        youtubeActive: Boolean(ytChannel),
        instagramActive: Boolean(igDiagnostics?.tokenConfigured),
        threadsActive: otherThreads?.status === "connected",
        facebookActive: otherFb?.status === "connected",
      }),
    [
      ytChannel,
      igDiagnostics?.tokenConfigured,
      otherThreads?.status,
      otherFb?.status,
    ]
  );

  useEffect(() => {
    if (!autoLiveSync) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void fetchInstagram(false);
        void fetchYouTube(false);
        void fetchOtherChannels(false);
      }
    }, syncPolicy.intervalMs);
    return () => window.clearInterval(timer);
  }, [
    autoLiveSync,
    syncPolicy.intervalMs,
    fetchInstagram,
    fetchYouTube,
    fetchOtherChannels,
  ]);

  const isRefreshing = ytLoading || igLoading || otherLoading;
  const threadsComments = useMemo(() => otherThreads?.comments || [], [otherThreads?.comments]);
  const threadsPublicMentions = useMemo(
    () => otherThreads?.publicMentions || [],
    [otherThreads?.publicMentions]
  );
  const fbComments = useMemo(() => otherFb?.comments || [], [otherFb?.comments]);
  const fbAlertCount = fbComments.filter((c) => c.isAlert).length;
  const threadsAlertCount =
    threadsComments.filter((c) => c.isAlert).length +
    threadsPublicMentions.filter((m) => m.isAlert || m.sentiment === "Negatif").length;
  const otherAlerts = trackedPosts.filter((p) => p.isAlert).length;
  const totalAlerts = ytAlertCount + igAlertCount + fbAlertCount + threadsAlertCount + otherAlerts;
  const fbPosts = useMemo(() => otherFb?.posts ?? [], [otherFb?.posts]);
  const fbEngagementCount = fbPosts.reduce(
    (sum, p) => sum + (p.likes || 0) + (p.comments || 0) + (p.shares || 0),
    0
  );
  const totalLiveComments =
    igComments.length + fbComments.length + ytComments.length + threadsComments.length + threadsPublicMentions.length;
  const totalNewDeltas =
    igEvents.length + (otherThreads?.activityEvents?.length || 0) + ytEvents.length;

  const socmedWaBriefText = useMemo(() => {
    const today = todayString || "Hari Ini";
    let text = `*LAPORAN PANTAUAN MEDIA SOSIAL RESMI*\n`;
    text += `*Kantor Pertanahan Kota Tangerang Selatan*\n`;
    text += `Tanggal: ${today}\n\n`;
    text += `*RINGKASAN KANAL RESMI:*\n`;
    text += `• Instagram (@${igProfile?.username || "kantahtangsel"}): ${(igProfile?.followersCount ?? 0).toLocaleString("id-ID")} pengikut | ${igComments.length} komentar terbaru\n`;
    text += `• YouTube (${ytChannel?.customUrl || "@kantahtangsel"}): ${(ytChannel?.subscriberCount ?? 0).toLocaleString("id-ID")} subscriber | ${ytComments.length} komentar terbaru\n`;
    text += `• Facebook Page: ${otherFb?.status === "connected" ? `${(otherFb.followersCount ?? 0).toLocaleString("id-ID")} pengikut | ${fbPosts.length} unggahan | ${fbComments.length} komentar` : "Belum terhubung"}\n`;
    text += `• Threads (${otherThreads?.handle || "@kantahtangsel"}): ${otherThreads?.status === "connected" ? `${otherThreads.posts.length} utas | ${threadsComments.length} balasan` : "Belum terhubung"}\n\n`;

    const alertLines: string[] = [];
    for (const c of igComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [IG] ${c.username}: "${c.text.slice(0, 120)}" (${c.postUrl})`);
    }
    for (const c of fbComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [FB] ${c.username}: "${c.text.slice(0, 120)}" (${c.postUrl})`);
    }
    for (const c of threadsComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [Threads] ${c.username}: "${c.text.slice(0, 120)}" (${c.postUrl})`);
    }
    for (const c of ytComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [YouTube] ${c.author}: "${c.text.slice(0, 120)}" (${c.videoUrl})`);
    }

    if (alertLines.length > 0) {
      text += `🚨 *KOMENTAR PERLU PERHATIAN (${alertLines.length}):*\n`;
      text += alertLines.slice(0, 8).join("\n") + "\n\n";
    } else {
      text += `✅ Tidak ada komentar berkategori peringatan pada pantauan terbaru (${totalLiveComments} komentar terpantau).\n\n`;
    }
    text += `_Disusun melalui Command Center Humas Kantah Tangsel_`;
    return text;
  }, [todayString, igProfile, igComments, ytChannel, ytComments, otherFb, fbPosts, fbComments, otherThreads, threadsComments, totalLiveComments]);

  const handleCopySocmedWa = () => {
    navigator.clipboard?.writeText(socmedWaBriefText).catch(() => {});
    setCopiedWa(true);
    window.setTimeout(() => setCopiedWa(false), 2500);
  };

  return (
    <main className="relative min-h-screen overflow-x-hidden bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124]">
      <AmbientParticleBackdrop />
      <StardustCursor />

      {/* MINIMAL HAIRLINE HEADER */}
      <header className="border-b border-white/10 bg-[#222124]/85 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-white/5 shrink-0">
              <Image
                src="/logo-badge-only.png"
                alt="Command Center"
                fill
                sizes="32px"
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
                  NOTIFIKASI LIVE
                </span>
              </div>
              <h1 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
                Command Center Notifikasi Media Sosial
              </h1>
            </div>
          </div>

          <div className="flex items-center flex-wrap gap-2 text-xs">
            <CommandCenterTabSwitch activeTab="socmed" />
            <button
              type="button"
              aria-pressed={autoLiveSync}
              onClick={() => setAutoLiveSync((v) => !v)}
              className={`inline-flex items-center gap-1.5 font-mono px-3 py-1.5 rounded-full border transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                autoLiveSync
                  ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                  : "bg-white/5 border-white/15 text-[#b8b8c0]"
              }`}
              title={syncPolicy.tooltip}
            >
              <Radio className={`w-3.5 h-3.5 ${autoLiveSync ? "animate-pulse" : ""}`} aria-hidden="true" />
              <span>{autoLiveSync ? `Auto-Sync ${syncPolicy.shortLabel}` : "Auto-Sync Jeda"}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTodayString(formatWibLongDate());
                setIsWaModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
              title="Salin rekap harian media sosial ke WhatsApp Pimpinan"
            >
              <Share2 className="w-3.5 h-3.5 text-[#379777]" />
              <span>WA Pimpinan</span>
            </button>
            <button
              onClick={() => refreshAll(true)}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 font-medium bg-[#f4f4f6] hover:bg-white text-[#222124] px-3.5 py-1.5 rounded-full transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>{isRefreshing ? "Sinkronisasi..." : "Refresh Live"}</span>
            </button>
            <SessionControls compact onRoleChange={setUserRole} />
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* COMPACT LIVE CHANNEL STATUS STRIP */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {/* Instagram Card */}
          <div className="rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#29282c]/85 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {igProfile?.profilePictureUrl ? (
                  <img
                    src={igProfile.profilePictureUrl}
                    alt={igProfile.username}
                    className="w-10 h-10 rounded-full border border-fuchsia-400/40 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-fuchsia-500/15 border border-fuchsia-400/30 flex items-center justify-center shrink-0">
                    <Camera className="w-4 h-4 text-fuchsia-300" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f6] truncate">Instagram Resmi</p>
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">
                    @{igProfile?.username || "kantahtangsel"}
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                  igDiagnostics?.mode === "live"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                    : "bg-amber-500/15 text-amber-300 border-amber-400/35"
                }`}
              >
                {igDiagnostics?.mode === "live" ? "TERHUBUNG" : igDiagnostics?.mode?.toUpperCase() || "API"}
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
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Komentar</p>
                <p className="text-base font-medium font-mono text-white">{igComments.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Alert</p>
                <p className={`text-base font-medium font-mono ${igAlertCount > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                  {igAlertCount}
                </p>
              </div>
            </div>
          </div>

          {/* YouTube Card */}
          <div className="rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#29282c]/85 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {ytChannel?.thumbnail ? (
                  <img
                    src={ytChannel.thumbnail}
                    alt={ytChannel.title}
                    className="w-10 h-10 rounded-full border border-rose-400/40 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-400/30 flex items-center justify-center shrink-0">
                    <Video className="w-4 h-4 text-rose-300" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f6] truncate">YouTube Channel</p>
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">
                    {ytChannel?.customUrl || "@kantahtangsel"}
                  </p>
                </div>
              </div>
              <span className="text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-400/30 whitespace-nowrap shrink-0">
                LIVE YOUTUBE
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
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Komentar</p>
                <p className="text-base font-medium font-mono text-white">{ytComments.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Alert</p>
                <p className={`text-base font-medium font-mono ${ytAlertCount > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                  {ytAlertCount}
                </p>
              </div>
            </div>
          </div>

          {/* Facebook Page Card */}
          <div className="rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#29282c]/85 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {otherFb?.avatarUrl ? (
                  <img
                    src={otherFb.avatarUrl}
                    alt={otherFb.accountName}
                    className="w-10 h-10 rounded-full border border-sky-400/40 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                    <Globe className="w-4 h-4 text-sky-300" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f6] truncate">Facebook Page</p>
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">
                    {otherFb?.status === "connected"
                      ? otherFb.accountName
                      : otherFb?.handle || "Kantah Tangsel"}
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                  otherFb?.status === "connected"
                    ? "bg-sky-500/15 text-sky-300 border-sky-400/35"
                    : otherFb?.status === "error"
                      ? "bg-rose-500/15 text-rose-300 border-rose-400/35"
                      : "bg-amber-500/15 text-amber-300 border-amber-400/35"
                }`}
              >
                {otherFb?.status === "connected"
                  ? "TERHUBUNG"
                  : otherFb?.status === "error"
                    ? "PERLU TOKEN"
                    : "BELUM KONEK"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Followers</p>
                <p className="text-base font-medium font-mono text-white">
                  {(otherFb?.followersCount ?? 0).toLocaleString("id-ID")}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Postingan</p>
                <p className="text-base font-medium font-mono text-white">{fbPosts.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Interaksi</p>
                <p className="text-base font-medium font-mono text-sky-300">
                  {fbEngagementCount.toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          </div>

          {/* Threads & Multi-Platform Activity Summary Card */}
          <div className="rounded-2xl p-4 sm:p-5 border border-white/10 bg-[#29282c]/85 backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#f4f4f6] truncate">
                  Threads &amp; Kanal Lainnya
                </p>
                <p className="text-[11px] font-mono text-[#9898a2] truncate">
                  {otherThreads?.status === "connected"
                    ? `Threads ${otherThreads.handle} LIVE • ${
                        otherFb?.status === "connected" ? "FB Page LIVE" : "FB Profil Aktif"
                      }`
                    : "Threads + Facebook + TikTok + X"}
                </p>
              </div>
              <span
                className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                  totalAlerts > 0
                    ? "bg-rose-500/20 border-rose-400/50 text-rose-300"
                    : "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                }`}
              >
                {totalAlerts > 0 ? `${totalAlerts} ALERT` : "SEMUA AMAN"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Komentar Live</p>
                <p className="text-base font-medium font-mono text-white">{totalLiveComments}</p>
              </div>
              <div title="Pertambahan like &amp; pengikut sejak sinkronisasi terakhir">
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Naik Baru</p>
                <p className="text-base font-medium font-mono text-emerald-300">
                  {totalNewDeltas > 0 ? `+${totalNewDeltas}` : "0"}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Balasan Threads</p>
                <p className="text-base font-medium font-mono text-white">{threadsComments.length}</p>
              </div>
            </div>
          </div>
        </section>

        {/* SUB-NAV TABS */}
        <div
          role="tablist"
          aria-label="Submodul Media Sosial"
          className="flex items-center overflow-x-auto gap-2 pb-1"
        >
          {(
            [
              {
                key: "notifications",
                label: `Komentar & Konten (${totalLiveComments})`,
                Icon: MessageSquareText,
              },
              {
                key: "intel",
                label: "Intelijen & Arsip",
                Icon: Database,
              },
              ...(userRole === "admin"
                ? [
                    {
                      key: "channels" as SocmedTab,
                      label: `Kanal, Token & Pantauan (${trackedPosts.length})`,
                      Icon: Settings2,
                    },
                  ]
                : []),
            ] as Array<{
              key: SocmedTab;
              label: string;
              Icon: React.ComponentType<{ className?: string }>;
            }>
          ).map(({ key, label, Icon }, idx, arr) => {
            const selected = activeTab === key;
            return (
              <button
                key={key}
                id={`socmed-tab-${key}`}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(key)}
                onKeyDown={(e) => {
                  const tabs = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
                  if (!tabs?.length) return;
                  let nextIdx = -1;
                  if (e.key === "ArrowRight") nextIdx = (idx + 1) % arr.length;
                  else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + arr.length) % arr.length;
                  else if (e.key === "Home") nextIdx = 0;
                  else if (e.key === "End") nextIdx = arr.length - 1;
                  if (nextIdx >= 0) {
                    e.preventDefault();
                    tabs[nextIdx]?.focus();
                  }
                }}
                className={`relative flex-none shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-mono transition-all cursor-pointer border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                  selected
                    ? "bg-[#f4f4f6] text-[#222124] border-[#f4f4f6] border-b-2 font-semibold shadow-sm"
                    : "bg-[#29282c]/80 hover:bg-[#313036] text-[#c2c2cc] border-white/12"
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* GLOBAL API ERRORS IF ANY */}
        {(igError || ytError) && (
          <div className="space-y-2">
            {igError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>Instagram: {igError}</span>
              </div>
            )}
            {ytError && (
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>YouTube: {ytError}</span>
              </div>
            )}
          </div>
        )}

        {/* TAB 1 (DEFAULT): KOTAK MASUK KOMENTAR & PANTAUAN KONTEN SOSMED */}
        {activeTab === "notifications" && (
          <div role="tabpanel" aria-labelledby="socmed-tab-notifications" tabIndex={0}>
            <LiveNotificationFeed
              igProfile={igProfile}
              igPosts={igPosts}
              igComments={igComments}
              igEvents={igEvents}
              facebook={otherFb}
              threads={otherThreads}
              ytChannel={ytChannel}
              ytVideos={ytVideos}
              ytComments={ytComments}
              ytEvents={ytEvents}
            />
          </div>
        )}

        {/* TAB 2: INTELIJEN TOPIK, SPIKE ALERT & ARSIP PENCARIAN FTS */}
        {activeTab === "intel" && (
          <div role="tabpanel" aria-labelledby="socmed-tab-intel" tabIndex={0}>
            <ArchiveIntelPanel />
          </div>
        )}

        {/* TAB 3 (ADMIN ONLY): KANAL, TOKEN API & PANTAUAN MANUAL (IG TOKEN + THREADS/FB/TIKTOK/X) */}
        {activeTab === "channels" && userRole === "admin" && (
          <div role="tabpanel" aria-labelledby="socmed-tab-channels" tabIndex={0} className="space-y-6">
            {/* Admin Instagram Diagnostics & Token Card */}
            <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <Camera className="w-4 h-4 text-fuchsia-300" />
                  <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
                    Konfigurasi &amp; Ketahanan API Instagram (@{igProfile?.username || "kantahtangsel"})
                  </h2>
                  {igDiagnostics?.lastSyncedAt && (
                    <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[#a6a6b0]">
                      Sinkron: {igDiagnostics.lastSyncedAt} WIB
                    </span>
                  )}
                </div>
                {userRole === "admin" && (
                  <button
                    type="button"
                    onClick={() => setShowIgConfigPanel((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] cursor-pointer transition-colors"
                  >
                    <SlidersHorizontal className="w-3 h-3" />
                    <span>{showIgConfigPanel ? "Tutup Panel Token" : "Diagnosa & Token IG"}</span>
                  </button>
                )}
              </div>

              {igDiagnostics && (igDiagnostics && (!igDiagnostics.healthy || showIgConfigPanel)) && (
                <div
                  className={`rounded-xl p-4 sm:p-5 border space-y-4 ${
                    igDiagnostics.healthy
                      ? "bg-emerald-500/5 border-emerald-400/30"
                      : "bg-amber-500/8 border-amber-400/35"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-2">
                        {igDiagnostics.healthy ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                        )}
                        <span className="text-xs font-medium text-white">
                          {igDiagnostics.mode === "live"
                            ? "Koneksi Meta Graph API Aktif"
                            : "Mode Ketahanan / Token Instagram"}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/8 border border-white/12 text-[#b8b8c0]">
                          IG ID: {igDiagnostics.igAccountId}
                        </span>
                      </div>
                      <p className="text-xs text-[#e2e2ea] leading-relaxed">
                        {igDiagnostics.userMessage}
                      </p>
                      {igDiagnostics.hint && (
                        <p className="text-[11px] text-[#b4b6c0] leading-relaxed">
                          <strong className="text-[#f4f4f6]">Langkah perbaikan:</strong> {igDiagnostics.hint}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => void fetchInstagram(true)}
                      disabled={igLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-wider bg-white/10 hover:bg-white/20 border border-white/20 text-white cursor-pointer disabled:opacity-50 transition-colors shrink-0"
                    >
                      <RefreshCw className={`w-3 h-3 ${igLoading ? "animate-spin" : ""}`} />
                      <span>Uji Koneksi</span>
                    </button>
                  </div>

                  {userRole === "admin" && (
                    <form
                      onSubmit={handleSaveInstagramToken}
                      className="pt-3.5 border-t border-white/10 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-mono uppercase tracking-wider text-[#c9cad3] flex items-center gap-1.5">
                          <KeyRound className="w-3.5 h-3.5 text-fuchsia-300" />
                          Perbarui Token Meta Graph API (Admin)
                        </span>
                        {igDiagnostics.runtimeOverrideActive && (
                          <button
                            type="button"
                            onClick={() => void handleClearTokenOverride()}
                            disabled={tokenBusy}
                            className="text-[11px] font-mono text-amber-300 hover:text-amber-200 underline cursor-pointer disabled:opacity-50"
                          >
                            Reset ke .env Server
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                        <div className="lg:col-span-6 relative">
                          <input
                            type={showTokenText ? "text" : "password"}
                            value={tokenInput}
                            onChange={(e) => setTokenInput(e.target.value)}
                            placeholder="Tempel META_ACCESS_TOKEN (EAA...) atau IGA..."
                            className="w-full px-3.5 py-2 pr-10 rounded-xl bg-[#222124] border border-white/15 focus:border-white/45 text-xs text-white placeholder-[#7d7f88] outline-none font-mono"
                          />
                          <button
                            type="button"
                            onClick={() => setShowTokenText((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8f8f99] hover:text-white cursor-pointer"
                          >
                            {showTokenText ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                        <input
                          type="text"
                          value={igIdInput}
                          onChange={(e) => setIgIdInput(e.target.value)}
                          placeholder={`IG ID (default: ${igDiagnostics.igAccountId})`}
                          className="lg:col-span-3 px-3.5 py-2 rounded-xl bg-[#222124] border border-white/15 focus:border-white/45 text-xs text-white placeholder-[#7d7f88] outline-none font-mono"
                        />
                        <button
                          type="submit"
                          disabled={tokenBusy || !tokenInput.trim()}
                          className="lg:col-span-3 px-4 py-2 rounded-xl bg-[#f4f4f6] hover:bg-white text-[#222124] text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:opacity-45"
                        >
                          {tokenBusy ? "Menguji..." : "Verifikasi & Simpan"}
                        </button>
                      </div>

                      {tokenFeedback && (
                        <div
                          className={`p-3 rounded-xl border text-xs space-y-1 ${
                            tokenFeedback.type === "ok"
                              ? "bg-emerald-500/12 border-emerald-400/40 text-emerald-200"
                              : "bg-rose-500/12 border-rose-400/40 text-rose-200"
                          }`}
                        >
                          <p className="font-medium">{tokenFeedback.text}</p>
                          {tokenFeedback.hint && (
                            <p className="text-[11px] opacity-90">{tokenFeedback.hint}</p>
                          )}
                        </div>
                      )}
                    </form>
                  )}
                </div>
              )}
            </section>

            {/* Threads, Facebook, TikTok & X Config + Tracked Posts */}
            <OtherSocialChannelsPanel
              facebook={otherFb}
              threads={otherThreads}
              igPosts={igPosts}
              trackedPosts={trackedPosts}
              loading={otherLoading}
              error={otherError}
              userRole={userRole}
              serverlessEnvironment={otherServerless}
              onRefresh={() => void fetchOtherChannels(true)}
              onTrackedPostsChange={setTrackedPosts}
            />

            {/* Public Social Web Search API Fallback (Threads, X, TikTok, IG) */}
            <SocialWebSearchCard onSynced={() => void fetchOtherChannels(true)} />

            {/* Google AI Studio Sentiment Queue Config */}
            <GeminiSentimentCard />
          </div>
        )}
      </div>

      <WhatsAppBriefModal
        open={isWaModalOpen}
        waBriefText={socmedWaBriefText}
        copiedWA={copiedWa}
        onCopy={handleCopySocmedWa}
        onClose={() => setIsWaModalOpen(false)}
      />
    </main>
  );
}
