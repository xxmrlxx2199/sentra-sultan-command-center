"use client";
/* eslint-disable @next/next/no-img-element */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  AtSign,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Globe,
  Home,
  KeyRound,
  Menu,
  Radio,
  RefreshCw,
  Settings2,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Star,
  Users,
  Video,
  X,
} from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import GoogleReviewAuditPanel from "@/components/GoogleReviewAuditPanel";
import LiveNotificationFeed, { type NotifPlatformFilter } from "@/components/LiveNotificationFeed";
import OtherSocialChannelsPanel from "@/components/OtherSocialChannelsPanel";
import { WhatsAppBriefModal } from "@/components/portal/PortalModals";
import StardustCursor from "@/components/StardustCursor";
import SessionControls, { ClientRole } from "@/components/SessionControls";
import { resolveAdaptiveSocmedSyncPolicy } from "@/lib/socmed-sync-policy";
import { formatWibClockLabel, formatWibLongDate } from "@/lib/wib-time";
import { GOOGLE_REVIEWS_BINTANG_SATU } from "@/types/news";
import type { LiveChannelState } from "@/app/api/social-other/route";
import type { SocialActivityEvent, TrackedSocialPost } from "@/lib/social-storage";
import type { YouTubeVideoItem, YouTubeCommentItem } from "@/app/api/youtube/route";
import type {
  InstagramApiDiagnostics,
  InstagramPostItem,
  InstagramCommentItem,
  InstagramProfileData,
} from "@/app/api/instagram/route";

type SocmedTab = "notifications" | "google-review" | "channels";

