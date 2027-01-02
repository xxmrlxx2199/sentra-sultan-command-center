"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowUpRight,
  AtSign,
  Camera,
  CheckCircle2,
  FileSpreadsheet,
  Globe,
  Link2,
  MessageSquare,
  PlusCircle,
  Printer,
  RefreshCw,
  Search,
  Share2,
  Star,
  ThumbsUp,
  Video,
  X,
} from "lucide-react";
import AmbientParticleBackdrop from "@/components/AmbientParticleBackdrop";
import CommandCenterSidebar, {
  SidebarMobileTrigger,
} from "@/components/CommandCenterSidebar";
import GoogleReviewAuditPanel from "@/components/GoogleReviewAuditPanel";
import { WhatsAppBriefModal } from "@/components/portal/PortalModals";
import SocmedPrintReport from "@/components/social/SocmedPrintReport";
import TrackedPostsSection from "@/components/social/TrackedPostsSection";
import StardustCursor from "@/components/StardustCursor";
import SessionControls, {
  ClientRole,
  getCachedClientRole,
} from "@/components/SessionControls";
import { classifyNewsKaswil, normalizeKaswilOverride } from "@/lib/kaswil-classification";
import {
  generateSocmedExcelBytes,
  type SocmedChannelSummaryRow,
  type SocmedFeedExportRow,
  type SocmedReportInput,
} from "@/lib/portal-report-export";
import type {
  OtherSocialPlatform,
  TrackedSocialPost,
} from "@/lib/social-storage";
import type {
  SocialMentionPlatform,
  SocialMentionsStats,
  StoredSocialMention,
} from "@/lib/social-mentions-store";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime, formatWibDateKey, formatWibLongDate } from "@/lib/wib-time";
import {
  estimateFiveStarReviewsForNextRating,
  GOOGLE_MAPS_DIRECT_PLACE_URL,
  GOOGLE_REVIEWS_BINTANG_SATU,
  type GoogleReviewItem,
  type GoogleReviewStarBreakdown,
} from "@/types/news";

type SocmedTab = "mentions" | "google-review" | "tracked";
type SourceScope = "public" | "alert" | "official" | "all";
type PlatformFilter = "all" | SocialMentionPlatform;

const PLATFORM_META: Record<
  SocialMentionPlatform,
  {
    label: string;
    handle: string;
    cardActive: string;
    iconBg: string;
    iconClass: string;
    badgeClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  instagram: {
    label: "Instagram",
    handle: "@kantahtangsel",
    cardActive: "bg-fuchsia-500/12 border-fuchsia-400/70 shadow-[0_0_24px_rgba(217,70,239,0.14)]",
    iconBg: "bg-fuchsia-500/15 border-fuchsia-400/30",
    iconClass: "text-fuchsia-300",
    badgeClass: "bg-fuchsia-500/15 border-fuchsia-400/35 text-fuchsia-200",
    Icon: Camera,
  },
  threads: {
    label: "Threads",
    handle: "@kantahtangsel",
    cardActive: "bg-white/12 border-white/55 shadow-[0_0_24px_rgba(255,255,255,0.10)]",
    iconBg: "bg-white/10 border-white/25",
    iconClass: "text-white",
    badgeClass: "bg-white/12 border-white/25 text-white",
    Icon: AtSign,
  },
  youtube: {
    label: "YouTube",
    handle: "@kantahtangsel",
    cardActive: "bg-rose-500/12 border-rose-400/70 shadow-[0_0_24px_rgba(244,63,94,0.14)]",
    iconBg: "bg-rose-500/15 border-rose-400/30",
    iconClass: "text-rose-300",
    badgeClass: "bg-rose-500/15 border-rose-400/35 text-rose-200",
    Icon: Video,
  },
  facebook: {
    label: "Facebook",
    handle: "Kantah Tangsel",
    cardActive: "bg-sky-500/12 border-sky-400/70 shadow-[0_0_24px_rgba(56,189,248,0.14)]",
    iconBg: "bg-sky-500/15 border-sky-400/30",
    iconClass: "text-sky-300",
    badgeClass: "bg-sky-500/15 border-sky-400/35 text-sky-200",
    Icon: Globe,
  },
  tiktok: {
    label: "TikTok",
    handle: "@kantahtangsel",
    cardActive: "bg-cyan-500/12 border-cyan-400/70 shadow-[0_0_24px_rgba(34,211,238,0.14)]",
    iconBg: "bg-cyan-500/15 border-cyan-400/30",
    iconClass: "text-cyan-300",
    badgeClass: "bg-cyan-500/15 border-cyan-400/35 text-cyan-200",
    Icon: Video,
  },
  twitter: {
    label: "X / Twitter",
    handle: "@kantahtangsel",
    cardActive: "bg-white/12 border-white/55 shadow-[0_0_24px_rgba(255,255,255,0.10)]",
    iconBg: "bg-slate-500/15 border-white/25",
    iconClass: "text-[#e2e2ea]",
    badgeClass: "bg-white/10 border-white/20 text-[#d4d4dc]",
    Icon: Share2,
  },
};

const PLATFORM_ORDER: SocialMentionPlatform[] = [
  "instagram",
  "threads",
  "youtube",
  "facebook",
  "tiktok",
  "twitter",
];

const MENTIONS_PAGE_SIZE = 200;

