"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import CommandCenterTabSwitch from "@/components/CommandCenterTabSwitch";
import StardustCursor from "@/components/StardustCursor";
import SessionControls, { ClientRole } from "@/components/SessionControls";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import {
  DEFAULT_LOCAL_DOMAINS as DEFAULT_LOCAL_PORTALS,
  sanitizeNewsFeedItem,
} from "@/lib/news-classification";
import {
  KASWIL_DEFINITIONS,
  type KaswilFilterValue,
  classifyNewsKaswil,
  matchesKaswilFilter,
} from "@/lib/kaswil-classification";
import {
  generatePortalExcelBytes,
  type PortalReportMeta,
} from "@/lib/portal-report-export";
import PortalPrintReport from "@/components/portal/PortalPrintReport";
import {
  formatWibClockLabel,
  formatWibDateKey,
  formatWibLongDate,
  formatWibMonthKey,
  parseWibTimestampMs,
} from "@/lib/wib-time";
import GoogleReviewAuditPanel from "@/components/GoogleReviewAuditPanel";
import NewsFeedCard from "@/components/portal/NewsFeedCard";
import {
  ManageSourcesModal,
  ManualNewsModal,
  PortalManualFormState,
  WhatsAppBriefModal,
} from "@/components/portal/PortalModals";
import {
  AlertTriangle,
  Archive,
  Flame,
  TrendingUp,
  MinusCircle,
  PlusCircle,
  CheckCircle2,
  Share2,
  FileSpreadsheet,
  Search,
  Filter,
  ShieldAlert,
  Radio,
  Clock,
  Building2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ArrowUpRight,
  ChevronRight,
  SlidersHorizontal,
  Star,
  MapPin,
  Printer
} from "lucide-react";
import {
  NewsItem,
  KaswilOverrideValue,
  PlatformType,
  GOOGLE_REVIEWS_BINTANG_SATU,
  GOOGLE_MAPS_DIRECT_PLACE_URL
} from "@/types/news";

const AmbientParticleBackdrop = dynamic(
  () => import("@/components/AmbientParticleBackdrop"),
  { ssr: false }
);

function WibLiveClock() {
  const [timeLabel, setTimeLabel] = useState("");

  useEffect(() => {
    const tick = () => setTimeLabel(formatWibClockLabel());
    const initId = window.setTimeout(tick, 0);
    const intervalId = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(intervalId);
    };
  }, []);

  return (
    <div className="hidden xl:flex items-center gap-1.5 text-[#a6a6b0] px-2.5 py-1 rounded-full font-mono text-[11px] bg-white/5 border border-white/10">
      <Clock className="w-3.5 h-3.5 text-[#8b8f8c]" />
      <span>{timeLabel || "Sinkronisasi..."}</span>
    </div>
  );
}

function formatMonthLabel(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [yearStr, monthStr] = ym.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) return ym;
  return new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric"
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