export default function SocmedPage() {
  const [activeTab, setActiveTab] = useState<SocmedTab>("notifications");
  const [platformFilter, setPlatformFilter] = useState<NotifPlatformFilter>("all");
  const [userRole, setUserRole] = useState<ClientRole>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("channel") === "google-review") {
      queueMicrotask(() => setActiveTab("google-review"));
    }
  }, []);

  const handleSelectChannelCard = (target: Exclude<NotifPlatformFilter, "all">) => {
    const wasGoogleReview = activeTab === "google-review";
    setActiveTab("notifications");
    setPlatformFilter((prev) => (!wasGoogleReview && prev === target ? "all" : target));
  };
  const [autoLiveSync, setAutoLiveSync] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    if (!isSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isSidebarOpen]);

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
  const fbPosts = useMemo(() => otherFb?.posts ?? [], [otherFb?.posts]);
  const fbEngagementCount = fbPosts.reduce(
    (sum, p) => sum + (p.likes || 0) + (p.comments || 0) + (p.shares || 0),
    0
  );
  const threadsPosts = useMemo(() => otherThreads?.posts ?? [], [otherThreads?.posts]);
  const tiktokTracked = useMemo(
    () => trackedPosts.filter((p) => p.platform === "tiktok"),
    [trackedPosts]
  );
  const tiktokViews = tiktokTracked.reduce((sum, p) => sum + (p.views || 0), 0);
  const tiktokAlerts = tiktokTracked.filter((p) => p.isAlert).length;
  const xTracked = useMemo(
    () => trackedPosts.filter((p) => p.platform === "twitter"),
    [trackedPosts]
  );
  const xInteractions = xTracked.reduce(
    (sum, p) => sum + (p.likes || 0) + (p.comments || 0),
    0
  );
  const xAlerts = xTracked.filter((p) => p.isAlert).length;
  const totalLiveComments =
    igComments.length + fbComments.length + ytComments.length + threadsComments.length + threadsPublicMentions.length;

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

      {/* STICKY MINIMAL DARK HEADER */}
      <header className="border-b border-white/10 bg-[#222124]/80 backdrop-blur-xl sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Buka menu Command Center"
              aria-expanded={isSidebarOpen}
              title="Buka menu & kontrol Command Center"
              className="group flex items-center gap-2.5 rounded-full pr-3 pl-1 py-1 bg-white/[0.04] hover:bg-white/[0.1] border border-white/12 hover:border-white/30 transition-all cursor-pointer shrink-0"
            >
              <div className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 bg-white/5 p-0.5 shrink-0">
                <Image
                  src="/logo-badge-only.png"
                  alt="Logo SSCC"
                  fill
                  sizes="32px"
                  className="object-contain"
                />
              </div>
              <Menu className="w-3.5 h-3.5 text-[#a6a6b0] group-hover:text-white transition-colors" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tracking-[0.18em] uppercase text-[#9898a2] truncate">
                  KANTAH TANGSEL
                </span>
                <span className="text-[10px] font-mono text-fuchsia-300 flex items-center gap-1 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-fuchsia-400 animate-pulse" />
                  LIVE
                </span>
              </div>
              <h1 className="text-sm font-medium tracking-tight text-[#f4f4f6] truncate">
                Sentra Sultan Command Center
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs shrink-0">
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

      {/* SSCC LOGO SIDEBAR DRAWER */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-label="Menu Sentra Sultan Command Center"
            className="relative z-10 w-80 max-w-[88vw] h-full bg-[#222124]/95 backdrop-blur-2xl border-r border-white/12 shadow-2xl flex flex-col justify-between p-5 overflow-y-auto"
          >
            <div className="space-y-6">
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative w-9 h-9 rounded-full overflow-hidden border border-white/20 bg-white/5 p-0.5 shrink-0">
                    <Image
                      src="/logo-badge-only.png"
                      alt="Logo SSCC"
                      fill
                      sizes="36px"
                      className="object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold tracking-tight text-white truncate">
                      Sentra Sultan
                    </p>
                    <p className="text-[10px] font-mono text-[#8b8f8c] truncate">
                      HUMAS KANTAH TANGSEL
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSidebarOpen(false)}
                  aria-label="Tutup menu"
                  className="p-1.5 rounded-full bg-white/5 hover:bg-white/15 text-[#a6a6b0] hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Live Clock inside Drawer */}
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8b8f8c]">
                  Waktu Server
                </span>
                <span className="font-mono text-[#d4d4dc] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-fuchsia-300" />
                  {formatWibClockLabel()}
                </span>
              </div>

              {/* Navigasi Modul */}
              <div className="space-y-1.5">
                <p className="px-2 text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                  Modul Command Center
                </p>
                <Link
                  href="/"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                >
                  <Home className="w-4 h-4 text-[#8b8f8c]" />
                  <span>Beranda Utama</span>
                </Link>
                <Link
                  href="/portal"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                >
                  <Globe className="w-4 h-4 text-[#379777]" />
                  <span>Portal Web</span>
                </Link>
                <Link
                  href="/socmed"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs bg-white/10 text-white font-medium border border-white/15"
                >
                  <Share2 className="w-4 h-4 text-fuchsia-300" />
                  <span>Socmed</span>
                </Link>
                <Link
                  href="/analytic"
                  onClick={() => setIsSidebarOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                >
                  <Activity className="w-4 h-4 text-cyan-300" />
                  <span>Analytic &amp; Intelijen</span>
                </Link>
                {userRole === "admin" && (
                  <Link
                    href="/akun"
                    onClick={() => setIsSidebarOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors"
                  >
                    <Users className="w-4 h-4 text-amber-300" />
                    <span>Manajemen Akun</span>
                  </Link>
                )}
              </div>

              {/* Kontrol & Laporan Socmed */}
              <div className="space-y-1.5">
                <p className="px-2 text-[10px] font-mono uppercase tracking-[0.18em] text-[#8b8f8c]">
                  Kontrol &amp; Laporan
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsSidebarOpen(false);
                    setTodayString(formatWibLongDate());
                    setIsWaModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-[#d4d4dc] hover:bg-white/8 hover:text-white transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#379777]" />
                  <span>Briefing WA Pimpinan</span>
                </button>
                {userRole === "admin" && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsSidebarOpen(false);
                      setActiveTab((prev) => (prev === "channels" ? "notifications" : "channels"));
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer border ${
                      activeTab === "channels"
                        ? "bg-white/12 border-white/25 text-white font-medium"
                        : "border-transparent text-[#d4d4dc] hover:bg-white/8 hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Settings2 className="w-4 h-4 text-amber-300" />
                      <span>Kanal, Token &amp; Pantauan</span>
                    </span>
                    <span className="text-[11px] font-mono text-[#8b8f8c]">
                      {trackedPosts.length}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* 7 INTERACTIVE SOCIAL & REVIEW CHANNEL CARDS */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Instagram Card */}
          <button
            type="button"
            onClick={() => handleSelectChannelCard("instagram")}
            aria-pressed={platformFilter === "instagram"}
            className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              platformFilter === "instagram"
                ? "bg-fuchsia-500/12 border-fuchsia-400/70 shadow-[0_0_24px_rgba(217,70,239,0.14)]"
                : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
            }`}
          >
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
          </button>

          {/* 2. YouTube Card */}
          <button
            type="button"
            onClick={() => handleSelectChannelCard("youtube")}
            aria-pressed={platformFilter === "youtube"}
            className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              platformFilter === "youtube"
                ? "bg-rose-500/12 border-rose-400/70 shadow-[0_0_24px_rgba(244,63,94,0.14)]"
                : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
            }`}
          >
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
          </button>

          {/* 3. Facebook Page Card */}
          <button
            type="button"
            onClick={() => handleSelectChannelCard("facebook")}
            aria-pressed={platformFilter === "facebook"}
            className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              platformFilter === "facebook"
                ? "bg-sky-500/12 border-sky-400/70 shadow-[0_0_24px_rgba(56,189,248,0.14)]"
                : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
            }`}
          >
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
          </button>

          {/* 4. Threads Card */}
          <button
            type="button"
            onClick={() => handleSelectChannelCard("threads")}
            aria-pressed={platformFilter === "threads"}
            className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              platformFilter === "threads"
                ? "bg-white/12 border-white/55 shadow-[0_0_24px_rgba(255,255,255,0.10)]"
                : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {otherThreads?.avatarUrl ? (
                  <img
                    src={otherThreads.avatarUrl}
                    alt={otherThreads.accountName}
                    className="w-10 h-10 rounded-full border border-white/30 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/10 border border-white/25 flex items-center justify-center shrink-0">
                    <AtSign className="w-4 h-4 text-white" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f6] truncate">Threads</p>
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">
                    {otherThreads?.handle || "@kantahtangsel"}
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                  otherThreads?.status === "connected"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                    : otherThreads?.status === "error"
                      ? "bg-rose-500/15 text-rose-300 border-rose-400/35"
                      : "bg-amber-500/15 text-amber-300 border-amber-400/35"
                }`}
              >
                {otherThreads?.status === "connected"
                  ? "TERHUBUNG"
                  : otherThreads?.status === "error"
                    ? "PERLU TOKEN"
                    : "BELUM KONEK"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Utas</p>
                <p className="text-base font-medium font-mono text-white">{threadsPosts.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Balasan</p>
                <p className="text-base font-medium font-mono text-white">{threadsComments.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Mentions</p>
                <p className="text-base font-medium font-mono text-cyan-300">{threadsPublicMentions.length}</p>
              </div>
            </div>
          </button>

          {/* 5. TikTok Card */}
          <button
            type="button"
            onClick={() => handleSelectChannelCard("tiktok")}
            aria-pressed={platformFilter === "tiktok"}
            className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              platformFilter === "tiktok"
                ? "bg-cyan-500/12 border-cyan-400/70 shadow-[0_0_24px_rgba(34,211,238,0.14)]"
                : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                  <Video className="w-4 h-4 text-cyan-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f6] truncate">TikTok</p>
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">@kantahtangsel</p>
                </div>
              </div>
              <span className="text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 whitespace-nowrap shrink-0">
                {tiktokTracked.length > 0 ? "TERPANTAU" : "MANUAL"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Pantauan</p>
                <p className="text-base font-medium font-mono text-white">{tiktokTracked.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Views</p>
                <p className="text-base font-medium font-mono text-cyan-300">
                  {tiktokViews.toLocaleString("id-ID")}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Alert</p>
                <p className={`text-base font-medium font-mono ${tiktokAlerts > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                  {tiktokAlerts}
                </p>
              </div>
            </div>
          </button>

          {/* 6. X / Twitter Card */}
          <button
            type="button"
            onClick={() => handleSelectChannelCard("twitter")}
            aria-pressed={platformFilter === "twitter"}
            className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              platformFilter === "twitter"
                ? "bg-white/12 border-white/55 shadow-[0_0_24px_rgba(255,255,255,0.10)]"
                : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full bg-slate-500/15 border border-white/25 flex items-center justify-center shrink-0">
                  <Share2 className="w-4 h-4 text-[#e2e2ea]" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f6] truncate">X / Twitter</p>
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">@kantahtangsel</p>
                </div>
              </div>
              <span className="text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full bg-white/10 text-[#d4d4dc] border border-white/20 whitespace-nowrap shrink-0">
                {xTracked.length > 0 ? "TERPANTAU" : "MANUAL"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Pantauan</p>
                <p className="text-base font-medium font-mono text-white">{xTracked.length}</p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Interaksi</p>
                <p className="text-base font-medium font-mono text-white">
                  {xInteractions.toLocaleString("id-ID")}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Alert</p>
                <p className={`text-base font-medium font-mono ${xAlerts > 0 ? "text-rose-400" : "text-emerald-400"}`}>
                  {xAlerts}
                </p>
              </div>
            </div>
          </button>

          {/* 7. Google Review Card */}
          <button
            type="button"
            onClick={() => {
              setPlatformFilter("all");
              setActiveTab((prev) => (prev === "google-review" ? "notifications" : "google-review"));
            }}
            aria-pressed={activeTab === "google-review"}
            className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
              activeTab === "google-review"
                ? "bg-amber-400/12 border-amber-400/70 shadow-[0_0_24px_rgba(251,191,36,0.14)]"
                : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-3.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-full bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#f4f4f6] truncate">Google Review</p>
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">Google Maps · Tangsel</p>
                </div>
              </div>
              <span className="text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 whitespace-nowrap shrink-0">
                ARSIP AUDIT
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Ulasan ★1</p>
                <p className="text-base font-medium font-mono text-white">
                  {GOOGLE_REVIEWS_BINTANG_SATU.length}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">2026</p>
                <p className="text-base font-medium font-mono text-amber-300">
                  {GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2026").length}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">2025</p>
                <p className="text-base font-medium font-mono text-white">
                  {GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => String(r.year) === "2025").length}
                </p>
              </div>
            </div>
          </button>
        </section>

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

        {/* DEFAULT VIEW: KOTAK MASUK KOMENTAR & PANTAUAN KONTEN SOSMED */}
        {(activeTab === "notifications" || (activeTab === "channels" && userRole !== "admin")) && (
          <div>
            <LiveNotificationFeed
              platformFilter={platformFilter}
              onResetPlatformFilter={() => setPlatformFilter("all")}
              igProfile={igProfile}
              igPosts={igPosts}
              igComments={igComments}
              igEvents={igEvents}
              facebook={otherFb}
              threads={otherThreads}
              trackedPosts={trackedPosts}
              ytChannel={ytChannel}
              ytVideos={ytVideos}
              ytComments={ytComments}
              ytEvents={ytEvents}
            />
          </div>
        )}

        {/* GOOGLE REVIEW AUDIT VIEW (CLICKED VIA GOOGLE REVIEW CARD) */}
        {activeTab === "google-review" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab("notifications")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-white/12 text-xs text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Live Feed</span>
              </button>
            </div>
            <GoogleReviewAuditPanel variant="inline" />
          </div>
        )}

        {/* ADMIN ONLY (VIA SIDEBAR): KANAL, TOKEN API & PANTAUAN MANUAL */}
        {activeTab === "channels" && userRole === "admin" && (
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab("notifications")}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-white/12 text-xs text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Live Feed</span>
              </button>
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300/90">
                Pengaturan Kanal &amp; Token (Admin)
              </span>
            </div>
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