function mergeMentionsById(
  prev: StoredSocialMention[],
  next: StoredSocialMention[]
): StoredSocialMention[] {
  const map = new Map<string, StoredSocialMention>();
  for (const item of prev) map.set(item.id, item);
  for (const item of next) map.set(item.id, item);
  return Array.from(map.values()).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

function sentimentBadgeClass(sentiment: string): string {
  if (sentiment === "positif" || sentiment === "Positif") {
    return "bg-emerald-500/15 border-emerald-400/35 text-emerald-300";
  }
  if (sentiment === "negatif" || sentiment === "Negatif") {
    return "bg-rose-500/15 border-rose-400/35 text-rose-300";
  }
  return "bg-white/8 border-white/15 text-[#c2c2cc]";
}

function SocmedPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawChannel = searchParams.get("channel");
  const activeTab: SocmedTab =
    rawChannel === "google-review"
      ? "google-review"
      : rawChannel === "tracked" || rawChannel === "channels"
      ? "tracked"
      : "mentions";

  const setActiveTab = useCallback(
    (next: SocmedTab) => {
      router.replace(
        next === "mentions" ? "/socmed" : `/socmed?channel=${next}`,
        { scroll: false }
      );
    },
    [router]
  );

  const [userRole, setUserRole] = useState<ClientRole>(() => getCachedClientRole());
  const canMutate = userRole === "admin" || userRole === "operator";
  const isAdmin = userRole === "admin";

  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>("all");
  const [sourceScope, setSourceScope] = useState<SourceScope>("public");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddTrackedForm, setShowAddTrackedForm] = useState(false);

  // Source 1: Social Mentions (PostgreSQL / Serper.dev, paginated per sourceType + exact SQL stats)
  const [publicMentions, setPublicMentions] = useState<StoredSocialMention[]>([]);
  const [officialArchiveMentions, setOfficialArchiveMentions] = useState<StoredSocialMention[]>([]);
  const [mentionStats, setMentionStats] = useState<SocialMentionsStats | null>(null);
  const [publicHasMoreFlag, setPublicHasMoreFlag] = useState(false);
  const [officialHasMoreFlag, setOfficialHasMoreFlag] = useState(false);
  const [mentionsLoading, setMentionsLoading] = useState(false);
  const [loadingMoreMentions, setLoadingMoreMentions] = useState(false);
  const [mentionsError, setMentionsError] = useState("");

  // Source 2: Tracked Manual Links (PostgreSQL)
  const [trackedPosts, setTrackedPosts] = useState<TrackedSocialPost[]>([]);
  const [trackedLoading, setTrackedLoading] = useState(false);
  const [trackedError, setTrackedError] = useState("");

  // Source 3: Google Reviews ★1 (Serper.dev)
  const [googleReviews, setGoogleReviews] = useState<GoogleReviewItem[]>(GOOGLE_REVIEWS_BINTANG_SATU);
  const [grLoading, setGrLoading] = useState(false);
  const [grError, setGrError] = useState("");
  const [grMode, setGrMode] = useState<"live" | "fallback">("fallback");
  const [grLastSyncedWib, setGrLastSyncedWib] = useState<string | null>(null);
  const [grPlaceRating, setGrPlaceRating] = useState<number | null>(null);
  const [grPlaceRatingCount, setGrPlaceRatingCount] = useState<number | null>(null);
  const [grAllReviews, setGrAllReviews] = useState<GoogleReviewItem[]>([]);
  const [grStarBreakdown, setGrStarBreakdown] = useState<GoogleReviewStarBreakdown | null>(null);
  const [grMapsUrl, setGrMapsUrl] = useState<string>(GOOGLE_MAPS_DIRECT_PLACE_URL);

  // On-demand Serper search feedback (Admin)
  const [scanningSerper, setScanningSerper] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // WA Brief modal
  const [isWaModalOpen, setIsWaModalOpen] = useState(false);
  const [copiedWa, setCopiedWa] = useState(false);
  const [todayString, setTodayString] = useState("Hari Ini");

  useEffect(() => {
    const id = window.setTimeout(() => {
      setTodayString(formatWibLongDate());
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const fetchMentions = useCallback(async () => {
    setMentionsLoading(true);
    setMentionsError("");
    try {
      // Split public/manual from official archive so older citizen mentions are not truncated by the 200-row API cap.
      const [pubRes, archRes] = await Promise.all([
        fetch(`/api/mentions?scope=social&sourceType=public,manual&limit=${MENTIONS_PAGE_SIZE}&offset=0`, {
          cache: "no-store",
        }),
        fetch(`/api/mentions?scope=social&sourceType=official&limit=${MENTIONS_PAGE_SIZE}&offset=0`, {
          cache: "no-store",
        }),
      ]);
      if (pubRes.status === 401 || archRes.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
        return;
      }
      const [pubData, archData] = (await Promise.all([
        pubRes.json().catch(() => ({})),
        archRes.json().catch(() => ({})),
      ])) as Array<{
        success?: boolean;
        hasMore?: boolean;
        items?: StoredSocialMention[];
        stats?: SocialMentionsStats;
        error?: string;
      }>;
      const pubOk = pubRes.ok && Boolean(pubData.success);
      const archOk = archRes.ok && Boolean(archData.success);
      if (!pubOk && !archOk) {
        setMentionsError(
          pubData.error || archData.error || "Gagal memuat arsip mention media sosial."
        );
      } else {
        if (pubOk) {
          setPublicMentions(Array.isArray(pubData.items) ? pubData.items : []);
          setPublicHasMoreFlag(Boolean(pubData.hasMore));
        }
        if (archOk) {
          setOfficialArchiveMentions(Array.isArray(archData.items) ? archData.items : []);
          setOfficialHasMoreFlag(Boolean(archData.hasMore));
        }
        if (pubOk && pubData.stats) setMentionStats(pubData.stats);
        else if (archOk && archData.stats) setMentionStats(archData.stats);
        if (!pubOk) setMentionsError(pubData.error || "Gagal memuat mention publik.");
        else if (!archOk) setMentionsError(archData.error || "Gagal memuat arsip lama.");
      }
    } catch {
      setMentionsError("Koneksi ke endpoint /api/mentions gagal.");
    } finally {
      setMentionsLoading(false);
    }
  }, []);

  const loadMoreMentions = useCallback(
    async (target: "public" | "official" | "all") => {
      if (loadingMoreMentions) return;
      const wantPublic = (target === "public" || target === "all") && publicHasMoreFlag;
      const wantOfficial = (target === "official" || target === "all") && officialHasMoreFlag;
      if (!wantPublic && !wantOfficial) return;

      setLoadingMoreMentions(true);
      setMentionsError("");
      try {
        const jobs: Array<Promise<{ kind: "public" | "official"; ok: boolean; items: StoredSocialMention[]; hasMore: boolean; stats?: SocialMentionsStats; error?: string }>> = [];
        if (wantPublic) {
          jobs.push(
            fetch(
              `/api/mentions?scope=social&sourceType=public,manual&limit=${MENTIONS_PAGE_SIZE}&offset=${publicMentions.length}`,
              { cache: "no-store" }
            ).then(async (res) => {
              if (res.status === 401) {
                window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
                return { kind: "public" as const, ok: false, items: [], hasMore: false };
              }
              const data = (await res.json().catch(() => ({}))) as {
                success?: boolean;
                hasMore?: boolean;
                items?: StoredSocialMention[];
                stats?: SocialMentionsStats;
                error?: string;
              };
              return {
                kind: "public" as const,
                ok: res.ok && Boolean(data.success),
                items: Array.isArray(data.items) ? data.items : [],
                hasMore: Boolean(data.hasMore),
                stats: data.stats,
                error: data.error,
              };
            })
          );
        }
        if (wantOfficial) {
          jobs.push(
            fetch(
              `/api/mentions?scope=social&sourceType=official&limit=${MENTIONS_PAGE_SIZE}&offset=${officialArchiveMentions.length}`,
              { cache: "no-store" }
            ).then(async (res) => {
              if (res.status === 401) {
                window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
                return { kind: "official" as const, ok: false, items: [], hasMore: false };
              }
              const data = (await res.json().catch(() => ({}))) as {
                success?: boolean;
                hasMore?: boolean;
                items?: StoredSocialMention[];
                stats?: SocialMentionsStats;
                error?: string;
              };
              return {
                kind: "official" as const,
                ok: res.ok && Boolean(data.success),
                items: Array.isArray(data.items) ? data.items : [],
                hasMore: Boolean(data.hasMore),
                stats: data.stats,
                error: data.error,
              };
            })
          );
        }
        const results = await Promise.all(jobs);
        for (const r of results) {
          if (!r.ok) {
            setMentionsError(r.error || "Gagal memuat halaman mention berikutnya.");
            continue;
          }
          if (r.stats) setMentionStats(r.stats);
          if (r.kind === "public") {
            setPublicMentions((prev) => mergeMentionsById(prev, r.items));
            setPublicHasMoreFlag(r.hasMore && r.items.length > 0);
          } else {
            setOfficialArchiveMentions((prev) => mergeMentionsById(prev, r.items));
            setOfficialHasMoreFlag(r.hasMore && r.items.length > 0);
          }
        }
      } catch {
        setMentionsError("Koneksi ke endpoint /api/mentions gagal saat memuat halaman berikutnya.");
      } finally {
        setLoadingMoreMentions(false);
      }
    },
    [
      loadingMoreMentions,
      publicHasMoreFlag,
      officialHasMoreFlag,
      publicMentions.length,
      officialArchiveMentions.length,
    ]
  );

  const fetchTrackedPosts = useCallback(async () => {
    setTrackedLoading(true);
    setTrackedError("");
    try {
      const res = await fetch("/api/social-other?trackedOnly=1", { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent("/socmed")}`);
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        trackedPosts?: TrackedSocialPost[];
        error?: string;
      };
      if (!res.ok || !data.success) {
        setTrackedError(data.error || "Gagal memuat daftar link pantauan manual.");
      } else {
        setTrackedPosts(Array.isArray(data.trackedPosts) ? data.trackedPosts : []);
      }
    } catch {
      setTrackedError("Koneksi ke endpoint /api/social-other gagal.");
    } finally {
      setTrackedLoading(false);
    }
  }, []);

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
        allReviews?: GoogleReviewItem[];
        starBreakdown?: GoogleReviewStarBreakdown | null;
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
      if (Array.isArray(data.allReviews)) setGrAllReviews(data.allReviews);
      setGrMode(data.mode === "live" ? "live" : "fallback");
      setGrLastSyncedWib(data.lastSyncedAtWib ?? null);
      setGrPlaceRating(typeof data.place?.rating === "number" ? data.place.rating : null);
      setGrPlaceRatingCount(
        typeof data.place?.ratingCount === "number" ? data.place.ratingCount : null
      );
      setGrStarBreakdown(data.starBreakdown ?? null);
      if (data.place?.mapsUrl) setGrMapsUrl(data.place.mapsUrl);
      if (data.error) setGrError(data.error);
    } catch {
      setGrError("Koneksi ke endpoint /api/google-reviews gagal.");
    } finally {
      setGrLoading(false);
    }
  }, []);

  const refreshAll = useCallback(
    (forceReviews = false) => {
      void fetchMentions();
      void fetchTrackedPosts();
      void fetchGoogleReviews(forceReviews);
    },
    [fetchMentions, fetchTrackedPosts, fetchGoogleReviews]
  );

  useEffect(() => {
    let active = true;
    const init = async () => {
      await Promise.resolve();
      if (!active) return;
      void fetchMentions();
      void fetchTrackedPosts();
      void fetchGoogleReviews(false);
    };
    void init();
    return () => {
      active = false;
    };
  }, [fetchMentions, fetchTrackedPosts, fetchGoogleReviews]);

  const handleRunSerperScan = async () => {
    if (!isAdmin || scanningSerper) return;
    setScanningSerper(true);
    setStatusNotice(null);
    try {
      const res = await fetch("/api/social-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "run_now" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        error?: string;
      };
      setStatusNotice({
        ok: Boolean(res.ok && data.success),
        text: data.message || data.error || "Pindai Serper selesai.",
      });
      await fetchMentions();
    } catch {
      setStatusNotice({ ok: false, text: "Gagal memindai mention publik lewat Serper." });
    } finally {
      setScanningSerper(false);
    }
  };

  const handleSelectChannelCard = (target: SocialMentionPlatform) => {
    const wasOtherTab = activeTab !== "mentions";
    setActiveTab("mentions");
    setPlatformFilter((prev) => (!wasOtherTab && prev === target ? "all" : target));
  };

  const mentions = useMemo(
    () => mergeMentionsById(publicMentions, officialArchiveMentions),
    [publicMentions, officialArchiveMentions]
  );
  const alertMentions = useMemo(
    () => publicMentions.filter((m) => m.isAlert),
    [publicMentions]
  );

  const trackedCounts = useMemo<Record<"all" | OtherSocialPlatform, number>>(
    () => ({
      all: trackedPosts.length,
      facebook: trackedPosts.filter((p) => p.platform === "facebook").length,
      threads: trackedPosts.filter((p) => p.platform === "threads").length,
      tiktok: trackedPosts.filter((p) => p.platform === "tiktok").length,
      twitter: trackedPosts.filter((p) => p.platform === "twitter").length,
    }),
    [trackedPosts]
  );

  // Use exact SQL aggregates from /api/mentions stats so platform cards stay accurate past 200 rows.
  const platformStats = useMemo(() => {
    const stats = {} as Record<
      SocialMentionPlatform,
      { publicCount: number; archiveCount: number; trackedCount: number; alertCount: number }
    >;
    for (const p of PLATFORM_ORDER) {
      const sqlEntry = mentionStats?.byPlatformSource?.[p];
      const pubLoaded = publicMentions.filter((m) => m.platform === p);
      const archLoaded = officialArchiveMentions.filter((m) => m.platform === p);
      const trk = trackedPosts.filter((t) => t.platform === p);
      stats[p] = {
        publicCount: sqlEntry ? sqlEntry.publicCount : pubLoaded.length,
        archiveCount: sqlEntry ? sqlEntry.officialCount : archLoaded.length,
        trackedCount: trk.length,
        alertCount:
          (sqlEntry ? sqlEntry.alertPublicCount : pubLoaded.filter((m) => m.isAlert).length) +
          trk.filter((t) => t.isAlert).length,
      };
    }
    return stats;
  }, [mentionStats, publicMentions, officialArchiveMentions, trackedPosts]);

  const totalPublicCount = mentionStats
    ? (mentionStats.bySourceType.public || 0) + (mentionStats.bySourceType.manual || 0)
    : publicMentions.length;
  const totalOfficialCount = mentionStats
    ? mentionStats.bySourceType.official || 0
    : officialArchiveMentions.length;
  const totalPublicAlertCount = mentionStats
    ? PLATFORM_ORDER.reduce(
        (sum, p) => sum + (mentionStats.byPlatformSource?.[p]?.alertPublicCount || 0),
        0
      )
    : alertMentions.length;
  const totalAllCount = mentionStats ? mentionStats.total : mentions.length;

  const hasMorePublic = publicHasMoreFlag && publicMentions.length < totalPublicCount;
  const hasMoreOfficial = officialHasMoreFlag && officialArchiveMentions.length < totalOfficialCount;
  const activeScopeHasMore =
    sourceScope === "public" || sourceScope === "alert"
      ? hasMorePublic
      : sourceScope === "official"
      ? hasMoreOfficial
      : hasMorePublic || hasMoreOfficial;

  const filteredMentions = useMemo(() => {
    const base =
      sourceScope === "public"
        ? publicMentions
        : sourceScope === "alert"
        ? alertMentions
        : sourceScope === "official"
        ? officialArchiveMentions
        : mentions;
    const q = searchQuery.trim().toLowerCase();
    return base.filter((m) => {
      if (platformFilter !== "all" && m.platform !== platformFilter) return false;
      if (!q) return true;
      return (
        m.text.toLowerCase().includes(q) ||
        m.authorHandle.toLowerCase().includes(q) ||
        m.authorName.toLowerCase().includes(q) ||
        m.url.toLowerCase().includes(q)
      );
    });
  }, [
    sourceScope,
    publicMentions,
    alertMentions,
    officialArchiveMentions,
    mentions,
    platformFilter,
    searchQuery,
  ]);

  const googleReviews2026 = useMemo(
    () => googleReviews.filter((r) => String(r.year) === "2026").length,
    [googleReviews]
  );
  const googleReviewsFollowUp = useMemo(
    () => googleReviews.filter((r) => r.status === "perlu_tindak_lanjut"),
    [googleReviews]
  );

  const isRefreshing = mentionsLoading || trackedLoading || grLoading || scanningSerper;

  const socmedWaBriefText = useMemo(() => {
    const today = todayString || "Hari Ini";
    const totalAlerts =
      alertMentions.length + trackedPosts.filter((t) => t.isAlert).length;

    let text = `*LAPORAN MONITORING MEDIA SOSIAL & ULASAN PUBLIK*\n`;
    text += `*Kantor Pertanahan Kota Tangerang Selatan*\n`;
    text += `Tanggal: ${today}\n\n`;
    text += `*RINGKASAN EKSEKUTIF:*\n`;
    text += `• Mention Publik Terpantau (Serper): ${totalPublicCount} (Perlu Perhatian: ${totalPublicAlertCount})\n`;
    for (const p of PLATFORM_ORDER) {
      const s = platformStats[p];
      text += `• ${PLATFORM_META[p].label}: ${s.publicCount} mention publik | ${s.trackedCount} pantauan manual | ${s.alertCount} alert\n`;
    }
    text += `• Google Review ★1: ${googleReviews.length} ulasan (2026: ${googleReviews2026} | Belum Dibalas: ${googleReviewsFollowUp.length})\n\n`;

    const alertLines: string[] = [];
    for (const m of alertMentions.slice(0, 6)) {
      alertLines.push(
        `- [${PLATFORM_META[m.platform].label}] ${m.authorHandle || m.authorName || "Warganet"}: "${m.text.slice(0, 120)}" (${m.url})`
      );
    }
    for (const t of trackedPosts.filter((x) => x.isAlert).slice(0, 3)) {
      alertLines.push(
        `- [Manual ${t.platform.toUpperCase()}] ${t.authorHandle || t.authorName}: "${(t.title || t.caption).slice(0, 120)}" (${t.url})`
      );
    }
    for (const r of googleReviewsFollowUp.slice(0, 3)) {
      alertLines.push(
        `- [Google Review ★1 ${r.year}] ${r.author} (${r.category}): "${r.reviewText.slice(0, 100)}" (${r.reviewUrl})`
      );
    }

    if (totalAlerts > 0 || googleReviewsFollowUp.length > 0) {
      text += `🚨 *ATENSI KHUSUS / PERLU PERHATIAN (${alertLines.length}):*\n`;
      text += alertLines.join("\n") + "\n\n";
    } else {
      text += `✅ Tidak ada mention atau ulasan berkategori peringatan pada pantauan terbaru (${totalPublicCount} mention publik terpantau).\n\n`;
    }
    text += `_Disusun otomatis melalui Command Center Humas Kantah Tangsel_`;
    return text;
  }, [
    todayString,
    totalPublicCount,
    totalPublicAlertCount,
    alertMentions,
    trackedPosts,
    platformStats,
    googleReviews.length,
    googleReviews2026,
    googleReviewsFollowUp,
  ]);

  const socmedReportInput = useMemo<SocmedReportInput>(() => {
    const channelRows: SocmedChannelSummaryRow[] = [
      ...PLATFORM_ORDER.map((p) => {
        const s = platformStats[p];
        return {
          channel: PLATFORM_META[p].label,
          account: PLATFORM_META[p].handle,
          status: s.publicCount > 0 || s.trackedCount > 0 ? "SERPER / MANUAL" : "SIAP PANTAU",
          audienceOrTotal: s.publicCount,
          commentOrTrackedCount: s.trackedCount,
          alertCount: s.alertCount,
          note: `Kolom Angka: Mention publik | Manual | Arsip lama: ${s.archiveCount}`,
        };
      }),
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

    const mentionRows: SocmedFeedExportRow[] = (
      activeTab === "mentions" ? filteredMentions : publicMentions
    ).map((m) => ({
      timestamp: formatDmyDateTime(m.publishedAt),
      platform: PLATFORM_META[m.platform].label,
      kind:
        m.sourceType === "official"
          ? "Arsip Resmi"
          : m.sourceType === "manual"
          ? "Manual"
          : "Mention Publik",
      actor: m.authorHandle || m.authorName || "Warganet",
      isAlert: m.isAlert,
      text: m.text,
      context: m.aiReason || `Sentimen: ${m.sentiment}`,
      url: m.url,
    }));

    const manualRows: SocmedFeedExportRow[] = trackedPosts
      .filter((t) => platformFilter === "all" || activeTab !== "mentions" || t.platform === platformFilter)
      .map((p) => ({
        timestamp: formatDmyDateTime(p.publishedAt),
        platform:
          p.platform === "tiktok"
            ? "TikTok"
            : p.platform === "twitter"
            ? "X / Twitter"
            : p.platform === "facebook"
            ? "Facebook"
            : "Threads",
        kind: "Pantauan Manual",
        actor: p.authorHandle || p.authorName,
        isAlert: p.isAlert,
        text: p.caption || p.title,
        context: p.note || p.title || "-",
        url: p.url,
      }));

    const filterLabel =
      activeTab === "mentions" && platformFilter !== "all"
        ? `Filter Kanal: ${PLATFORM_META[platformFilter].label}`
        : activeTab === "tracked"
        ? "Pantauan Manual & Google Review"
        : "Semua Kanal Publik (Serper) & Google Review";

    return {
      generatedAtLabel: todayString || "Hari Ini",
      filterLabel,
      channelRows,
      feedRows: [...mentionRows, ...manualRows],
      googleReviews,
    };
  }, [
    platformStats,
    grMode,
    googleReviews,
    googleReviews2026,
    googleReviewsFollowUp.length,
    grPlaceRating,
    grPlaceRatingCount,
    activeTab,
    filteredMentions,
    publicMentions,
    trackedPosts,
    platformFilter,
    todayString,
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
            activeNavKey="socmed"
            userRole={userRole}
          >
            {/* STICKY MINIMAL DARK HEADER */}
            <header className="border-b border-white/10 bg-[#222124]/80 backdrop-blur-xl sticky top-0 z-40">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <SidebarMobileTrigger />

                  <div className="min-w-0">
                    <span className="text-[10px] font-mono tracking-[0.18em] uppercase text-[#9898a2] block truncate">
                      KANTAH TANGSEL
                    </span>
                    <h1 className="text-sm font-medium tracking-tight text-[#f4f4f6] truncate">
                      {activeTab === "google-review"
                        ? "Socmed & Review: Google Review"
                        : activeTab === "tracked"
                        ? "Socmed & Review: Pantauan Manual"
                        : "Socmed & Review"}
                    </h1>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs shrink-0">
                  <button
                    type="button"
                    onClick={() => refreshAll(canMutate)}
                    disabled={isRefreshing}
                    className="inline-flex items-center gap-1.5 font-medium bg-[#f4f4f6] hover:bg-white text-[#222124] px-3.5 py-1.5 rounded-full transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
                    <span>{isRefreshing ? "Memuat..." : "Muat Ulang"}</span>
                  </button>
                  <SessionControls compact onRoleChange={setUserRole} />
                </div>
              </div>
            </header>

            <div className="relative z-10 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
              {/* Page-level Socmed & Review Actions Toolbar (matching Portal Web) */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#29282c]/70 backdrop-blur-xl px-3.5 py-2.5">
                <div
                  role="tablist"
                  aria-label="Tampilan Socmed dan Review"
                  className="inline-flex flex-wrap items-center gap-1 bg-[#222124] p-0.5 rounded-xl border border-white/10"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "mentions"}
                    onClick={() => setActiveTab("mentions")}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === "mentions"
                        ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                        : "text-[#a6a6b0] hover:text-white"
                    }`}
                  >
                    <Share2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Mention Publik ({totalPublicCount})</span>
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
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "tracked"}
                    onClick={() => {
                      setPlatformFilter("all");
                      setActiveTab("tracked");
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === "tracked"
                        ? "bg-sky-500/20 text-sky-200 border border-sky-400/40 font-medium"
                        : "text-[#a6a6b0] hover:text-white"
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5 shrink-0 text-sky-300" />
                    <span>Pantauan Manual ({trackedPosts.length})</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canMutate && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddTrackedForm(true);
                        setActiveTab("tracked");
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-white/8 hover:bg-white/15 border border-white/12 text-[#f0f2f0] transition-colors cursor-pointer"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-[#f4ce15]" />
                      <span>Tambah Link Manual</span>
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => void handleRunSerperScan()}
                      disabled={scanningSerper}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 transition-colors cursor-pointer disabled:opacity-50"
                      title="Jalankan pencarian mention publik 6 platform via Serper sekarang"
                    >
                      <Search className={`w-3.5 h-3.5 ${scanningSerper ? "animate-spin" : ""}`} />
                      <span>{scanningSerper ? "Memindai..." : "Scan"}</span>
                    </button>
                  )}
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

              {statusNotice && (
                <div
                  role={statusNotice.ok ? "status" : "alert"}
                  className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                    statusNotice.ok
                      ? "bg-emerald-500/12 border-emerald-400/35 text-emerald-200"
                      : "bg-rose-500/12 border-rose-400/35 text-rose-200"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {statusNotice.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    )}
                    {statusNotice.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => setStatusNotice(null)}
                    aria-label="Tutup notifikasi"
                    className="text-current/70 hover:text-current cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* 7 INTERACTIVE CHANNEL CARDS (6 SERPER/MANUAL + GOOGLE REVIEW) */}
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {PLATFORM_ORDER.map((p) => {
                  const meta = PLATFORM_META[p];
                  const stat = platformStats[p];
                  const isActive = activeTab === "mentions" && platformFilter === p;
                  const Icon = meta.Icon;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => handleSelectChannelCard(p)}
                      aria-pressed={isActive}
                      className={`text-left rounded-2xl p-4 sm:p-5 border backdrop-blur-xl transition-all cursor-pointer ${
                        isActive
                          ? meta.cardActive
                          : "border-white/10 bg-[#29282c]/85 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-3.5">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div
                            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${meta.iconBg}`}
                          >
                            <Icon className={`w-4 h-4 ${meta.iconClass}`} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#f4f4f6] truncate">{meta.label}</p>
                            <p className="text-[11px] font-mono text-[#9898a2] truncate">
                              {meta.handle}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-mono tracking-wider px-2.5 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                            stat.publicCount > 0 || stat.trackedCount > 0
                              ? "bg-emerald-500/15 text-emerald-300 border-emerald-400/35"
                              : "bg-white/8 text-[#a6a6b0] border-white/15"
                          }`}
                        >
                          {stat.publicCount > 0 ? "Aktif" : stat.trackedCount > 0 ? "MANUAL" : "SIAP"}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs">
                        <div>
                          <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Publik</p>
                          <p className="text-base font-medium font-mono text-white">
                            {stat.publicCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Manual</p>
                          <p className="text-base font-medium font-mono text-sky-300">
                            {stat.trackedCount}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-[#8f8f99] font-mono uppercase">Alert</p>
                          <p
                            className={`text-base font-medium font-mono ${
                              stat.alertCount > 0 ? "text-rose-400" : "text-emerald-400"
                            }`}
                          >
                            {stat.alertCount}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}

                {/* 7. Google Review Card */}
                <button
                  type="button"
                  onClick={() => {
                    setPlatformFilter("all");
                    setActiveTab(activeTab === "google-review" ? "mentions" : "google-review");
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
                  {(() => {
                    const up = estimateFiveStarReviewsForNextRating(
                      grPlaceRating,
                      grPlaceRatingCount,
                      grStarBreakdown
                    );
                    return up ? (
                      <p className="text-[10px] font-mono text-emerald-300 mb-2.5 leading-snug">
                        {up.label}
                      </p>
                    ) : null;
                  })()}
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

              {(mentionsError || trackedError) && (
                <div className="space-y-2">
                  {mentionsError && (
                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>Mention Publik: {mentionsError}</span>
                    </div>
                  )}
                  {trackedError && (
                    <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                      <span>Pantauan Manual: {trackedError}</span>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 1: MENTION PUBLIK (SERPER + ARSIP) */}
              {activeTab === "mentions" && (
                <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-white/10">
                    <div className="space-y-1">
                      <h2 className="text-sm sm:text-base font-medium tracking-tight text-[#f4f4f6]">
                        Radar Mention Publik Lintas Medsos ({filteredMentions.length})
                      </h2>
                      <p className="text-xs text-[#9898a2]">
                        Dihimpun otomatis 2× sehari via Serper.dev (1 API key untuk IG, Threads, TikTok, X, FB &amp; YouTube).
                      </p>
                    </div>

                    <div className="relative w-full lg:w-64 shrink-0">
                      <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9898a2]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari akun, isi, atau link..."
                        className="w-full bg-[#222124] border border-white/12 focus:border-white/35 rounded-xl pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-[#9898a2] outline-none"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label="Hapus pencarian"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9898a2] hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Scope & Platform Filter Row */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="inline-flex flex-wrap items-center gap-1 bg-[#222124] p-1 rounded-xl border border-white/10 text-[11px] font-mono">
                      {(
                        [
                          { id: "public", label: `Publik (${totalPublicCount})` },
                          { id: "alert", label: `Alert (${totalPublicAlertCount})` },
                          { id: "official", label: `Arsip Lama (${totalOfficialCount})` },
                          { id: "all", label: `Semua (${totalAllCount})` },
                        ] as const
                      ).map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setSourceScope(chip.id)}
                          className={`px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                            sourceScope === chip.id
                              ? "bg-[#f4f4f6] text-[#222124] font-semibold"
                              : "text-[#a6a6b0] hover:text-white"
                          }`}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>

                    {platformFilter !== "all" && (
                      <button
                        type="button"
                        onClick={() => setPlatformFilter("all")}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer"
                      >
                        <span>Kanal: {PLATFORM_META[platformFilter].label}</span>
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  {mentionsLoading && mentions.length === 0 ? (
                    <div className="py-12 text-center text-xs font-mono text-[#8f8f99] border border-dashed border-white/10 rounded-xl bg-[#222124]/50">
                      Memuat mention media sosial dari PostgreSQL...
                    </div>
                  ) : filteredMentions.length === 0 ? (
                    <div className="py-12 px-4 text-center space-y-2 border border-dashed border-white/12 rounded-xl bg-[#222124]/50">
                      <p className="text-sm text-[#e4e4ec]">
                        Belum ada mention yang cocok dengan filter aktif.
                      </p>
                      {(platformFilter !== "all" || searchQuery || sourceScope !== "public") && (
                        <button
                          type="button"
                          onClick={() => {
                            setPlatformFilter("all");
                            setSearchQuery("");
                            setSourceScope("public");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        >
                          Reset Filter
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredMentions.map((m) => {
                        const meta = PLATFORM_META[m.platform];
                        const safeUrl = sanitizeExternalHttpUrl(m.url);
                        const kw = classifyNewsKaswil({
                          title: "",
                          summary: m.text,
                          kaswilOverride: normalizeKaswilOverride(m.kaswilOverride) ?? undefined,
                          aiKaswil: normalizeKaswilOverride(m.aiKaswil) ?? undefined,
                        });
                        return (
                          <article
                            key={m.id}
                            className={`rounded-xl border p-4 bg-[#222124]/80 space-y-2.5 transition-colors hover:border-white/25 ${
                              m.isAlert ? "border-rose-400/35" : "border-white/10"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                                <span className={`px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
                                  {meta.label}
                                </span>
                                <span className={`px-2 py-0.5 rounded-full border uppercase ${sentimentBadgeClass(m.sentiment)}`}>
                                  {m.sentiment}
                                </span>
                                {m.isAlert && (
                                  <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white font-semibold">
                                    ATENSI
                                  </span>
                                )}
                                {!kw.isGeneralCity && (
                                  <span className="px-2 py-0.5 rounded-full border border-sky-400/30 bg-sky-500/12 text-sky-200">
                                    {kw.badgeLabel}
                                  </span>
                                )}
                                {m.sourceType === "official" && (
                                  <span className="px-2 py-0.5 rounded-full border border-white/15 bg-white/5 text-[#a6a6b0]">
                                    Arsip Lama
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] font-mono text-[#8f8f99]">
                                {formatDmyDateTime(m.publishedAt)}
                              </span>
                            </div>

                            <p className="text-xs text-[#e4e4ec] leading-relaxed whitespace-pre-line break-words">
                              {m.text}
                            </p>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/8 text-[11px] font-mono text-[#a6a6b0]">
                              <div className="flex flex-wrap items-center gap-3 min-w-0">
                                <span className="text-white truncate max-w-[220px]">
                                  {m.authorHandle || m.authorName || "Warganet"}
                                </span>
                                {m.likes > 0 && (
                                  <span className="inline-flex items-center gap-1">
                                    <ThumbsUp className="w-3 h-3" /> {m.likes.toLocaleString("id-ID")}
                                  </span>
                                )}
                                {m.comments > 0 && (
                                  <span className="inline-flex items-center gap-1">
                                    <MessageSquare className="w-3 h-3" /> {m.comments.toLocaleString("id-ID")}
                                  </span>
                                )}
                              </div>
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 shrink-0"
                                >
                                  <span>Buka Postingan</span>
                                  <ArrowUpRight className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </article>
                        );
                      })}
                      {(activeScopeHasMore ||
                        (sourceScope === "public" && totalPublicCount > 0) ||
                        (sourceScope === "official" && totalOfficialCount > 0) ||
                        (sourceScope === "all" && totalAllCount > 0)) && (
                        <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8f8f99]">
                          <span>
                            {sourceScope === "official"
                              ? `Menampilkan ${officialArchiveMentions.length} dari ${totalOfficialCount} arsip lama`
                              : sourceScope === "all"
                              ? `Menampilkan ${mentions.length} dari ${totalAllCount} total mention`
                              : `Menampilkan ${publicMentions.length} dari ${totalPublicCount} mention publik`}
                          </span>
                          {activeScopeHasMore && (
                            <button
                              type="button"
                              disabled={loadingMoreMentions}
                              onClick={() =>
                                void loadMoreMentions(
                                  sourceScope === "official"
                                    ? "official"
                                    : sourceScope === "all"
                                    ? "all"
                                    : "public"
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${loadingMoreMentions ? "animate-spin" : ""}`}
                              />
                              <span>
                                {loadingMoreMentions ? "Memuat..." : "Muat Lebih Banyak"}
                              </span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* TAB 2: GOOGLE REVIEW ★1 (LIVE SERPER) */}
              {activeTab === "google-review" && (
                <GoogleReviewAuditPanel
                  variant="inline"
                  reviews={googleReviews}
                  allReviews={grAllReviews}
                  loading={grLoading}
                  error={grError}
                  mode={grMode}
                  lastSyncedAtWib={grLastSyncedWib}
                  placeRating={grPlaceRating}
                  placeRatingCount={grPlaceRatingCount}
                  starBreakdown={grStarBreakdown}
                  mapsUrl={grMapsUrl}
                  canRefresh={canMutate}
                  onRefresh={() => void fetchGoogleReviews(true)}
                />
              )}

              {/* TAB 3: PANTAUAN MANUAL (REUSE TrackedPostsSection) */}
              {activeTab === "tracked" && (
                <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                    <div>
                      <h2 className="text-sm sm:text-base font-medium tracking-tight text-[#f4f4f6]">
                        Link Pantauan Manual ({trackedPosts.length})
                      </h2>
                      <p className="text-xs text-[#9898a2] mt-0.5">
                        Tempel tautan postingan TikTok, X, Facebook, atau Threads yang perlu dipantau khusus tanpa memerlukan token Meta.
                      </p>
                    </div>
                    {canMutate && !showAddTrackedForm && (
                      <button
                        type="button"
                        onClick={() => setShowAddTrackedForm(true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium bg-[#f4f4f6] hover:bg-white text-[#222124] cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5" />
                        <span>Tambah Link</span>
                      </button>
                    )}
                  </div>

                  <TrackedPostsSection
                    trackedPosts={trackedPosts}
                    trackedCounts={trackedCounts}
                    canMutate={canMutate}
                    showAddForm={showAddTrackedForm}
                    onCloseAddForm={() => setShowAddTrackedForm(false)}
                    onTrackedPostsChange={setTrackedPosts}
                  />
                </section>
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
