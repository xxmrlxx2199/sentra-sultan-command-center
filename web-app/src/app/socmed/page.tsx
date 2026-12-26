"use client";
/* eslint-disable @next/next/no-img-element */

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  AtSign,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  KeyRound,
  Printer,
  Radio,
  RefreshCw,
  Share2,
  ShieldAlert,
  SlidersHorizontal,
  Star,
  Video,
} from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import CommandCenterSidebar, {
  SidebarMobileTrigger,
} from "@/components/CommandCenterSidebar";
import GoogleReviewAuditPanel from "@/components/GoogleReviewAuditPanel";
import LiveNotificationFeed, { type NotifPlatformFilter } from "@/components/LiveNotificationFeed";
import OtherSocialChannelsPanel from "@/components/OtherSocialChannelsPanel";
import SocmedPrintReport from "@/components/social/SocmedPrintReport";
import { WhatsAppBriefModal } from "@/components/portal/PortalModals";
import StardustCursor from "@/components/StardustCursor";
import SessionControls, {
  ClientRole,
  getCachedClientRole,
} from "@/components/SessionControls";
import { resolveAdaptiveSocmedSyncPolicy } from "@/lib/socmed-sync-policy";
import {
  generateSocmedExcelBytes,
  type SocmedChannelSummaryRow,
  type SocmedFeedExportRow,
  type SocmedReportInput,
} from "@/lib/portal-report-export";
import { formatWibDateKey, formatWibLongDate } from "@/lib/wib-time";
import {
  GOOGLE_MAPS_DIRECT_PLACE_URL,
  GOOGLE_REVIEWS_BINTANG_SATU,
  type GoogleReviewItem,
} from "@/types/news";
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

function SocmedPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawChannel = searchParams.get("channel");
  const activeTab: SocmedTab =
    rawChannel === "google-review"
      ? "google-review"
      : rawChannel === "channels"
      ? "channels"
      : "notifications";

  const setActiveTab = useCallback(
    (next: SocmedTab) => {
      router.replace(
        next === "notifications" ? "/socmed" : `/socmed?channel=${next}`,
        { scroll: false }
      );
    },
    [router]
  );

  const [platformFilter, setPlatformFilter] = useState<NotifPlatformFilter>("all");
  const [userRole, setUserRole] = useState<ClientRole>(() => getCachedClientRole());

  const handleSelectChannelCard = (target: Exclude<NotifPlatformFilter, "all">) => {
    const wasGoogleReview = activeTab === "google-review";
    setActiveTab("notifications");
    setPlatformFilter((prev) => (!wasGoogleReview && prev === target ? "all" : target));
  };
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

  // Google Reviews Live State (Serper.dev)
  const [googleReviews, setGoogleReviews] = useState<GoogleReviewItem[]>(GOOGLE_REVIEWS_BINTANG_SATU);
  const [grLoading, setGrLoading] = useState(false);
  const [grError, setGrError] = useState("");
  const [grMode, setGrMode] = useState<"live" | "fallback">("fallback");
  const [grLastSyncedWib, setGrLastSyncedWib] = useState<string | null>(null);
  const [grPlaceRating, setGrPlaceRating] = useState<number | null>(null);
  const [grPlaceRatingCount, setGrPlaceRatingCount] = useState<number | null>(null);
  const [grMapsUrl, setGrMapsUrl] = useState<string>(GOOGLE_MAPS_DIRECT_PLACE_URL);

  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [todayString, setTodayString] = useState("Hari Ini");

  useEffect(() => {
    const id = window.setTimeout(() => {
      setTodayString(formatWibLongDate());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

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

  const fetchGoogleReviews = useCallback(async (forceRefresh = false) => {
    setGrLoading(true);
    setGrError("");
    try {
      const url = forceRefresh ? "/api/google-reviews?refresh=1" : "/api/google-reviews";
      const res = await fetch(url, { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        mode?: "live" | "fallback";
        reviews?: GoogleReviewItem[];
        lastSyncedAtWib?: string | null;
        place?: {
          rating?: number | null;
          ratingCount?: number | null;
          mapsUrl?: string;
        };
        error?: string;
      };
      if (!res.ok || data.success === false) {
        setGrError(data.error || "Gagal memuat Google Review dari Serper.");
        return;
      }
      if (Array.isArray(data.reviews)) setGoogleReviews(data.reviews);
      setGrMode(data.mode === "live" ? "live" : "fallback");
      setGrLastSyncedWib(data.lastSyncedAtWib ?? null);
      setGrPlaceRating(typeof data.place?.rating === "number" ? data.place.rating : null);
      setGrPlaceRatingCount(
        typeof data.place?.ratingCount === "number" ? data.place.ratingCount : null
      );
      if (data.place?.mapsUrl) setGrMapsUrl(data.place.mapsUrl);
      if (data.error) setGrError(data.error);
    } catch {
      setGrError("Koneksi ke endpoint /api/google-reviews gagal.");
    } finally {
      setGrLoading(false);
    }
  }, []);

  const refreshAll = useCallback(
    (forceRefresh = true) => {
      void fetchInstagram(forceRefresh);
      void fetchYouTube(forceRefresh);
      void fetchOtherChannels(forceRefresh);
      void fetchGoogleReviews(forceRefresh);
    },
    [fetchInstagram, fetchYouTube, fetchOtherChannels, fetchGoogleReviews]
  );

  useEffect(() => {
    let active = true;
    const initFetch = async () => {
      await Promise.resolve();
      if (!active) return;
      void fetchInstagram(false);
      void fetchYouTube(false);
      void fetchOtherChannels();
      void fetchGoogleReviews(false);
    };
    void initFetch();
    return () => {
      active = false;
    };
  }, [fetchInstagram, fetchYouTube, fetchOtherChannels, fetchGoogleReviews]);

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

  const isRefreshing = ytLoading || igLoading || otherLoading || grLoading;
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

  const googleReviews2026 = useMemo(
    () => googleReviews.filter((r) => String(r.year) === "2026").length,
    [googleReviews]
  );
  const googleReviewsFollowUp = useMemo(
    () => googleReviews.filter((r) => r.status === "perlu_tindak_lanjut"),
    [googleReviews]
  );

  const socmedWaBriefText = useMemo(() => {
    const today = todayString || "Hari Ini";
    const totalAlerts =
      igAlertCount +
      ytAlertCount +
      fbComments.filter((x) => x.isAlert).length +
      threadsComments.filter((x) => x.isAlert).length +
      threadsPublicMentions.filter((x) => x.isAlert).length +
      tiktokAlerts +
      xAlerts;

    let text = `*LAPORAN MONITORING MEDIA SOSIAL & ULASAN PUBLIK*\n`;
    text += `*Kantor Pertanahan Kota Tangerang Selatan*\n`;
    text += `Tanggal: ${today}\n\n`;
    text += `*RINGKASAN EKSEKUTIF:*\n`;
    text += `• Total Komentar / Mention Terpantau: ${totalLiveComments} (Perlu Perhatian: ${totalAlerts})\n`;
    text += `• Instagram (@${igProfile?.username || "kantahtangsel"}): ${(igProfile?.followersCount ?? 0).toLocaleString("id-ID")} pengikut | ${igComments.length} komentar | ${igAlertCount} alert\n`;
    text += `• YouTube (${ytChannel?.customUrl || "@kantahtangsel"}): ${(ytChannel?.subscriberCount ?? 0).toLocaleString("id-ID")} subscriber | ${ytComments.length} komentar | ${ytAlertCount} alert\n`;
    text += `• Facebook Page: ${otherFb?.status === "connected" ? `${(otherFb.followersCount ?? 0).toLocaleString("id-ID")} pengikut | ${fbPosts.length} unggahan | ${fbComments.length} komentar` : "Belum terhubung"}\n`;
    text += `• Threads (${otherThreads?.handle || "@kantahtangsel"}): ${otherThreads?.status === "connected" ? `${threadsPosts.length} utas | ${threadsComments.length} balasan | ${threadsPublicMentions.length} mention` : "Belum terhubung"}\n`;
    text += `• TikTok (@kantahtangsel): ${tiktokTracked.length} pantauan | ${tiktokViews.toLocaleString("id-ID")} views | ${tiktokAlerts} alert\n`;
    text += `• X / Twitter (@kantahtangsel): ${xTracked.length} pantauan | ${xInteractions.toLocaleString("id-ID")} interaksi | ${xAlerts} alert\n`;
    text += `• Google Review ★1: ${googleReviews.length} ulasan (2026: ${googleReviews2026} | Belum Dibalas: ${googleReviewsFollowUp.length})\n\n`;

    const alertLines: string[] = [];
    for (const c of igComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [IG] ${c.username}: "${c.text.slice(0, 120)}" (${c.postUrl})`);
    }
    for (const c of ytComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [YouTube] ${c.author}: "${c.text.slice(0, 120)}" (${c.videoUrl})`);
    }
    for (const c of fbComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [FB] ${c.username}: "${c.text.slice(0, 120)}" (${c.postUrl})`);
    }
    for (const c of threadsComments.filter((x) => x.isAlert)) {
      alertLines.push(`- [Threads] ${c.username}: "${c.text.slice(0, 120)}" (${c.postUrl})`);
    }
    for (const m of threadsPublicMentions.filter((x) => x.isAlert)) {
      alertLines.push(`- [Threads Mention] ${m.username}: "${m.text.slice(0, 120)}" (${m.permalink})`);
    }
    for (const p of trackedPosts.filter((x) => x.isAlert)) {
      const label = p.platform === "tiktok" ? "TikTok" : p.platform === "twitter" ? "X" : p.platform.toUpperCase();
      alertLines.push(`- [${label}] ${p.authorHandle || p.authorName}: "${(p.title || p.caption).slice(0, 120)}" (${p.url})`);
    }
    for (const r of googleReviewsFollowUp.slice(0, 3)) {
      alertLines.push(`- [Google Review ★1 ${r.year}] ${r.author} (${r.category}): "${r.reviewText.slice(0, 100)}" (${r.reviewUrl})`);
    }

    if (alertLines.length > 0) {
      text += `🚨 *ATENSI KHUSUS / PERLU PERHATIAN (${alertLines.length}):*\n`;
      text += alertLines.slice(0, 10).join("\n") + "\n\n";
    } else {
      text += `✅ Tidak ada komentar atau ulasan berkategori peringatan pada pantauan terbaru (${totalLiveComments} komentar terpantau).\n\n`;
    }
    text += `_Disusun otomatis melalui Command Center Humas Kantah Tangsel_`;
    return text;
  }, [
    todayString,
    igProfile,
    igComments,
    igAlertCount,
    ytChannel,
    ytComments,
    ytAlertCount,
    otherFb,
    fbPosts,
    fbComments,
    otherThreads,
    threadsPosts,
    threadsComments,
    threadsPublicMentions,
    tiktokTracked,
    tiktokViews,
    tiktokAlerts,
    xTracked,
    xInteractions,
    xAlerts,
    trackedPosts,
    googleReviews,
    googleReviews2026,
    googleReviewsFollowUp,
    totalLiveComments,
  ]);

  const socmedReportInput = useMemo<SocmedReportInput>(() => {
    const channelRows: SocmedChannelSummaryRow[] = [
      {
        channel: "Instagram",
        account: `@${igProfile?.username || "kantahtangsel"}`,
        status: igDiagnostics?.mode === "live" ? "TERHUBUNG" : igDiagnostics?.mode?.toUpperCase() || "API",
        audienceOrTotal: igProfile?.followersCount ?? 0,
        commentOrTrackedCount: igComments.length,
        alertCount: igAlertCount,
        note: `${igPosts.length} postingan terbaru`,
      },
      {
        channel: "YouTube",
        account: ytChannel?.customUrl || "@kantahtangsel",
        status: ytChannel ? "TERHUBUNG" : "API",
        audienceOrTotal: ytChannel?.subscriberCount ?? 0,
        commentOrTrackedCount: ytComments.length,
        alertCount: ytAlertCount,
        note: `${ytVideos.length} video terpantau`,
      },
      {
        channel: "Facebook Page",
        account: otherFb?.status === "connected" ? otherFb.accountName : otherFb?.handle || "Kantah Tangsel",
        status: otherFb?.status === "connected" ? "TERHUBUNG" : otherFb?.status === "error" ? "PERLU TOKEN" : "BELUM KONEK",
        audienceOrTotal: otherFb?.followersCount ?? 0,
        commentOrTrackedCount: fbComments.length,
        alertCount: fbComments.filter((x) => x.isAlert).length,
        note: `${fbPosts.length} unggahan | ${fbEngagementCount} interaksi`,
      },
      {
        channel: "Threads",
        account: otherThreads?.handle || "@kantahtangsel",
        status: otherThreads?.status === "connected" ? "TERHUBUNG" : otherThreads?.status === "error" ? "PERLU TOKEN" : "BELUM KONEK",
        audienceOrTotal: threadsPosts.length,
        commentOrTrackedCount: threadsComments.length + threadsPublicMentions.length,
        alertCount:
          threadsComments.filter((x) => x.isAlert).length +
          threadsPublicMentions.filter((x) => x.isAlert).length,
        note: `${threadsComments.length} balasan | ${threadsPublicMentions.length} mention`,
      },
      {
        channel: "TikTok",
        account: "@kantahtangsel",
        status: tiktokTracked.length > 0 ? "TERPANTAU" : "MANUAL",
        audienceOrTotal: tiktokViews,
        commentOrTrackedCount: tiktokTracked.length,
        alertCount: tiktokAlerts,
        note: "Angka Pengikut/Total berisi total views",
      },
      {
        channel: "X / Twitter",
        account: "@kantahtangsel",
        status: xTracked.length > 0 ? "TERPANTAU" : "MANUAL",
        audienceOrTotal: xInteractions,
        commentOrTrackedCount: xTracked.length,
        alertCount: xAlerts,
        note: "Angka Pengikut/Total berisi total interaksi",
      },
      {
        channel: "Google Review",
        account: "Google Maps · Tangsel",
        status: grMode === "live" ? "LIVE SERPER" : "ARSIP AUDIT",
        audienceOrTotal: googleReviews.length,
        commentOrTrackedCount: googleReviews2026,
        alertCount: googleReviewsFollowUp.length,
        note:
          grPlaceRating !== null
            ? `${grPlaceRating.toFixed(1)}★ (${(grPlaceRatingCount ?? 0).toLocaleString("id-ID")} total ulasan) | Kolom Tengah: ulasan 2026`
            : "Total ulasan ★1 | Kolom Tengah: ulasan 2026",
      },
    ];

    const allFeedRows: Array<SocmedFeedExportRow & { platformKey: Exclude<NotifPlatformFilter, "all"> }> = [
      ...igComments.map((c) => ({
        platformKey: "instagram" as const,
        timestamp: c.publishedAt,
        platform: "Instagram",
        kind: "Komentar",
        actor: c.username,
        isAlert: c.isAlert,
        text: c.text,
        context: c.postCaption || "-",
        url: c.postUrl,
      })),
      ...ytComments.map((c) => ({
        platformKey: "youtube" as const,
        timestamp: c.publishedAt,
        platform: "YouTube",
        kind: c.sourceType === "public_news" ? "Komentar Publik" : "Komentar Resmi",
        actor: c.author,
        isAlert: c.isAlert,
        text: c.text,
        context: c.videoTitle || "-",
        url: c.videoUrl,
      })),
      ...fbComments.map((c) => ({
        platformKey: "facebook" as const,
        timestamp: c.publishedAt,
        platform: "Facebook",
        kind: "Komentar",
        actor: c.username,
        isAlert: c.isAlert,
        text: c.text,
        context: c.postText || "-",
        url: c.postUrl,
      })),
      ...threadsComments.map((c) => ({
        platformKey: "threads" as const,
        timestamp: c.publishedAt,
        platform: "Threads",
        kind: "Balasan",
        actor: c.username,
        isAlert: c.isAlert,
        text: c.text,
        context: c.postText || "-",
        url: c.postUrl,
      })),
      ...threadsPublicMentions.map((m) => ({
        platformKey: "threads" as const,
        timestamp: m.publishedAt,
        platform: "Threads",
        kind: "Mention Publik",
        actor: m.username,
        isAlert: m.isAlert,
        text: m.text,
        context: `Kata kunci: ${m.matchedQuery}`,
        url: m.permalink,
      })),
      ...trackedPosts.map((p) => ({
        platformKey: p.platform,
        timestamp: p.publishedAt,
        platform:
          p.platform === "tiktok"
            ? "TikTok"
            : p.platform === "twitter"
            ? "X / Twitter"
            : p.platform === "facebook"
            ? "Facebook"
            : "Threads",
        kind: "Pantauan Post",
        actor: p.authorHandle || p.authorName,
        isAlert: p.isAlert,
        text: p.caption || p.title,
        context: p.note || p.title || "-",
        url: p.url,
      })),
    ];

    const scopedFeed =
      activeTab === "notifications" && platformFilter !== "all"
        ? allFeedRows.filter((r) => r.platformKey === platformFilter)
        : allFeedRows;
    const filterLabel =
      activeTab === "notifications" && platformFilter !== "all"
        ? `Filter Kanal: ${platformFilter.toUpperCase()}`
        : "Semua Kanal & Google Review";

    return {
      generatedAtLabel: todayString || "Hari Ini",
      filterLabel,
      channelRows,
      feedRows: scopedFeed,
      googleReviews,
    };
  }, [
    activeTab,
    platformFilter,
    todayString,
    igProfile,
    igDiagnostics,
    igPosts.length,
    igComments,
    igAlertCount,
    ytChannel,
    ytVideos.length,
    ytComments,
    ytAlertCount,
    otherFb,
    fbPosts.length,
    fbComments,
    fbEngagementCount,
    otherThreads,
    threadsPosts.length,
    threadsComments,
    threadsPublicMentions,
    tiktokTracked.length,
    tiktokViews,
    tiktokAlerts,
    xTracked.length,
    xInteractions,
    xAlerts,
    trackedPosts,
    googleReviews,
    googleReviews2026,
    googleReviewsFollowUp.length,
    grMode,
    grPlaceRating,
    grPlaceRatingCount,
  ]);

  const handleExportSocmedExcel = () => {
    const bytes = generateSocmedExcelBytes({
      ...socmedReportInput,
      generatedAtLabel: todayString || formatWibLongDate(),
    });
    const copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", objectUrl);
    link.setAttribute("download", `Rekap_Socmed_Review_Kantah_Tangsel_${formatWibDateKey()}.xlsx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  };

  const handlePrintSocmedPdf = () => {
    setTodayString(formatWibLongDate());
    setIsWaModalOpen(false);
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleCopySocmedWa = () => {
    navigator.clipboard?.writeText(socmedWaBriefText).catch(() => {});
    setCopiedWa(true);
    window.setTimeout(() => setCopiedWa(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124] print:bg-white print:text-slate-900">
      <div className="print:hidden">
      <main className="relative min-h-screen overflow-x-clip bg-[#222124] text-[#f4f4f6] font-sans selection:bg-white selection:text-[#222124]">
      <AmbientParticleBackdrop />
      <StardustCursor />

      <CommandCenterSidebar
        activeModule="socmed"
        activeNavKey={activeTab === "channels" ? "socmed-channels" : "socmed"}
        userRole={userRole}
      >
        {/* STICKY MINIMAL DARK HEADER */}
        <header className="border-b border-white/10 bg-[#222124]/80 backdrop-blur-xl sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <SidebarMobileTrigger />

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
                  {activeTab === "channels"
                    ? "Kanal, Token & Pantauan"
                    : activeTab === "google-review"
                    ? "Socmed & Review — Google Review"
                    : "Socmed & Review"}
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

        <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* Page-level Socmed & Review Actions Toolbar (matching Portal Web) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#29282c]/70 backdrop-blur-xl px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {activeTab !== "channels" ? (
              <div
                role="tablist"
                aria-label="Tampilan Socmed dan Review"
                className="inline-flex items-center gap-1 bg-[#222124] p-0.5 rounded-xl border border-white/10"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "notifications"}
                  onClick={() => setActiveTab("notifications")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                    activeTab === "notifications"
                      ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                      : "text-[#a6a6b0] hover:text-white"
                  }`}
                >
                  <Share2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Live Feed &amp; Komentar</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "google-review"}
                  onClick={() => {
                    setPlatformFilter("all");
                    setActiveTab("google-review");
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                    activeTab === "google-review"
                      ? "bg-amber-400/20 text-amber-200 border border-amber-400/40 font-medium"
                      : "text-[#a6a6b0] hover:text-white"
                  }`}
                >
                  <Star className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                  <span>Google Review ({googleReviews.length})</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("notifications")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/12 border border-white/12 text-xs text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali ke Live Feed</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTodayString(formatWibLongDate());
                setIsWaModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-[#379777]" />
              <span>Briefing WA</span>
            </button>
            <button
              type="button"
              onClick={handleExportSocmedExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span>Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={handlePrintSocmedPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] hover:text-white transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-sky-300" />
              <span>Cetak PDF</span>
            </button>
          </div>
        </div>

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
              setActiveTab(activeTab === "google-review" ? "notifications" : "google-review");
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
                  <p className="text-[11px] font-mono text-[#9898a2] truncate">
                    {grPlaceRating !== null
                      ? `${grPlaceRating.toFixed(1)}★ · ${(grPlaceRatingCount ?? 0).toLocaleString("id-ID")} ulasan`
                      : "Google Maps · Tangsel"}
                  </p>
                </div>
              </div>
              <span
                className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                  grMode === "live"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                    : "bg-amber-400/15 text-amber-300 border-amber-400/30"
                }`}
              >
                {grMode === "live" ? "LIVE SERPER" : "ARSIP AUDIT"}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Ulasan ★1</p>
                <p className="text-base font-medium font-mono text-white">
                  {googleReviews.length}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">2026</p>
                <p className="text-base font-medium font-mono text-amber-300">
                  {googleReviews2026}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Belum Balas</p>
                <p
                  className={`text-base font-medium font-mono ${
                    googleReviewsFollowUp.length > 0 ? "text-rose-400" : "text-emerald-400"
                  }`}
                >
                  {googleReviewsFollowUp.length}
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
        {activeTab === "notifications" && (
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

        {/* GOOGLE REVIEW AUDIT VIEW (CLICKED VIA TAB OR GOOGLE REVIEW CARD) */}
        {activeTab === "google-review" && (
          <GoogleReviewAuditPanel
            variant="inline"
            reviews={googleReviews}
            loading={grLoading}
            error={grError}
            mode={grMode}
            lastSyncedAtWib={grLastSyncedWib}
            placeRating={grPlaceRating}
            placeRatingCount={grPlaceRatingCount}
            mapsUrl={grMapsUrl}
            canRefresh={userRole === "admin" || userRole === "operator"}
            onRefresh={() => void fetchGoogleReviews(true)}
          />
        )}

        {/* KANAL, TOKEN API & PANTAUAN MANUAL (token tetap khusus Admin) */}
        {activeTab === "channels" && (
          <div className="space-y-6">
            <div className="flex items-center justify-end">
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-300/90">
                {userRole === "admin"
                  ? "Pengaturan Kanal & Token (Admin)"
                  : "Daftar Kanal & Pantauan"}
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
      </CommandCenterSidebar>

      <WhatsAppBriefModal
        open={isWaModalOpen}
        waBriefText={socmedWaBriefText}
        copiedWA={copiedWa}
        onCopy={handleCopySocmedWa}
        onPrintPdf={handlePrintSocmedPdf}
        onClose={() => setIsWaModalOpen(false)}
      />
      </main>
      </div>

      <SocmedPrintReport report={socmedReportInput} />
    </div>
  );
}

export default function SocmedPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#222124]" />}>
      <SocmedPageInner />
    </Suspense>
  );
}