export default function PortalWebPage() {
  // Data & Operational Workspace State
  const [newsList, setNewsList] = useState<NewsItem[]>([]);
  const [statusView, setStatusView] = useState<"active" | "resolved">("active");
  const [searchTerm, setSearchTerm] = useState("");
  const [sentimentFilter, setSentimentFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [scopeFilter, setScopeFilter] = useState<string>("all");
  const [kaswilFilter, setKaswilFilter] = useState<KaswilFilterValue>("all");
  const [monthFilter, setMonthFilter] = useState<string>("current");
  const [currentMonthKey, setCurrentMonthKey] = useState<string>("");
  const [sortMode, setSortMode] = useState<"priority" | "latest">("priority");
  const [selectedBentoCategory, setSelectedBentoCategory] = useState<string | null>("all");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isManageSourcesOpen, setIsManageSourcesOpen] = useState(false);
  const [customLocalDomains, setCustomLocalDomains] = useState<string[]>(DEFAULT_LOCAL_PORTALS);
  const [newDomainInput, setNewDomainInput] = useState("");
  const [copiedWA, setCopiedWA] = useState(false);
  const [todayString, setTodayString] = useState("");
  const [isCrawling, setIsCrawling] = useState(false);
  const [isLoadingNews, setIsLoadingNews] = useState(true);
  const [crawlMessage, setCrawlMessage] = useState("");
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [userRole, setUserRole] = useState<ClientRole>(null);
  const didAutoMonthFallbackRef = React.useRef(false);
  const canMutate = userRole === "admin" || userRole === "operator";

  // Form State for Manual Entry
  const [formData, setFormData] = useState<PortalManualFormState>({
    title: "",
    summary: "",
    sourceName: "",
    sourceUrl: "",
    platform: "Portal Berita" as PlatformType,
    mediaScope: "lokal" as "lokal" | "nasional" | "sosmed",
    sentiment: "negatif",
    severity: "tinggi",
    publishedDate: "",
    likes: 0,
    shares: 0,
    comments: 0,
    followUpNote: "",
    kaswilOverride: "auto"
  });

  // Clear any transient login handoff marker on mount
  useEffect(() => {
    sessionStorage.removeItem("kantah_welcome_seamless");
  }, []);

  const loadNewsFromServer = useCallback(async (): Promise<{
    items: NewsItem[];
    domains: string[];
  } | null> => {
    try {
      const res = await fetch("/api/news", { cache: "no-store" });
      if (res.status === 401) {
        window.location.replace(`/login?next=${encodeURIComponent("/portal")}`);
        return null;
      }
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: NewsItem[];
        domains?: string[];
      };
      if (res.ok && json.success && Array.isArray(json.items)) {
        const sanitized = json.items
          .map((item) => sanitizeNewsFeedItem(item))
          .filter((item): item is NewsItem => item !== null);
        const domains =
          Array.isArray(json.domains) && json.domains.length > 0
            ? json.domains
            : DEFAULT_LOCAL_PORTALS;
        setNewsList(sanitized);
        setCustomLocalDomains(domains);
        if (!didAutoMonthFallbackRef.current) {
          const activeItems = sanitized.filter((item) => item.status === "active");
          const curYm = formatWibMonthKey();
          if (activeItems.length > 0) {
            didAutoMonthFallbackRef.current = true;
            const hasCurrentMonth = activeItems.some((item) =>
              item.publishedAt.trim().startsWith(curYm)
            );
            if (!hasCurrentMonth) {
              setMonthFilter("all");
              setCrawlMessage(
                `Belum ada berita bulan ${formatMonthLabel(curYm)} — menampilkan semua bulan agar pantauan langsung terlihat.`
              );
            }
          }
        }
        return { items: sanitized, domains };
      }
    } catch {
      // Fallback safely if server unavailable
    } finally {
      setIsLoadingNews(false);
    }
    return null;
  }, []);

  // Load Initial Data from PostgreSQL via /api/news
  useEffect(() => {
    let active = true;
    const initLoad = async () => {
      await Promise.resolve();
      if (!active) return;
      await loadNewsFromServer();
    };
    void initLoad();
    return () => {
      active = false;
    };
  }, [loadNewsFromServer]);

  // Sync WIB calendar day/month without causing 1-second page re-renders
  useEffect(() => {
    const syncCalendarMeta = () => {
      const ym = formatWibMonthKey();
      const today = formatWibLongDate();
      setCurrentMonthKey((prev) => (prev === ym ? prev : ym));
      setTodayString((prev) => (prev === today ? prev : today));
    };
    const initId = window.setTimeout(syncCalendarMeta, 0);
    const timer = window.setInterval(syncCalendarMeta, 60_000);
    return () => {
      window.clearTimeout(initId);
      window.clearInterval(timer);
    };
  }, []);

  const parseDateToMs = (dateStr: string): number => parseWibTimestampMs(dateStr);

  const extractMonthKey = (dateStr: string): string => {
    if (!dateStr) return "";
    const match = dateStr.trim().match(/^(\d{4}-\d{2})/);
    return match ? match[1] : "";
  };

  const activeNews = useMemo(
    () => newsList.filter((item) => item.status === "active"),
    [newsList]
  );

  const resolvedNews = useMemo(
    () => newsList.filter((item) => item.status === "resolved"),
    [newsList]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    if (currentMonthKey) set.add(currentMonthKey);
    const source = statusView === "resolved" ? resolvedNews : activeNews;
    for (const item of source) {
      const ym = extractMonthKey(item.publishedAt);
      if (ym && ym >= "2026-01") set.add(ym);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activeNews, resolvedNews, statusView, currentMonthKey]);

  const effectiveMonthKey = monthFilter === "current" ? currentMonthKey : monthFilter;

  const activeMonthScopedNews = useMemo(() => {
    if (monthFilter === "all" || !effectiveMonthKey) {
      return activeNews;
    }
    return activeNews.filter((item) => extractMonthKey(item.publishedAt) === effectiveMonthKey);
  }, [activeNews, monthFilter, effectiveMonthKey]);

  const monthScopedNews = useMemo(() => {
    const source = statusView === "resolved" ? resolvedNews : activeNews;
    if (monthFilter === "all" || !effectiveMonthKey) {
      return source;
    }
    return source.filter((item) => extractMonthKey(item.publishedAt) === effectiveMonthKey);
  }, [activeNews, resolvedNews, statusView, monthFilter, effectiveMonthKey]);

  const kaswilCounts = useMemo(() => {
    const counts: Record<KaswilFilterValue, number> = {
      all: monthScopedNews.length,
      "1": 0,
      "2": 0,
      "3": 0,
      "4": 0,
      "5": 0,
      "6": 0,
      umum: 0,
    };
    for (const item of monthScopedNews) {
      const c = classifyNewsKaswil(item);
      if (c.isGeneralCity) {
        counts.umum += 1;
      } else {
        for (const k of c.kaswils) {
          counts[String(k) as "1" | "2" | "3" | "4" | "5" | "6"] += 1;
        }
      }
    }
    return counts;
  }, [monthScopedNews]);

  const sortedAndFilteredNews = useMemo(() => {
    return [...monthScopedNews]
      .filter((item) => {
        if (selectedBentoCategory === "neg-high") {
          if (!(item.sentiment === "negatif" && item.severity === "tinggi")) return false;
        } else if (selectedBentoCategory === "neg-med-low") {
          if (!(item.sentiment === "negatif" && (item.severity === "sedang" || item.severity === "rendah"))) return false;
        } else if (selectedBentoCategory === "positif") {
          if (item.sentiment !== "positif") return false;
        } else if (selectedBentoCategory === "netral") {
          if (item.sentiment !== "netral") return false;
        }

        const matchesSearch =
          item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.sourceName.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesSentiment =
          sentimentFilter === "all" || item.sentiment === sentimentFilter;
        const matchesSeverity =
          severityFilter === "all" || item.severity === severityFilter;
        const matchesScope =
          scopeFilter === "all" || (item.mediaScope || (item.platform === "Portal Berita" ? "lokal" : "sosmed")) === scopeFilter;
        const matchesKaswil =
          kaswilFilter === "all" || matchesKaswilFilter(classifyNewsKaswil(item), kaswilFilter);
        return matchesSearch && matchesSentiment && matchesSeverity && matchesScope && matchesKaswil;
      })
      .sort((a, b) => {
        if (sortMode === "priority") {
          const getPriorityWeight = (item: NewsItem): number => {
            if (item.sentiment === "negatif") {
              if (item.severity === "tinggi") return 4;
              if (item.severity === "sedang") return 3;
              if (item.severity === "rendah") return 2;
            }
            return 1;
          };
          const weightDiff = getPriorityWeight(b) - getPriorityWeight(a);
          if (weightDiff !== 0) {
            return weightDiff;
          }
        }
        const timeA = parseDateToMs(a.publishedAt);
        const timeB = parseDateToMs(b.publishedAt);
        if (timeB !== timeA) {
          return timeB - timeA;
        }
        return (
          b.metrics.comments + b.metrics.shares + b.metrics.likes -
          (a.metrics.comments + a.metrics.shares + a.metrics.likes)
        );
      });
  }, [monthScopedNews, searchTerm, sentimentFilter, severityFilter, scopeFilter, kaswilFilter, sortMode, selectedBentoCategory]);

  const highPriorityItems = useMemo(() => {
    return activeMonthScopedNews.filter(
      (item) =>
        item.sentiment === "negatif" &&
        item.severity === "tinggi"
    );
  }, [activeMonthScopedNews]);

  const stats = useMemo(() => {
    const active = activeMonthScopedNews;
    const negHigh = active.filter((n) => n.sentiment === "negatif" && n.severity === "tinggi").length;
    const negMed = active.filter((n) => n.sentiment === "negatif" && n.severity === "sedang").length;
    const negLow = active.filter((n) => n.sentiment === "negatif" && n.severity === "rendah").length;
    const totalNegatif = negHigh + negMed + negLow;
    const totalPositif = active.filter((n) => n.sentiment === "positif").length;
    const totalNetral = active.filter((n) => n.sentiment === "netral").length;
    const totalEngagement = active.reduce(
      (acc, curr) => acc + curr.metrics.likes + curr.metrics.shares + curr.metrics.comments,
      0
    );
    const countLokal = active.filter((n) => n.mediaScope === "lokal" || (!n.mediaScope && n.platform === "Portal Berita" && n.sourceName.toLowerCase().includes("tangsel"))).length;
    const countNasional = active.filter((n) => n.mediaScope === "nasional").length;
    const countSosmed = active.filter((n) => (n.mediaScope || (n.platform === "Portal Berita" ? "lokal" : "sosmed")) === "sosmed").length;
    return { activeCount: active.length, negHigh, negMed, negLow, totalNegatif, totalPositif, totalNetral, totalEngagement, countLokal, countNasional, countSosmed };
  }, [activeMonthScopedNews]);

  const handleSetItemStatus = async (id: string, status: "active" | "resolved") => {
    if (!canMutate) return;
    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_status", id, status })
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: NewsItem[];
      };
      if (res.ok && json.success && Array.isArray(json.items)) {
        setNewsList(
          json.items
            .map((item) => sanitizeNewsFeedItem(item))
            .filter((item): item is NewsItem => item !== null)
        );
        setCrawlMessage(
          status === "resolved"
            ? "Isu ditandai selesai dan dipindahkan ke Arsip Selesai."
            : "Isu dibuka kembali ke daftar Pantauan Aktif."
        );
        setTimeout(() => setCrawlMessage(""), 4000);
      }
    } catch {
      setCrawlMessage("Gagal memperbarui status isu di server.");
    }
  };

  const handleSetItemKaswil = async (
    id: string,
    kaswilOverride: KaswilOverrideValue | "auto"
  ) => {
    if (!canMutate) return;
    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_kaswil", id, kaswilOverride })
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: NewsItem[];
      };
      if (res.ok && json.success && Array.isArray(json.items)) {
        setNewsList(
          json.items
            .map((item) => sanitizeNewsFeedItem(item))
            .filter((item): item is NewsItem => item !== null)
        );
        setCrawlMessage(
          kaswilOverride === "auto"
            ? "Wilayah Kaswil dikembalikan ke deteksi otomatis."
            : kaswilOverride === "umum"
            ? "Berita dipindahkan ke Umum / Kota Tangsel."
            : `Berita dipindahkan ke Kaswil ${kaswilOverride}.`
        );
        setTimeout(() => setCrawlMessage(""), 3500);
      }
    } catch {
      setCrawlMessage("Gagal memperbarui wilayah Kaswil di server.");
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!canMutate) return;
    if (!confirm("Hapus isu ini dari monitoring?")) return;
    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_item", id })
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: NewsItem[];
      };
      if (res.ok && json.success && Array.isArray(json.items)) {
        setNewsList(
          json.items
            .map((item) => sanitizeNewsFeedItem(item))
            .filter((item): item is NewsItem => item !== null)
        );
      }
    } catch {
      setCrawlMessage("Gagal menghapus item dari database.");
    }
  };

  const handleResetData = async () => {
    if (!canMutate || resetBusy) return;
    setResetBusy(true);
    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_seed" })
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        items?: NewsItem[];
      };
      if (res.ok && json.success && Array.isArray(json.items)) {
        setNewsList(
          json.items
            .map((item) => sanitizeNewsFeedItem(item))
            .filter((item): item is NewsItem => item !== null)
        );
        setConfirmResetOpen(false);
        setCrawlMessage("Data pantauan berhasil direset ke standar awal.");
        setTimeout(() => setCrawlMessage(""), 3500);
      }
    } catch {
      setCrawlMessage("Gagal mereset data pantauan.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleFetchLiveNews = async (domainsOverride?: string[], forceRefresh = true) => {
    const activeDomains = Array.isArray(domainsOverride) ? domainsOverride : customLocalDomains;
    try {
      setIsCrawling(true);
      setCrawlMessage("Menyaring berita radar nasional & portal lokal terdaftar...");
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customLocalDomains: activeDomains, forceRefresh })
      });
      if (res.status === 401) {
        window.location.replace("/login");
        return;
      }
      const json = await res.json();
      const isDomainAddSync = Array.isArray(domainsOverride);
      const addedDomainHosts = activeDomains.filter((d) => !DEFAULT_LOCAL_PORTALS.includes(d));

      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        const freshItems = (json.data as NewsItem[])
          .map((item) => sanitizeNewsFeedItem(item))
          .filter((item): item is NewsItem => item !== null);

        const currentUrls = new Set(newsList.map((n) => n.sourceUrl.trim().toLowerCase()));
        const currentIds = new Set(newsList.map((n) => n.id));
        const currentTitles = new Set(newsList.map((n) => n.title.trim().toLowerCase()));

        const estimatedNewUnique = freshItems.filter((item) => {
          const normalizedUrl = item.sourceUrl.trim().toLowerCase();
          const normalizedTitle = item.title.trim().toLowerCase();
          return (
            !currentUrls.has(normalizedUrl) &&
            !currentIds.has(item.id) &&
            !currentTitles.has(normalizedTitle)
          );
        });
        const addedCount = estimatedNewUnique.length;

        // Sinkronkan ulang state kanonik dari PostgreSQL (/api/crawl sudah upsert ke DB)
        await loadNewsFromServer();

        const matchedFromManualDomains = freshItems.filter((item) =>
          addedDomainHosts.some((d) => {
            const bare = d.toLowerCase().replace(/^www\./, "");
            return (
              item.sourceUrl.toLowerCase().includes(bare) ||
              item.sourceName.toLowerCase().includes(bare)
            );
          })
        );

        let switchedToAllMonths = false;
        if (monthFilter === "current") {
          const onlyOtherMonthNew =
            estimatedNewUnique.length > 0 &&
            estimatedNewUnique.every((item) => extractMonthKey(item.publishedAt) !== currentMonthKey);
          const manualHasOtherMonth =
            matchedFromManualDomains.length > 0 &&
            matchedFromManualDomains.some((item) => extractMonthKey(item.publishedAt) !== currentMonthKey);

          if (onlyOtherMonthNew || (isDomainAddSync && manualHasOtherMonth)) {
            setMonthFilter("all");
            switchedToAllMonths = true;
          }
        }

        if (isDomainAddSync && addedDomainHosts.length > 0) {
          const targetDomain = addedDomainHosts[addedDomainHosts.length - 1];
          const targetBare = targetDomain.toLowerCase().replace(/^www\./, "");
          const targetMatches = freshItems.filter(
            (item) =>
              item.sourceUrl.toLowerCase().includes(targetBare) ||
              item.sourceName.toLowerCase().includes(targetBare)
          );
          if (targetMatches.length > 0) {
            setCrawlMessage(
              `Sinkronisasi selesai: ${targetMatches.length} berita dari ${targetDomain} ditemukan${switchedToAllMonths ? " (filter bulan dibuka ke Semua Bulan)" : ""}.`
            );
          } else {
            setCrawlMessage(
              `Portal ${targetDomain} terdaftar (${addedCount} berita baru lainnya), namun portal tersebut belum memiliki berita BPN/Kantah Tangsel yang terdeteksi.`
            );
          }
        } else {
          setCrawlMessage(
            addedCount > 0
              ? `Sinkronisasi selesai: ${addedCount} berita baru dipetakan & tersimpan ke database.${switchedToAllMonths ? " Filter bulan otomatis dialihkan ke Semua Bulan." : ""}`
              : "Radar termutakhir: Sentimen & seluruh portal terpantau telah tersinkronisasi."
          );
        }
        setTimeout(() => setCrawlMessage(""), 5500);

        if (addedCount > 0 || matchedFromManualDomains.length > 0) {
          setSelectedBentoCategory((prevCat) =>
            prevCat === "closed" || prevCat === "google-reviews" ? "all" : prevCat
          );
        }
      } else {
        setCrawlMessage("Radar termutakhir: Seluruh portal terpantau telah tersinkronisasi.");
        setTimeout(() => setCrawlMessage(""), 3000);
      }
    } catch {
      setCrawlMessage("Gagal menyinkronkan radar.");
      setTimeout(() => setCrawlMessage(""), 3000);
    } finally {
      setIsCrawling(false);
    }
  };

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) {
      alert("Anda harus login sebagai Admin atau Operator untuk mengelola sumber portal.");
      return;
    }
    const cleaned = newDomainInput
      .trim()
      .replace(/^https?:\/\//i, "")
      .replace(/\/.*$/, "")
      .replace(/^www\./i, "")
      .toLowerCase();
    if (!cleaned || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(cleaned)) {
      alert("Format domain tidak valid (contoh: tangselpos.id atau pelitanews.id).");
      return;
    }

    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add_domain", domain: cleaned })
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        status?: "added" | "duplicate" | "invalid" | "limit";
        domains?: string[];
        error?: string;
      };
      if (!res.ok || !json.success || !Array.isArray(json.domains)) {
        alert(json.error || "Gagal menyimpan domain portal.");
        return;
      }
      setCustomLocalDomains(json.domains);
      if (json.status === "duplicate") {
        alert("Domain portal berita ini sudah terdaftar! Memindai ulang radar...");
        void handleFetchLiveNews(json.domains, true);
        return;
      }
      setNewDomainInput("");
      setCrawlMessage(`Portal "${cleaned}" ditambahkan — otomatis memindai berita terbaru...`);
      void handleFetchLiveNews(json.domains, true);
    } catch {
      alert("Gagal menghubungi server untuk menambah portal.");
    }
  };

  const handleRemoveDomain = async (domain: string) => {
    if (!canMutate) return;
    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove_domain", domain })
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        domains?: string[];
      };
      if (res.ok && json.success && Array.isArray(json.domains)) {
        setCustomLocalDomains(json.domains);
      }
    } catch {
      setCrawlMessage("Gagal menghapus domain portal.");
    }
  };

  const handleAddNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) {
      alert("Anda harus login sebagai Admin atau Operator untuk menambahkan berita.");
      return;
    }
    if (!formData.title.trim() || !formData.sourceName.trim()) {
      alert("Harap lengkapi Judul dan Sumber Berita.");
      return;
    }

    let trimmedSourceUrl = formData.sourceUrl.trim();
    if (trimmedSourceUrl && !/^https?:\/\//i.test(trimmedSourceUrl)) {
      trimmedSourceUrl = `https://${trimmedSourceUrl}`;
    }
    const safeSourceUrl = trimmedSourceUrl
      ? sanitizeExternalHttpUrl(trimmedSourceUrl)
      : "https://kantahtangsel.atrbpn.go.id";
    if (!safeSourceUrl) {
      alert("URL sumber harus menggunakan format web yang valid (contoh: https://portal.com/berita).");
      return;
    }

    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_manual",
          title: formData.title.trim(),
          summary: formData.summary.trim() || formData.title.trim(),
          sourceName: formData.sourceName.trim(),
          sourceUrl: safeSourceUrl,
          platform: formData.platform,
          mediaScope: formData.mediaScope,
          sentiment: formData.sentiment,
          severity: formData.sentiment === "negatif" ? formData.severity : "none",
          publishedDate: formData.publishedDate,
          likes: Number(formData.likes) || 0,
          shares: Number(formData.shares) || 0,
          comments: Number(formData.comments) || 0,
          followUpNote: formData.followUpNote.trim(),
          kaswilOverride:
            formData.kaswilOverride && formData.kaswilOverride !== "auto"
              ? formData.kaswilOverride
              : undefined
        })
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        item?: NewsItem;
        items?: NewsItem[];
      };
      if (!res.ok || !json.success || !Array.isArray(json.items)) {
        alert(json.error || "Gagal menyimpan berita manual ke database.");
        return;
      }

      const cleaned = json.items
        .map((item) => sanitizeNewsFeedItem(item))
        .filter((item): item is NewsItem => item !== null);
      setNewsList(cleaned);
      setIsAddModalOpen(false);

      const addedYm = json.item ? extractMonthKey(json.item.publishedAt) : "";
      if (addedYm) {
        setMonthFilter(addedYm === currentMonthKey ? "current" : addedYm);
      }
      setStatusView("active");
      setSelectedBentoCategory("all");
      setSentimentFilter("all");
      setSeverityFilter("all");
      setScopeFilter("all");
      setKaswilFilter("all");
      setSearchTerm("");
      setSortMode("latest");

      setCrawlMessage(`Berita manual berhasil disimpan ke database: "${json.item?.title || formData.title}"`);
      setTimeout(() => setCrawlMessage(""), 5000);

      setFormData({
        title: "",
        summary: "",
        sourceName: "",
        sourceUrl: "",
        platform: "Portal Berita",
        mediaScope: "lokal",
        sentiment: "negatif",
        severity: "tinggi",
        publishedDate: formatWibDateKey(),
        likes: 0,
        shares: 0,
        comments: 0,
        followUpNote: "",
        kaswilOverride: "auto"
      });
    } catch {
      alert("Gagal terhubung ke server saat menyimpan berita manual.");
    }
  };

  const activePeriodLabel =
    monthFilter === "all"
      ? "Semua Bulan"
      : effectiveMonthKey
      ? formatMonthLabel(effectiveMonthKey)
      : "Bulan Ini";

  const waBriefText = useMemo(() => {
    const today = todayString || "Hari Ini";
    let text = `*LAPORAN MONITORING SITUASI MEDIA & SENTIMEN PUBLIK*\n`;
    text += `*Kantor Pertanahan Kota Tangerang Selatan*\n`;
    text += `Tanggal: ${today} | Periode Pantauan: ${activePeriodLabel}\n\n`;
    text += `*RINGKASAN EKSEKUTIF:*\n`;
    text += `• Total Isu Aktif: ${stats.activeCount} (Lokal: ${stats.countLokal} | Nasional: ${stats.countNasional} | Sosmed: ${stats.countSosmed})\n`;
    text += `• Isu Perhatian (Negatif): ${stats.totalNegatif} (Tinggi: ${stats.negHigh}, Sedang: ${stats.negMed}, Rendah: ${stats.negLow})\n`;
    text += `• Capaian & Apresiasi (Positif): ${stats.totalPositif}\n`;
    text += `• Publikasi & Agenda (Netral): ${stats.totalNetral}\n\n`;

    if (highPriorityItems.length > 0) {
      text += `🚨 *ATENSI KHUSUS / TINDAK LANJUT SEGERA:*\n`;
      highPriorityItems.forEach((item, idx) => {
        const kw = classifyNewsKaswil(item);
        text += `${idx + 1}. [${kw.badgeLabel}] *${item.title}*\n`;
        text += `   - Sumber: ${item.sourceName} (${item.platform})\n`;
        if (item.metrics.likes + item.metrics.shares + item.metrics.comments > 0) {
          text += `   - Interaksi: ${item.metrics.likes.toLocaleString()} Like | ${item.metrics.comments.toLocaleString()} Komentar\n`;
        }
        if (item.followUpNote) {
          text += `   - Rekomendasi Humas: ${item.followUpNote}\n`;
        }
        text += `   - Tautan: ${item.sourceUrl}\n\n`;
      });
    } else {
      text += `✅ Tidak ada isu negatif kategori tinggi saat ini. Situasi media terpantau kondusif.\n\n`;
    }

    text += `_Disusun otomatis melalui Command Center Humas Kantah Tangsel_`;
    return text;
  }, [stats, highPriorityItems, todayString, activePeriodLabel]);

  const handleCopyWA = () => {
    navigator.clipboard.writeText(waBriefText);
    setCopiedWA(true);
    setTimeout(() => setCopiedWA(false), 2500);
  };

  const reportMeta = useMemo<PortalReportMeta>(() => {
    const kaswilLabel =
      kaswilFilter === "all"
        ? "Semua Wilayah (Kaswil 1–6 & Kota)"
        : kaswilFilter === "umum"
          ? "Kota Tangsel / Umum (Lintas Kaswil)"
          : `Kaswil ${kaswilFilter} — ${KASWIL_DEFINITIONS.find((d) => String(d.id) === kaswilFilter)?.shortLabel || ""}`;
    const scopeLabel =
      scopeFilter === "all"
        ? "Semua Kanal"
        : scopeFilter === "lokal"
          ? "Lokal Tangsel"
          : scopeFilter === "nasional"
            ? "Nasional"
            : "Sosmed";
    const statusLabel = statusView === "resolved" ? "Arsip Selesai" : "Pantauan Aktif";
    return {
      periodLabel: activePeriodLabel,
      kaswilLabel,
      scopeLabel,
      statusLabel,
      generatedAtLabel: todayString || "Hari Ini",
    };
  }, [kaswilFilter, scopeFilter, statusView, activePeriodLabel, todayString]);

  const reportItems = useMemo(() => {
    return [...monthScopedNews]
      .filter((item) => {
        if (selectedBentoCategory === "neg-high") {
          if (!(item.sentiment === "negatif" && item.severity === "tinggi")) return false;
        } else if (selectedBentoCategory === "neg-med-low") {
          if (!(item.sentiment === "negatif" && (item.severity === "sedang" || item.severity === "rendah"))) return false;
        } else if (selectedBentoCategory === "positif") {
          if (item.sentiment !== "positif") return false;
        } else if (selectedBentoCategory === "netral") {
          if (item.sentiment !== "netral") return false;
        }

        const matchesSearch =
          item.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.summary.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.sourceName.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesSentiment =
          sentimentFilter === "all" || item.sentiment === sentimentFilter;
        const matchesSeverity =
          severityFilter === "all" || item.severity === severityFilter;
        const matchesScope =
          scopeFilter === "all" ||
          (item.mediaScope || (item.platform === "Portal Berita" ? "lokal" : "sosmed")) === scopeFilter;
        const matchesKaswil =
          kaswilFilter === "all" || matchesKaswilFilter(classifyNewsKaswil(item), kaswilFilter);
        return matchesSearch && matchesSentiment && matchesSeverity && matchesScope && matchesKaswil;
      })
      .sort((a, b) => parseDateToMs(b.publishedAt) - parseDateToMs(a.publishedAt));
  }, [
    monthScopedNews,
    selectedBentoCategory,
    searchTerm,
    sentimentFilter,
    severityFilter,
    scopeFilter,
    kaswilFilter,
  ]);

  const handleExportExcel = () => {
    const bytes = generatePortalExcelBytes(reportItems, {
      ...reportMeta,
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
    link.setAttribute("download", `Rekap_Media_Kantah_Tangsel_${formatWibDateKey()}.xlsx`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  };

  const handlePrintPdfReport = () => {
    setIsReportModalOpen(false);
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  return (
    <div className="min-h-screen bg-[#222124] text-[#f0f2f0] font-sans antialiased selection:bg-[#f0f2f0] selection:text-[#222124] print:bg-white print:text-slate-900">
      <div className="print:hidden">
      <StardustCursor />

      {/* =====================================================================
          HALAMAN OPERASIONAL PORTAL MEDIA / RADAR (DARK MATTE CHARCOAL #222124)
         ===================================================================== */}
      <section className="relative min-h-screen bg-[#222124] text-[#f0f2f0] font-sans">
          <AmbientParticleBackdrop />

          {/* STICKY MINIMAL DARK HEADER */}
          <header className="border-b border-white/10 bg-[#222124]/85 backdrop-blur-xl sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 shrink-0 bg-white/5 p-0.5">
                  <Image
                    src="/logo-badge-only.png"
                    alt="Logo Mini"
                    fill
                    sizes="32px"
                    className="object-contain"
                  />
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#8b8f8c]">
                      ATR / BPN TANGSEL
                    </span>
                    <span className="text-[10px] text-[#379777] font-mono flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#379777] animate-pulse" /> LIVE RADAR
                    </span>
                  </div>
                  <h1 className="text-sm font-medium tracking-tight text-[#f0f2f0]">
                    Command Center Pantauan Isu &amp; Sentimen Media
                  </h1>
                </div>
              </div>

              {/* Action Toolbar + Mode Switch */}
              <div className="flex items-center flex-wrap gap-2 text-xs">
                <CommandCenterTabSwitch activeTab="portal" />

                <WibLiveClock />

                {canMutate && (
                  <button
                    onClick={() => setIsManageSourcesOpen(true)}
                    className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                    title="Kelola portal berita lokal Tangsel"
                  >
                    <Building2 className="w-3.5 h-3.5 text-[#8b8f8c]" />
                    <span>Portal ({customLocalDomains.length})</span>
                  </button>
                )}

                <button
                  onClick={() => void handleFetchLiveNews(undefined, true)}
                  disabled={isCrawling}
                  className="flex items-center gap-1.5 font-medium bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] px-3.5 py-1.5 rounded-full transition-colors cursor-pointer disabled:opacity-50"
                  title="Perbarui data pantauan berita"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCrawling ? "animate-spin" : ""}`} />
                  <span>{isCrawling ? "Scanning..." : "Update Radar"}</span>
                </button>

                {canMutate && (
                  <button
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        publishedDate: prev.publishedDate || formatWibDateKey()
                      }));
                      setIsAddModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-[#8b8f8c]" />
                    <span>Manual</span>
                  </button>
                )}

                <button
                  onClick={() => setIsReportModalOpen(true)}
                  className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#379777]" />
                  <span>WA Pimpinan</span>
                </button>

                <button
                  onClick={handleExportExcel}
                  title="Unduh Rekap Excel (.xlsx) berisi jumlah total per sentimen, per Kaswil, & link berita"
                  className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] hover:text-white px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Excel</span>
                </button>

                <button
                  onClick={handlePrintPdfReport}
                  title="Cetak atau simpan Laporan PDF resmi untuk pimpinan (berisi total sentimen & link berita)"
                  className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 border border-white/12 text-[#d4d4dc] hover:text-white px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-sky-300" />
                  <span>PDF</span>
                </button>

                {canMutate && (
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(true)}
                    title="Kembalikan data ke sampel awal 2026 (butuh konfirmasi)"
                    className="flex items-center gap-1.5 font-medium bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/25 text-rose-200 hover:text-white px-2.5 py-1.5 rounded-full transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                )}

                <SessionControls onRoleChange={setUserRole} />
              </div>
            </div>
          </header>

          {/* DASHBOARD BODY */}
          <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-7 space-y-6">
            {/* Notification Toast */}
            {crawlMessage && (
              <div className="p-3.5 bg-[#29282c]/95 border border-[#379777]/50 text-[#f0f2f0] rounded-xl text-xs flex items-center justify-between shadow-2xl backdrop-blur-md">
                <div className="flex items-center gap-2.5">
                  <span className="w-2 h-2 rounded-full bg-[#379777] animate-ping" />
                  <span className="font-medium">{crawlMessage}</span>
                </div>
                <button onClick={() => setCrawlMessage("")} className="text-[#8b8f8c] hover:text-white font-mono text-[11px] cursor-pointer">
                  ✕
                </button>
              </div>
            )}

            {/* Target Keywords Sub-Header */}
            <div className="flex items-center justify-between flex-wrap gap-2 text-xs border-b border-white/10 pb-3.5">
              <div className="flex items-center gap-2 text-[#a6a6b0]">
                <Radio className="w-3.5 h-3.5 text-[#379777] animate-pulse" />
                <span className="font-medium text-[#f0f2f0]">Target Pantauan Isu:</span>
              </div>
              <div className="flex items-center flex-wrap gap-1.5 font-mono text-[11px]">
                {["berkas lama", "sengketa lahan", "Kantah Tangsel", "PTSL & e-Sertipikat"].map((kw) => (
                  <span key={kw} className="px-2.5 py-0.5 rounded-full border border-white/12 bg-white/5 text-[#d4d4dc]">
                    {kw}
                  </span>
                ))}
              </div>
            </div>

            {/* 1. 6-COLUMN DARK ARCHITECTURAL BENTO SUMMARY STATS */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-normal text-[#a6a6b0] flex items-center gap-1.5">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#8b8f8c]" />
                  Pilih Kategori untuk Membuka Dokumen &amp; Tautan Berita:
                </span>
                {selectedBentoCategory !== "closed" && (
                  <button
                    onClick={() => setSelectedBentoCategory("closed")}
                    className="text-[11px] font-mono text-[#f4ce15] hover:underline cursor-pointer"
                  >
                    Tutup / Lipat Feed
                  </button>
                )}
              </div>

              <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {/* Card 1: Negatif Tinggi */}
                <button
                  type="button"
                  onClick={() => setSelectedBentoCategory((prev) => (prev === "neg-high" ? "closed" : "neg-high"))}
                  className={`text-left rounded-xl p-4 transition-all duration-200 cursor-pointer border backdrop-blur-xl ${
                    selectedBentoCategory === "neg-high"
                      ? "bg-rose-500/15 border-rose-400/70 text-white"
                      : "bg-[#29282c]/85 border-white/10 hover:border-white/25 text-[#f0f2f0]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium flex items-center gap-1.5 text-rose-300">
                      <Flame className="w-3.5 h-3.5" /> Tinggi
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-400/30">
                      ATENSI
                    </span>
                  </div>
                  <div className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight font-mono text-white">
                    {stats.negHigh}
                  </div>
                  <div className="mt-2 text-[11px] flex items-center justify-between text-[#8b8f8c]">
                    <span>{selectedBentoCategory === "neg-high" ? "Terbuka" : "Buka Berita"}</span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${selectedBentoCategory === "neg-high" ? "rotate-90 text-rose-300" : ""}`} />
                  </div>
                </button>

                {/* Card 2: Sedang & Rendah */}
                <button
                  type="button"
                  onClick={() => setSelectedBentoCategory((prev) => (prev === "neg-med-low" ? "closed" : "neg-med-low"))}
                  className={`text-left rounded-xl p-4 transition-all duration-200 cursor-pointer border backdrop-blur-xl ${
                    selectedBentoCategory === "neg-med-low"
                      ? "bg-amber-500/15 border-amber-400/70 text-white"
                      : "bg-[#29282c]/85 border-white/10 hover:border-white/25 text-[#f0f2f0]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium flex items-center gap-1.5 text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5" /> Sedang / Rendah
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-400/30">
                      PANTAU
                    </span>
                  </div>
                  <div className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight font-mono text-white">
                    {stats.negMed + stats.negLow}
                  </div>
                  <div className="mt-2 text-[11px] flex items-center justify-between text-[#8b8f8c]">
                    <span>{selectedBentoCategory === "neg-med-low" ? "Terbuka" : `S (${stats.negMed}) • R (${stats.negLow})`}</span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${selectedBentoCategory === "neg-med-low" ? "rotate-90 text-amber-300" : ""}`} />
                  </div>
                </button>

                {/* Card 3: Positif */}
                <button
                  type="button"
                  onClick={() => setSelectedBentoCategory((prev) => (prev === "positif" ? "closed" : "positif"))}
                  className={`text-left rounded-xl p-4 transition-all duration-200 cursor-pointer border backdrop-blur-xl ${
                    selectedBentoCategory === "positif"
                      ? "bg-[#379777]/20 border-[#379777] text-white"
                      : "bg-[#29282c]/85 border-white/10 hover:border-white/25 text-[#f0f2f0]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium flex items-center gap-1.5 text-emerald-300">
                      <TrendingUp className="w-3.5 h-3.5" /> Positif
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                      PRESTASI
                    </span>
                  </div>
                  <div className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight font-mono text-white">
                    {stats.totalPositif}
                  </div>
                  <div className="mt-2 text-[11px] flex items-center justify-between text-[#8b8f8c]">
                    <span>{selectedBentoCategory === "positif" ? "Terbuka" : "Apresiasi"}</span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${selectedBentoCategory === "positif" ? "rotate-90 text-emerald-300" : ""}`} />
                  </div>
                </button>

                {/* Card 4: Netral */}
                <button
                  type="button"
                  onClick={() => setSelectedBentoCategory((prev) => (prev === "netral" ? "closed" : "netral"))}
                  className={`text-left rounded-xl p-4 transition-all duration-200 cursor-pointer border backdrop-blur-xl ${
                    selectedBentoCategory === "netral"
                      ? "bg-white/12 border-white/55 text-white"
                      : "bg-[#29282c]/85 border-white/10 hover:border-white/25 text-[#f0f2f0]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium flex items-center gap-1.5 text-[#d4d4dc]">
                      <MinusCircle className="w-3.5 h-3.5" /> Netral
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/8 text-[#a6a6b0] border border-white/15">
                      INFO
                    </span>
                  </div>
                  <div className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight font-mono text-white">
                    {stats.totalNetral}
                  </div>
                  <div className="mt-2 text-[11px] flex items-center justify-between text-[#8b8f8c]">
                    <span>{selectedBentoCategory === "netral" ? "Terbuka" : "Sosialisasi"}</span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${selectedBentoCategory === "netral" ? "rotate-90 text-white" : ""}`} />
                  </div>
                </button>

                {/* Card 5: Semua Berita */}
                <button
                  type="button"
                  onClick={() => setSelectedBentoCategory((prev) => (prev === "all" ? "closed" : "all"))}
                  className={`text-left rounded-xl p-4 transition-all duration-200 cursor-pointer border backdrop-blur-xl ${
                    selectedBentoCategory === "all"
                      ? "bg-sky-500/15 border-sky-400/70 text-white"
                      : "bg-[#29282c]/85 border-white/10 hover:border-white/25 text-[#f0f2f0]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium flex items-center gap-1.5 text-sky-300">
                      <Sparkles className="w-3.5 h-3.5" /> Semua
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-400/30">
                      TOTAL
                    </span>
                  </div>
                  <div className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight font-mono text-white">
                    {stats.activeCount}
                  </div>
                  <div className="mt-2 text-[11px] flex items-center justify-between text-[#8b8f8c]">
                    <span>{selectedBentoCategory === "all" ? "Terbuka" : "Semua Feed"}</span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${selectedBentoCategory === "all" ? "rotate-90 text-sky-300" : ""}`} />
                  </div>
                </button>

                {/* Card 6: Google Review ⭐ 1 */}
                <div
                  onClick={() => setSelectedBentoCategory((prev) => (prev === "google-reviews" ? "closed" : "google-reviews"))}
                  className={`text-left rounded-xl p-4 transition-all duration-200 cursor-pointer border backdrop-blur-xl ${
                    selectedBentoCategory === "google-reviews"
                      ? "bg-[#f4ce15]/15 border-[#f4ce15]/75 text-white"
                      : "bg-[#29282c]/85 border-white/10 hover:border-white/25 text-[#f0f2f0]"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium flex items-center gap-1.5 text-[#f4ce15]">
                      <Star className="w-3.5 h-3.5 fill-[#f4ce15]" /> Ulasan ⭐ 1
                    </span>
                    <a
                      href={sanitizeExternalHttpUrl(GOOGLE_MAPS_DIRECT_PLACE_URL) || "#"}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      title="Buka Google Review Kantah Tangsel"
                      className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#f4ce15] hover:bg-amber-300 text-[#222124] font-semibold flex items-center gap-0.5 transition-colors"
                    >
                      LINK <ArrowUpRight className="w-2.5 h-2.5" />
                    </a>
                  </div>
                  <div className="mt-2.5 text-2xl sm:text-3xl font-light tracking-tight font-mono text-white">
                    {GOOGLE_REVIEWS_BINTANG_SATU.length}
                  </div>
                  <div className="mt-2 text-[11px] flex items-center justify-between text-[#8b8f8c]">
                    <span>{selectedBentoCategory === "google-reviews" ? "Terbuka" : "2023–2026"}</span>
                    <ChevronRight className={`w-3.5 h-3.5 transition-transform ${selectedBentoCategory === "google-reviews" ? "rotate-90 text-[#f4ce15]" : ""}`} />
                  </div>
                </div>
              </section>
            </div>

            {/* 2. HIGH PRIORITY ALERT CALLOUT */}
            {highPriorityItems.length > 0 && (
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/10 p-4 backdrop-blur-md">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="p-2 rounded-lg bg-rose-500/20 text-rose-300 shrink-0 self-start">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xs font-medium text-rose-200 uppercase tracking-wider">
                        Peringatan Dini: {highPriorityItems.length} Isu Berdampak Tinggi Terpantau
                      </h3>
                      <span className="text-[10px] bg-rose-500 text-white px-2 py-0.5 rounded font-mono">
                        ATENSI PIMPINAN
                      </span>
                    </div>
                    <p className="text-xs text-rose-100/75 mt-1 leading-relaxed">
                      Ditemukan gugatan sengketa pertanahan dan keluhan berkas lama warga yang memerlukan koordinasi warkah dan siaran pers humas.
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      setStatusView("active");
                      setSelectedBentoCategory("neg-high");
                    }}
                    className="shrink-0 text-xs font-medium px-3.5 py-1.5 rounded-full bg-rose-500/20 border border-rose-400/40 hover:bg-rose-500 hover:text-white text-rose-200 transition-colors cursor-pointer"
                  >
                    Tinjau Berita
                  </button>
                </div>
              </div>
            )}

            {/* 3. REFINED DARK SEARCH & FILTER CONTROLS */}
            <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-xl p-3.5 flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="relative w-full md:w-80">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#8b8f8c]" />
                <input
                  type="text"
                  placeholder="Cari judul, subjek sengketa, atau media..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    if (selectedBentoCategory === "closed") {
                      setSelectedBentoCategory("all");
                    }
                  }}
                  className="w-full bg-[#222124] border border-white/12 rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#f0f2f0] placeholder:text-[#71717a] focus:outline-none focus:border-white/40 transition-colors"
                />
              </div>

              <div className="flex items-center flex-wrap gap-2 w-full md:w-auto text-xs">
                <div className="flex items-center gap-0.5 bg-[#222124] p-0.5 rounded-lg border border-white/10">
                  <span className="text-[10px] text-[#8b8f8c] font-mono uppercase px-2">Kanal:</span>
                  {(["all", "lokal", "nasional", "sosmed"] as const).map((sc) => (
                    <button
                      key={sc}
                      onClick={() => {
                        setScopeFilter(sc);
                        if (selectedBentoCategory === "closed") {
                          setSelectedBentoCategory("all");
                        }
                      }}
                      className={`text-xs px-2.5 py-1 rounded-md transition-all capitalize cursor-pointer ${
                        scopeFilter === sc
                          ? "bg-[#f0f2f0] text-[#222124] font-medium"
                          : "text-[#8b8f8c] hover:text-white"
                      }`}
                    >
                      {sc === "all" ? "Semua" : sc === "lokal" ? "Lokal Tangsel" : sc === "nasional" ? "Nasional" : "Sosmed"}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-0.5 bg-[#222124] p-0.5 rounded-lg border border-white/10">
                  <span className="text-[10px] text-[#8b8f8c] font-mono uppercase px-2">Sentimen:</span>
                  {(["all", "negatif", "positif", "netral"] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => {
                        setSentimentFilter(s);
                        if (selectedBentoCategory === "closed") {
                          setSelectedBentoCategory("all");
                        }
                      }}
                      className={`text-xs px-2.5 py-1 rounded-md transition-all capitalize cursor-pointer ${
                        sentimentFilter === s
                          ? "bg-[#f0f2f0] text-[#222124] font-medium"
                          : "text-[#8b8f8c] hover:text-white"
                      }`}
                    >
                      {s === "all" ? "Semua" : s}
                    </button>
                  ))}
                </div>

                <select
                  value={monthFilter}
                  onChange={(e) => {
                    setMonthFilter(e.target.value);
                    if (selectedBentoCategory === "closed") {
                      setSelectedBentoCategory("all");
                    }
                  }}
                  className="bg-[#222124] border border-[#379777]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#f0f2f0] focus:outline-none cursor-pointer"
                  aria-label="Filter Bulan Berita"
                >
                  <option value="current">
                    Bulan Ini {currentMonthKey ? `(${formatMonthLabel(currentMonthKey)})` : ""}
                  </option>
                  <option value="all">Semua Bulan</option>
                  {availableMonths
                    .filter((ym) => ym !== currentMonthKey)
                    .map((ym) => (
                      <option key={ym} value={ym}>
                        {formatMonthLabel(ym)}
                      </option>
                    ))}
                </select>

                <select
                  value={severityFilter}
                  onChange={(e) => {
                    setSeverityFilter(e.target.value);
                    if (selectedBentoCategory === "closed") {
                      setSelectedBentoCategory("all");
                    }
                  }}
                  className="bg-[#222124] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#f0f2f0] focus:outline-none cursor-pointer"
                  aria-label="Filter Tingkat Keparahan"
                >
                  <option value="all">Semua Atensi</option>
                  <option value="tinggi">Atensi Tinggi</option>
                  <option value="sedang">Sedang</option>
                  <option value="rendah">Rendah</option>
                </select>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as "priority" | "latest")}
                  className="bg-[#222124] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#f0f2f0] focus:outline-none cursor-pointer"
                  aria-label="Urutan Tampilan Berita"
                >
                  <option value="priority">Urutan: Prioritas Tinggi</option>
                  <option value="latest">Urutan: Terbaru</option>
                </select>
              </div>
            </section>

            {/* 3B. SARINGAN WILAYAH PER KASI WILAYAH (KASWIL 1-6) */}
            <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1.5 text-[10px] text-sky-200 font-mono uppercase px-2 py-1">
                  <MapPin className="w-3 h-3 text-sky-300" />
                  Kasi Wilayah:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setKaswilFilter("all");
                    if (selectedBentoCategory === "closed") {
                      setSelectedBentoCategory("all");
                    }
                  }}
                  className={`text-xs px-2.5 py-1 rounded-full transition-all cursor-pointer border ${
                    kaswilFilter === "all"
                      ? "bg-[#f0f2f0] text-[#222124] border-[#f0f2f0] font-medium"
                      : "bg-[#222124] text-[#b8b8c2] border-white/10 hover:text-white"
                  }`}
                >
                  Semua Wilayah ({kaswilCounts.all})
                </button>
                {KASWIL_DEFINITIONS.map((def) => {
                  const key = String(def.id) as KaswilFilterValue;
                  const active = kaswilFilter === key;
                  const count = kaswilCounts[key];
                  return (
                    <button
                      key={def.id}
                      type="button"
                      title={`${def.code}: ${def.kecamatans.join(", ")} — Kel: ${def.kelurahans.join(", ")}`}
                      onClick={() => {
                        setKaswilFilter(key);
                        if (selectedBentoCategory === "closed") {
                          setSelectedBentoCategory("all");
                        }
                      }}
                      className={`text-xs px-2.5 py-1 rounded-full transition-all cursor-pointer border ${
                        active
                          ? "bg-sky-500 text-white border-sky-400 font-medium"
                          : "bg-[#222124] text-[#c4c8d0] border-white/10 hover:border-sky-400/40 hover:text-white"
                      }`}
                    >
                      {def.code} ({count})
                    </button>
                  );
                })}
                <button
                  type="button"
                  title="Berita umum tingkat Kota Tangsel / Lintas Kaswil tanpa penyebutan kelurahan/kecamatan spesifik"
                  onClick={() => {
                    setKaswilFilter("umum");
                    if (selectedBentoCategory === "closed") {
                      setSelectedBentoCategory("all");
                    }
                  }}
                  className={`text-xs px-2.5 py-1 rounded-full transition-all cursor-pointer border ${
                    kaswilFilter === "umum"
                      ? "bg-[#f0f2f0] text-[#222124] border-[#f0f2f0] font-medium"
                      : "bg-[#222124] text-[#b8b8c2] border-white/10 hover:text-white"
                  }`}
                >
                  Kota / Umum ({kaswilCounts.umum})
                </button>
              </div>

              {kaswilFilter !== "all" && (
                <div className="text-[11px] text-[#b8bcc4] bg-[#222124]/80 border border-white/10 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {kaswilFilter === "umum" ? (
                      <>
                        <strong className="text-white">Umum / Kota Tangerang Selatan:</strong> Berita kebijakan kantor, program ATR/BPN, dan liputan lintas Kaswil tanpa menyebut kelurahan spesifik.
                      </>
                    ) : (
                      (() => {
                        const activeDef = KASWIL_DEFINITIONS.find((d) => String(d.id) === kaswilFilter);
                        if (!activeDef) return null;
                        return (
                          <>
                            <strong className="text-sky-200">{activeDef.code}</strong> ({activeDef.kecamatans.join(" • ")}):{" "}
                            <span className="text-[#d4d4dc]">{activeDef.kelurahans.join(", ")}</span>
                          </>
                        );
                      })()
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setKaswilFilter("all")}
                    className="text-[11px] font-mono text-sky-300 hover:underline cursor-pointer shrink-0"
                  >
                    Reset Wilayah
                  </button>
                </div>
              )}
            </section>

            {/* 4. NEWS FEED LIST / GOOGLE REVIEW INLINE PANEL */}
            <section className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8b8f8c] px-1">
                <div className="flex items-center flex-wrap gap-2.5">
                  <div className="inline-flex items-center gap-1 bg-[#222124] p-0.5 rounded-lg border border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        setStatusView("active");
                        if (selectedBentoCategory === "closed" || selectedBentoCategory === "google-reviews") {
                          setSelectedBentoCategory("all");
                        }
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                        statusView === "active"
                          ? "bg-[#f0f2f0] text-[#222124] font-medium"
                          : "text-[#8b8f8c] hover:text-white"
                      }`}
                    >
                      <Radio className="w-3 h-3 text-[#379777]" />
                      <span>Pantauan Aktif ({activeNews.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStatusView("resolved");
                        setSelectedBentoCategory("all");
                        const hasResolvedInCurrent =
                          monthFilter !== "current" ||
                          !currentMonthKey ||
                          resolvedNews.some((item) => extractMonthKey(item.publishedAt) === currentMonthKey);
                        if (!hasResolvedInCurrent && resolvedNews.length > 0) {
                          setMonthFilter("all");
                        }
                      }}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                        statusView === "resolved"
                          ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/40 font-medium"
                          : "text-[#8b8f8c] hover:text-white"
                      }`}
                    >
                      <Archive className="w-3 h-3" />
                      <span>Arsip Selesai ({resolvedNews.length})</span>
                    </button>
                  </div>
                  <span className="font-medium text-[#d4d4dc]">
                    {selectedBentoCategory === "google-reviews"
                      ? `Audit Ulasan Bintang 1 Google Maps (${GOOGLE_REVIEWS_BINTANG_SATU.length} ulasan)`
                      : `${statusView === "resolved" ? "Arsip Selesai" : "Daftar Pantauan"} ${activePeriodLabel} ${selectedBentoCategory === "closed" ? "(Tertutup)" : `(${sortedAndFilteredNews.length} artikel)`}`}
                  </span>
                </div>
                <span className="text-[11px] font-mono">
                  {selectedBentoCategory === "closed"
                    ? "Pilih kategori di atas untuk menampilkan feed"
                    : selectedBentoCategory === "google-reviews"
                    ? "Tahun: 2026 s/d 2023"
                    : sortMode === "priority"
                    ? "Urutan: Kategori Tinggi di Atas -> Terbaru"
                    : "Urutan: Terbaru -> Terlama"}
                </span>
              </div>

              {selectedBentoCategory === "closed" ? (
                <div className="p-12 text-center rounded-2xl border border-dashed border-white/15 bg-[#29282c]/60 flex flex-col items-center justify-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-white/5 border border-white/15 flex items-center justify-center text-[#8b8f8c]">
                    <Filter className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-[#f0f2f0]">Daftar Berita &amp; Ulasan Sedang Dilipat</h3>
                    <p className="text-xs text-[#8b8f8c] max-w-md mx-auto mt-1">
                      Klik salah satu kartu kategori di atas atau pintasan cepat berikut untuk menampilkan feed berita maupun ulasan.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 justify-center mt-2">
                    <button
                      onClick={() => setSelectedBentoCategory("neg-high")}
                      className="text-xs px-3 py-1.5 rounded-full bg-rose-500/15 border border-rose-400/35 hover:bg-rose-500/25 text-rose-200 cursor-pointer transition-colors"
                    >
                      Kategori Tinggi ({stats.negHigh})
                    </button>
                    <button
                      onClick={() => setSelectedBentoCategory("neg-med-low")}
                      className="text-xs px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/35 hover:bg-amber-500/25 text-amber-200 cursor-pointer transition-colors"
                    >
                      Sedang &amp; Rendah ({stats.negMed + stats.negLow})
                    </button>
                    <button
                      onClick={() => setSelectedBentoCategory("positif")}
                      className="text-xs px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 hover:bg-emerald-500/25 text-emerald-200 cursor-pointer transition-colors"
                    >
                      Berita Positif ({stats.totalPositif})
                    </button>
                    <button
                      onClick={() => setSelectedBentoCategory("google-reviews")}
                      className="text-xs px-3 py-1.5 rounded-full bg-[#f4ce15]/15 border border-[#f4ce15]/40 hover:bg-[#f4ce15]/25 text-[#f4ce15] cursor-pointer transition-colors flex items-center gap-1"
                    >
                      <Star className="w-3.5 h-3.5 fill-[#f4ce15]" />
                      Ulasan Bintang 1 ({GOOGLE_REVIEWS_BINTANG_SATU.length})
                    </button>
                    <button
                      onClick={() => setSelectedBentoCategory("all")}
                      className="text-xs px-3.5 py-1.5 rounded-full bg-[#f0f2f0] hover:bg-white text-[#222124] font-medium cursor-pointer transition-colors"
                    >
                      Buka Semua ({stats.activeCount})
                    </button>
                  </div>
                </div>
              ) : selectedBentoCategory === "google-reviews" ? (
                <GoogleReviewAuditPanel variant="inline" />
              ) : isLoadingNews ? (
                <div className="p-12 text-center rounded-xl border border-white/10 bg-[#29282c]/70">
                  <RefreshCw className="w-6 h-6 text-[#379777] mx-auto mb-2 animate-spin" />
                  <h3 className="text-sm font-medium text-[#f0f2f0]">Memuat data dari database...</h3>
                </div>
              ) : sortedAndFilteredNews.length === 0 ? (
                <div className="p-12 text-center rounded-xl border border-white/10 bg-[#29282c]/70">
                  <CheckCircle2 className="w-8 h-8 text-[#8b8f8c] mx-auto mb-2" />
                  <h3 className="text-sm font-medium text-[#f0f2f0]">
                    {statusView === "resolved" && resolvedNews.length === 0
                      ? "Belum ada isu di Arsip Selesai"
                      : "Tidak ada artikel yang cocok"}
                  </h3>
                  <p className="text-xs text-[#8b8f8c] mt-1">
                    {statusView === "resolved" && resolvedNews.length === 0
                      ? "Isu yang ditandai Selesai pada Pantauan Aktif akan tampil di sini agar bisa ditinjau atau dibuka kembali."
                      : monthFilter !== "all"
                      ? `Belum ada berita yang cocok untuk periode ${activePeriodLabel} dengan filter saat ini.`
                      : "Coba sesuaikan kata kunci pencarian atau saringan sentimen."}
                  </p>
                  {monthFilter !== "all" && (statusView === "active" || resolvedNews.length > 0) && (
                    <button
                      type="button"
                      onClick={() => setMonthFilter("all")}
                      className="mt-3 text-xs px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/15 cursor-pointer transition-colors"
                    >
                      Tampilkan Semua Bulan
                    </button>
                  )}
                </div>
              ) : (
                sortedAndFilteredNews.map((item, idx) => (
                  <NewsFeedCard
                    key={`${item.id}-${idx}`}
                    item={item}
                    canMutate={canMutate}
                    onSetStatus={handleSetItemStatus}
                    onSetKaswil={handleSetItemKaswil}
                    onDelete={handleDeleteItem}
                  />
                ))
              )}
            </section>
          </main>
      </section>

      <ManualNewsModal
        open={isAddModalOpen}
        formData={formData}
        setFormData={setFormData}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleAddNews}
      />

      <WhatsAppBriefModal
        open={isReportModalOpen}
        waBriefText={waBriefText}
        copiedWA={copiedWA}
        onCopy={handleCopyWA}
        onPrintPdf={handlePrintPdfReport}
        onClose={() => setIsReportModalOpen(false)}
      />

      <ManageSourcesModal
        open={isManageSourcesOpen}
        domains={customLocalDomains}
        newDomainInput={newDomainInput}
        setNewDomainInput={setNewDomainInput}
        isCrawling={isCrawling}
        crawlMessage={crawlMessage}
        onAddDomain={handleAddDomain}
        onRemoveDomain={handleRemoveDomain}
        onClose={() => setIsManageSourcesOpen(false)}
      />

      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
        >
          <div className="bg-[#29282c] border border-rose-400/35 rounded-2xl w-full max-w-md p-6 shadow-2xl text-[#f0f2f0] space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/30 text-rose-300 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 id="reset-confirm-title" className="text-sm font-semibold text-white">
                  Reset Data Pantauan ke Sampel Awal?
                </h3>
                <p className="text-xs text-[#b8b8c2] leading-relaxed">
                  Tindakan ini akan menghapus berita hasil crawler/input manual terbaru dan mengembalikan daftar berita ke data awal 2026. Jika hanya ingin memperbarui berita terbaru, gunakan tombol <strong>Update Radar</strong>.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-1.5 rounded-full border border-white/15 bg-white/5 hover:bg-white/12 text-xs text-[#e2e2ea] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => void handleResetData()}
                className="px-4 py-1.5 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {resetBusy ? "Mereset..." : "Ya, Reset Data"}
              </button>
            </div>
          </div>
        </div>
      )}
      </div>

      <PortalPrintReport items={reportItems} meta={reportMeta} />
    </div>
  );
}
