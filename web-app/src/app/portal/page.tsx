"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import CommandCenterTabSwitch from "@/components/CommandCenterTabSwitch";
import StardustCursor from "@/components/StardustCursor";
import SessionControls, { ClientRole } from "@/components/SessionControls";
import { sanitizeCsvCell, sanitizeExternalHttpUrl } from "@/lib/url-safety";
import {
  formatWibClockLabel,
  formatWibDateKey,
  formatWibLongDate,
  formatWibMonthKey,
  parseWibTimestampMs,
} from "@/lib/wib-time";
import {
  AlertTriangle,
  Archive,
  Flame,
  TrendingUp,
  MinusCircle,
  PlusCircle,
  ExternalLink,
  CheckCircle2,
  Trash2,
  Share2,
  MessageCircle,
  ThumbsUp,
  FileSpreadsheet,
  Copy,
  Printer,
  Search,
  Filter,
  ShieldAlert,
  Radio,
  Clock,
  Building2,
  Check,
  RefreshCw,
  RotateCcw,
  Sparkles,
  ArrowUpRight,
  ChevronRight,
  SlidersHorizontal,
  Star
} from "lucide-react";
import {
  NewsItem,
  SentimentType,
  SeverityType,
  PlatformType,
  GOOGLE_REVIEWS_BINTANG_SATU,
  GOOGLE_MAPS_DIRECT_PLACE_URL
} from "@/types/news";

const AmbientParticleBackdrop = dynamic(
  () => import("@/components/AmbientParticleBackdrop"),
  { ssr: false }
);

const TANGSEL_SCOPE_REGEX = /(^|[^a-z0-9])(tangsel|tangerang selatan|ciputat|serpong|pamulang|pondok aren|pondok ranji|jurang mangu|cirendeu|cempaka putih|cipayung|jelupang|situ rompong|serua|bukit nusa indah|benda baru|pondok benda|rawa buntu)([^a-z0-9]|$)/i;
const OUT_OF_SCOPE_CRAWLED_REGEX = /(hercules|grib jaya|kementerian atr\/bpn|sembilan kepala kantor|bpn kota depok|bpn depok|bpn batam|kabupaten tangerang|kota tangerang(?! selatan)|summarecon|lippo village|karawaci|banjarnegara|cilacap|buaran bambu|kuasai ilmu royalti|mayat pria di ciputat timur|sertifikat halal|sertifikasi halal|halal gratis|sertifikat vaksin|sertifikat laik|sertifikat kompetensi)/i;
const POSITIVE_MITIGATION_REGEX = /(?:(?:bebas|anti|zero|tanpa|tak perlu|tidak perlu|tak lagi bergantung|tidak lagi bergantung|jauh dari|hindari|menghindari|cegah|mencegah|pencegahan|berantas|memberantas|pemberantasan|basmi|membasmi|sikat|menyikat|atasi|mengatasi|perangi|memerangi|lawan|melawan|hapus|menghapus|pangkas|memangkas|tuntas|tuntaskan|menuntaskan|selesaikan|menyelesaikan|tidak ada|tak ada|nihil)(?:[\s-]+(?:dari|praktik|adanya|lewat|melalui|pada))?[\s-]+(?:pungli|pungutan liar|calo|percaloan|perantara|mafia tanah|korupsi|suap|sengketa|konflik|antrean|berkas lama|masalah|tumpang tindih|lambat|hambatan)|(?:workshop|sosialisasi|edukasi|deklarasi|pembinaan|budaya|komitmen)[\s-]+(?:integritas[\s-]+(?:dan[\s-]+)?)?(?:anti[\s-]*korupsi|anti[\s-]*pungli|anti[\s-]*calo)(?:[\s-]+kpk)?)/gi;
const POSITIVE_OVERRIDE_REGEX = /(antikorupsi|anti korupsi|anti-korupsi|anti calo|anti pungli|bebas pungli|zero pungli|tanpa perantara|tak perlu perantara|tak lagi bergantung perantara|tidak lagi bergantung perantara|layanan pertanahan mandiri|layanan mandiri|pemohon mandiri|urus tanah sendiri|atasi mafia tanah|berantas mafia tanah|cegah mafia tanah|sikat mafia tanah|basmi.*mafia tanah|raih penghargaan|penghargaan|best practice|rujukan nasional|berbagi pengalaman|dilirik|kepastian waktu|pengukuran terjadwal|wbbm|wbk|perkuat|perlindungan aset|isbat wakaf|keberhasilan|jadi inspirasi|apresiasi|diapresiasi|permudah|mempermudah|mudahkan|makin mudah|makin cepat|berjalan efektif|lebih pasti|semakin pasti|percepat|mempercepat|tingkatkan layanan|tingkatkan ekonomi|pelayanan prima|inovasi layanan|(?:serahkan|menyerahkan|bagikan|bagi-bagi|terima|menerima|terbitkan)\s+(?:(?:\d[\d.]*|puluhan|ratusan|ribuan)\s+)?(?:sertifikat|sertipikat)|siap dukung|dukungan penuh|sinergi|bersinergi|rampung|tuntas|sukses|berhasil|pemenang|juara|transparan|akuntabel|ptsl|wakaf|jemput bola|layanan prioritas|akhir pekan|pelataran|sertifikat elektronik)/i;
const NEGATIVE_INCIDENT_REGEX = /(digugat|gugat|gugatan|didemo|demo|geruduk|digeruduk|calo|percaloan|pungli|pungutan liar|setoran|setor uang|pungutan|suap|korupsi|jual-beli|tersangka|diperiksa|sprindik|ditahan|tangkap|kecolongan|main mata|kejanggalan|cacat prosedur|maladministrasi|sengketa|penyerobotan|tumpang tindih|sertifikat ganda|sertipikat ganda|keluhan|dikeluhkan|mengeluh|berkas lama|mandek|buntu|terasa buntu|disoal|disorot|dipertanyakan|tunda eksekusi|eksekusi lelang|desak pn|ptun|ganti rugi|terhambat|lambat|kecewa|langka|antrean|mafia tanah|polemik|kriminalisasi)/i;

function decodeHtmlText(raw: string): string {
  return raw
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#160;|&nbsp;/gi, " ")
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n >= 32 && n <= 126 ? String.fromCharCode(n) : n === 8230 ? "..." : n === 8211 || n === 8212 ? "-" : " ";
    })
    .replace(/<ol[\s\S]*?<\/ol>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeNewsFeedItem(item: NewsItem): NewsItem | null {
  const safeUrl = sanitizeExternalHttpUrl(item?.sourceUrl);
  if (!safeUrl) return null;
  if (safeUrl.includes("google.com/search") || safeUrl.includes("youtube.com/results")) {
    return null;
  }

  const cleanTitle = decodeHtmlText(item.title || "");
  const decodedSummary = decodeHtmlText(item.summary || "");
  const cleanSummary =
    decodedSummary && !decodedSummary.startsWith("http")
      ? decodedSummary
      : cleanTitle;
  const combined = `${cleanTitle} ${cleanSummary}`.toLowerCase();

  if (item.id.startsWith("crawled-")) {
    const mentionsTangselExplicitly = /(tangsel|tangerang selatan|situ rompong)/i.test(combined);
    if (
      OUT_OF_SCOPE_CRAWLED_REGEX.test(combined) &&
      (!mentionsTangselExplicitly || /hercules|sembilan kepala kantor|mayat pria|ilmu royalti/i.test(combined))
    ) {
      return null;
    }
    if (!TANGSEL_SCOPE_REGEX.test(combined)) {
      return null;
    }
  }

  let sentiment = item.sentiment;
  let severity = item.severity;
  let followUpNote = item.followUpNote;

  const cleanTitleLower = cleanTitle.toLowerCase().replace(POSITIVE_MITIGATION_REGEX, " ");
  const hasRealNegativeInTitle = NEGATIVE_INCIDENT_REGEX.test(cleanTitleLower);
  const hasRealPositiveInTitle = POSITIVE_OVERRIDE_REGEX.test(cleanTitle.toLowerCase());

  if (item.id.startsWith("crawled-")) {
    if (hasRealNegativeInTitle && sentiment === "positif") {
      sentiment = "negatif";
      severity = /(digugat|gugat|gugatan|didemo|demo|geruduk|digeruduk|calo|pungli|suap|korupsi|tersangka|sengketa|tunda eksekusi|eksekusi lelang|ptun|main mata|kecolongan)/i.test(cleanTitleLower)
        ? "tinggi"
        : "sedang";
    } else if ((sentiment === "negatif" || sentiment === "netral") && hasRealPositiveInTitle && !hasRealNegativeInTitle) {
      sentiment = "positif";
      severity = "none";
      followUpNote = undefined;
    }
  }

  return {
    ...item,
    title: cleanTitle,
    summary: cleanSummary.length > 240 ? cleanSummary.slice(0, 240) + "..." : cleanSummary,
    sourceUrl: safeUrl,
    sentiment,
    severity,
    followUpNote,
    metrics: item.id.startsWith("crawled-")
      ? { likes: 0, shares: 0, comments: 0 }
      : item.metrics
  };
}

const DEFAULT_LOCAL_PORTALS = [
  "tangselpos.id",
  "tangerangnews.com",
  "palapanews.com",
  "kabar6.com",
  "detakbanten.com",
  "satelitnews.com",
  "tangseloke.com",
  "ekbisbanten.com",
  "pelitanews.id",
  "merdekanusantara.com",
  "radarbanten.co.id",
  "bantennews.co.id",
  "tangerangonline.id",
  "tangselxpress.com",
  "bantenraya.co.id",
  "serpongupdate.com",
  "kabartangsel.com",
  "bidiktangsel.com",
  "ratastv.co",
  "kabarmetro.co",
  "teropongpost.id",
  "suaraharian.net",
  "bantenkini.net"
];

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

export default function PortalWebPage() {
  // Data & Operational Workspace State
  const [newsList, setNewsList] = useState<NewsItem[]>([]);
  const [statusView, setStatusView] = useState<"active" | "resolved">("active");
  const [searchTerm, setSearchTerm] = useState("");
  const [sentimentFilter, setSentimentFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [scopeFilter, setScopeFilter] = useState<string>("all");
  const [monthFilter, setMonthFilter] = useState<string>("current");
  const [currentMonthKey, setCurrentMonthKey] = useState<string>("");
  const [sortMode, setSortMode] = useState<"priority" | "latest">("priority");
  const [selectedBentoCategory, setSelectedBentoCategory] = useState<string | null>("all");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isManageSourcesOpen, setIsManageSourcesOpen] = useState(false);
  const [isGoogleReviewModalOpen, setIsGoogleReviewModalOpen] = useState(false);
  const [reviewYearFilter, setReviewYearFilter] = useState<"all" | "2026" | "2025" | "2024" | "2023">("all");
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<string>("all");
  const [copiedReviewReplyId, setCopiedReviewReplyId] = useState<string | null>(null);
  const [customLocalDomains, setCustomLocalDomains] = useState<string[]>(DEFAULT_LOCAL_PORTALS);
  const [newDomainInput, setNewDomainInput] = useState("");
  const [copiedWA, setCopiedWA] = useState(false);
  const [todayString, setTodayString] = useState("");
  const [isCrawling, setIsCrawling] = useState(false);
  const [isLoadingNews, setIsLoadingNews] = useState(true);
  const [crawlMessage, setCrawlMessage] = useState("");
  const [userRole, setUserRole] = useState<ClientRole>(null);
  const canMutate = userRole === "admin" || userRole === "operator";

  // Form State for Manual Entry
  const [formData, setFormData] = useState({
    title: "",
    summary: "",
    sourceName: "",
    sourceUrl: "",
    platform: "Portal Berita" as PlatformType,
    mediaScope: "lokal" as "lokal" | "nasional" | "sosmed",
    sentiment: "negatif" as SentimentType,
    severity: "tinggi" as SeverityType,
    publishedDate: "",
    likes: 0,
    shares: 0,
    comments: 0,
    followUpNote: ""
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

  const formatMonthLabel = (ym: string): string => {
    if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym;
    const [yearStr, monthStr] = ym.split("-");
    const year = Number(yearStr);
    const monthIndex = Number(monthStr) - 1;
    if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) return ym;
    return new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric"
    }).format(new Date(Date.UTC(year, monthIndex, 1)));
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
      if (ym) set.add(ym);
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
        return matchesSearch && matchesSentiment && matchesSeverity && matchesScope;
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
  }, [monthScopedNews, searchTerm, sentimentFilter, severityFilter, scopeFilter, sortMode, selectedBentoCategory]);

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
    if (!canMutate) return;
    if (!confirm("Reset ulang data pantauan ke standar awal 2026?")) return;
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
        setCrawlMessage("Data pantauan berhasil direset ke standar awal.");
        setTimeout(() => setCrawlMessage(""), 3500);
      }
    } catch {
      setCrawlMessage("Gagal mereset data pantauan.");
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
          followUpNote: formData.followUpNote.trim()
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
        followUpNote: ""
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
        text += `${idx + 1}. *${item.title}*\n`;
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

  const handleExportCSV = () => {
    const headers = ["ID", "Judul", "Sumber", "Platform", "Lingkup", "Sentimen", "Tingkat Keparahan", "Likes", "Shares", "Comments", "Waktu Publikasi", "Rekomendasi"];
    const rows = newsList.map((n) => [
      sanitizeCsvCell(n.id),
      sanitizeCsvCell(n.title),
      sanitizeCsvCell(n.sourceName),
      sanitizeCsvCell(n.platform),
      sanitizeCsvCell(n.mediaScope || "lokal"),
      sanitizeCsvCell(n.sentiment),
      sanitizeCsvCell(n.severity),
      n.metrics.likes,
      n.metrics.shares,
      n.metrics.comments,
      sanitizeCsvCell(n.publishedAt),
      sanitizeCsvCell(n.followUpNote || "")
    ]);
    const csvString = [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const blob = new Blob(["\ufeff" + csvString], { type: "text/csv;charset=utf-8;" });
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", objectUrl);
    link.setAttribute("download", `Rekap_Media_Kantah_Tangsel_${formatWibDateKey()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(objectUrl);
  };

  const filteredGoogleReviews = useMemo(() => {
    return GOOGLE_REVIEWS_BINTANG_SATU.filter((rev) => {
      const matchYear = reviewYearFilter === "all" ? true : rev.year.toString() === reviewYearFilter;
      const matchCategory = reviewCategoryFilter === "all" ? true : rev.category === reviewCategoryFilter;
      return matchYear && matchCategory;
    });
  }, [reviewYearFilter, reviewCategoryFilter]);

  const reviewStats = useMemo(() => {
    const total = GOOGLE_REVIEWS_BINTANG_SATU.length;
    const y2026 = GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => r.year === 2026).length;
    const y2025 = GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => r.year === 2025).length;
    const y2024 = GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => r.year === 2024).length;
    const y2023 = GOOGLE_REVIEWS_BINTANG_SATU.filter((r) => r.year === 2023).length;
    return { total, y2026, y2025, y2024, y2023 };
  }, []);

  const handleCopyReviewReply = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedReviewReplyId(id);
    setTimeout(() => setCopiedReviewReplyId(null), 2000);
  };

  return (
    <div className="min-h-screen bg-[#222124] text-[#f0f2f0] font-sans antialiased selection:bg-[#f0f2f0] selection:text-[#222124]">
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
                  onClick={handleExportCSV}
                  title="Unduh Rekap CSV"
                  className="p-1.5 bg-white/5 hover:bg-white/12 border border-white/12 text-[#a6a6b0] hover:text-white rounded-full transition-colors cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                </button>

                {canMutate && (
                  <button
                    onClick={handleResetData}
                    title="Reset Data ke Sampel 2026"
                    className="p-1.5 bg-white/5 hover:bg-white/12 border border-white/12 text-[#a6a6b0] hover:text-white rounded-full transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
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
                      ? `Audit Ulasan Bintang 1 Google Maps (${filteredGoogleReviews.length} ulasan)`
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
                <div className="bg-[#29282c]/85 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-white/10">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase bg-[#f4ce15]/15 border border-[#f4ce15]/35 text-[#f4ce15] flex items-center gap-1">
                          <Star className="w-3 h-3 fill-[#f4ce15]" /> Google Maps Review
                        </span>
                        <span className="text-xs text-[#8b8f8c] font-mono">Kantor Pertanahan Kota Tangsel</span>
                      </div>
                      <h3 className="text-base font-medium text-[#f0f2f0] mt-1">
                        Daftar Ulasan Bintang 1 (⭐ 1.0) Per Tahun
                      </h3>
                    </div>

                    <div className="flex items-center flex-wrap gap-2 text-xs">
                      <select
                        value={reviewCategoryFilter}
                        onChange={(e) => setReviewCategoryFilter(e.target.value)}
                        className="bg-[#222124] border border-white/15 rounded-full px-3 py-1.5 text-xs text-[#f0f2f0] focus:outline-none cursor-pointer"
                        aria-label="Filter Kategori Ulasan"
                      >
                        <option value="all">Semua Kategori</option>
                        <option value="Antrean & Loket">Antrean &amp; Loket</option>
                        <option value="Waktu Berkas (Roya/Balik Nama)">Waktu Berkas</option>
                        <option value="PTSL & Sengketa">PTSL &amp; Sengketa</option>
                        <option value="Petugas & Komunikasi">Petugas &amp; Komunikasi</option>
                        <option value="Oknum / Calo">Oknum / Calo</option>
                      </select>
                      <button
                        onClick={() => setIsGoogleReviewModalOpen(true)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 border border-white/12 text-[#f0f2f0] cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>Mode Layar Penuh</span>
                      </button>
                      <a
                        href={sanitizeExternalHttpUrl(GOOGLE_MAPS_DIRECT_PLACE_URL) || "#"}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#f4ce15] hover:bg-amber-300 text-[#222124] font-semibold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Google Review Langsung</span>
                      </a>
                    </div>
                  </div>

                  {/* Ringkasan Tahun */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center text-xs">
                    {(["all", "2026", "2025", "2024", "2023"] as const).map((yr) => {
                      const countVal =
                        yr === "all"
                          ? reviewStats.total
                          : yr === "2026"
                          ? reviewStats.y2026
                          : yr === "2025"
                          ? reviewStats.y2025
                          : yr === "2024"
                          ? reviewStats.y2024
                          : reviewStats.y2023;
                      return (
                        <button
                          key={yr}
                          onClick={() => setReviewYearFilter(yr)}
                          className={`p-3 rounded-xl border cursor-pointer transition-all ${
                            reviewYearFilter === yr
                              ? "bg-[#f0f2f0] text-[#222124] border-[#f0f2f0]"
                              : "bg-[#222124] border-white/10 hover:border-white/25 text-[#f0f2f0]"
                          }`}
                        >
                          <span className="text-[10px] font-mono block opacity-70">
                            {yr === "all" ? "SEMUA TAHUN" : `TAHUN ${yr}`}
                          </span>
                          <span className="text-base font-medium font-mono">{countVal} Ulasan</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-3.5">
                    {filteredGoogleReviews.map((rev) => (
                      <div key={rev.id} className="border border-white/10 rounded-xl p-4 bg-[#222124]/80">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-white/10">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/30 flex items-center justify-center text-xs">
                              {rev.author.charAt(0)}
                            </div>
                            <div>
                              <span className="font-medium text-xs text-white">{rev.author}</span>
                              <div className="text-[11px] text-[#8b8f8c] font-mono">⭐ 1.0 • {rev.dateStr}</div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/10 text-white">TAHUN {rev.year}</span>
                            <a
                              href={sanitizeExternalHttpUrl(rev.reviewUrl) || "#"}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-white/5 hover:bg-white/15 border border-white/15 text-[#f0f2f0]"
                            >
                              <span>Popout</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </div>
                        <p className="mt-3 text-xs text-[#e4e4ec] italic">&ldquo;{rev.reviewText}&rdquo;</p>
                        {rev.officialReply && (
                          <div className="mt-3 p-3 rounded-lg bg-sky-500/10 border border-sky-400/25 flex flex-col gap-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-mono uppercase text-sky-300">💬 Draf Respons Resmi</span>
                              <button
                                onClick={() => handleCopyReviewReply(rev.id, rev.officialReply || "")}
                                className="text-[10px] font-mono text-sky-300 hover:text-white flex items-center gap-1 cursor-pointer"
                              >
                                {copiedReviewReplyId === rev.id ? <><Check className="w-3 h-3 text-emerald-400" /> Tersalin</> : <><Copy className="w-3 h-3" /> Salin</>}
                              </button>
                            </div>
                            <p className="text-[11px] text-sky-100/90">{rev.officialReply}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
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
                sortedAndFilteredNews.map((item, idx) => {
                  const isHigh = item.sentiment === "negatif" && item.severity === "tinggi";
                  const isMed = item.sentiment === "negatif" && item.severity === "sedang";
                  const isLow = item.sentiment === "negatif" && item.severity === "rendah";
                  const isPos = item.sentiment === "positif";

                  return (
                    <article
                      key={`${item.id}-${idx}`}
                      className={`rounded-xl p-5 transition-all duration-200 border bg-[#29282c]/85 backdrop-blur-md hover:bg-[#2f2e34] ${
                        isHigh
                          ? "border-l-4 border-l-rose-400 border-white/10"
                          : isMed
                          ? "border-l-4 border-l-amber-400 border-white/10"
                          : isLow
                          ? "border-l-4 border-l-yellow-300 border-white/10"
                          : isPos
                          ? "border-l-4 border-l-[#379777] border-white/10"
                          : "border-l-4 border-l-[#8b8f8c] border-white/10"
                      }`}
                    >
                      <div className="flex flex-col md:flex-row items-start justify-between gap-4">
                        <div className="flex-1 space-y-2">
                          <div className="flex items-center flex-wrap gap-2 text-[11px]">
                            <span className="font-medium text-[#f0f2f0]">{item.sourceName}</span>
                            <span className="text-white/20">•</span>
                            <span className="text-[#8b8f8c] font-mono">{item.platform}</span>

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

                            {item.sentiment === "negatif" && (
                              <span className={`px-2 py-0.5 rounded-full font-mono text-[10px] ${
                                isHigh
                                  ? "bg-rose-500/15 text-rose-300 border border-rose-400/35"
                                  : isMed
                                  ? "bg-amber-500/15 text-amber-300 border border-amber-400/35"
                                  : "bg-yellow-500/15 text-yellow-200 border border-yellow-400/35"
                              }`}>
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

                            {item.status === "resolved" && (
                              <span className="px-2 py-0.5 rounded-full font-mono text-[10px] bg-emerald-500/15 text-emerald-300 border border-emerald-400/35">
                                SELESAI
                              </span>
                            )}

                            <span className="text-white/20">•</span>
                            <span className="text-[#8b8f8c] font-mono text-[10px]">{item.publishedAt}</span>
                          </div>

                          <h3 className="text-sm sm:text-base font-medium text-white tracking-tight leading-snug">
                            <a
                              href={sanitizeExternalHttpUrl(item.sourceUrl) || "#"}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline hover:text-[#f4ce15] inline-flex items-center gap-1.5 transition-colors"
                            >
                              {item.title}
                              <ExternalLink className="w-3.5 h-3.5 text-[#8b8f8c] shrink-0" />
                            </a>
                          </h3>

                          <p className="text-xs text-[#b8b8c2] leading-relaxed">
                            {item.summary}
                          </p>

                          {item.followUpNote && (
                            <div className="text-xs bg-[#222124]/80 border border-white/10 rounded-lg p-2.5 text-[#d4d4dc] flex items-start gap-2 mt-2">
                              <span className="font-mono text-[#f4ce15] shrink-0 text-[11px]">Rekomendasi:</span>
                              <span>{item.followUpNote}</span>
                            </div>
                          )}
                        </div>

                        {(item.metrics.likes + item.metrics.shares + item.metrics.comments > 0 || canMutate) && (
                          <div className="flex md:flex-col items-center md:items-end justify-between w-full md:w-auto gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-white/10">
                            {item.metrics.likes + item.metrics.shares + item.metrics.comments > 0 && (
                              <div className="flex items-center gap-3 text-xs font-mono text-[#8b8f8c]">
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
                                    onClick={() => handleSetItemStatus(item.id, "active")}
                                    className="text-xs bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-400/40 px-2.5 py-1 rounded-full transition-colors cursor-pointer flex items-center gap-1"
                                    title="Buka kembali ke Pantauan Aktif"
                                  >
                                    <RotateCcw className="w-3 h-3 text-amber-300" />
                                    <span>Buka Kembali</span>
                                  </button>
                                ) : (
                                  <button
                                    onClick={() => handleSetItemStatus(item.id, "resolved")}
                                    className="text-xs bg-white/8 hover:bg-emerald-500/20 text-[#f0f2f0] border border-white/15 hover:border-emerald-400/40 px-2.5 py-1 rounded-full transition-colors cursor-pointer flex items-center gap-1"
                                    title="Tandai Sudah Ditangani"
                                  >
                                    <Check className="w-3 h-3 text-emerald-400" />
                                    <span>Selesai</span>
                                  </button>
                                )}

                                <button
                                  onClick={() => handleDeleteItem(item.id)}
                                  className="p-1.5 bg-white/5 hover:bg-rose-500/20 text-[#8b8f8c] hover:text-rose-300 border border-white/12 hover:border-rose-400/40 rounded-full transition-colors cursor-pointer"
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
                })
              )}
            </section>
          </main>
      </section>

      {/* MODAL 1: INPUT BERITA MANUAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-lg p-6 shadow-2xl text-[#f0f2f0]">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-sm font-medium flex items-center gap-2">
                  <PlusCircle className="w-4 h-4 text-[#f4ce15]" /> Tambah Berita / Aduan Manual
                </h3>
                <p className="text-xs text-[#8b8f8c] mt-0.5">Input laporan terkait Kantah Tangsel</p>
              </div>
              <button onClick={() => setIsAddModalOpen(false)} className="text-[#8b8f8c] hover:text-white font-mono p-1 cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleAddNews} className="space-y-3.5 mt-4">
              <div>
                <label className="block text-xs text-[#b8b8c2] mb-1">Judul Berita / Topik Aduan *</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Aduan Warga Cirendeu..."
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                />
              </div>

              <div>
                <label className="block text-xs text-[#b8b8c2] mb-1">Ringkasan Masalah</label>
                <textarea
                  rows={3}
                  placeholder="Uraikan ringkasan konteks..."
                  value={formData.summary}
                  onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                  className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Sumber / Akun *</label>
                  <input
                    type="text"
                    required
                    placeholder="Tangsel Pos / Warganet"
                    value={formData.sourceName}
                    onChange={(e) => setFormData({ ...formData, sourceName: e.target.value })}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Kanal Platform</label>
                  <select
                    value={formData.platform}
                    onChange={(e) => {
                      const nextPlatform = e.target.value as PlatformType;
                      const nextScope =
                        nextPlatform === "Portal Berita"
                          ? formData.mediaScope === "sosmed"
                            ? "lokal"
                            : formData.mediaScope
                          : "sosmed";
                      setFormData({ ...formData, platform: nextPlatform, mediaScope: nextScope });
                    }}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
                  >
                    <option value="Portal Berita">Portal Berita Online</option>
                    <option value="Instagram">Instagram</option>
                    <option value="Threads">Threads</option>
                    <option value="YouTube">YouTube</option>
                    <option value="Twitter/X">Twitter/X</option>
                    <option value="TikTok">TikTok</option>
                    <option value="Facebook">Facebook</option>
                    <option value="SP4N Lapor">SP4N LAPOR!</option>
                    <option value="Google Review">Google Review</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-[#b8b8c2] mb-1">Tautan URL Berita / Postingan</label>
                  <input
                    type="text"
                    placeholder="https://... atau tangselpos.id/detail/..."
                    value={formData.sourceUrl}
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      let detectedSource = formData.sourceName;
                      if (!detectedSource && nextUrl.trim()) {
                        try {
                          const host = nextUrl.trim().replace(/^https?:\/\//i, "").split("/")[0].replace(/^www\./i, "");
                          if (host.includes(".")) {
                            detectedSource = host;
                          }
                        } catch {}
                      }
                      setFormData({ ...formData, sourceUrl: nextUrl, sourceName: detectedSource });
                    }}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Tanggal Terbit</label>
                  <input
                    type="date"
                    value={formData.publishedDate}
                    onChange={(e) => setFormData({ ...formData, publishedDate: e.target.value })}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#b8b8c2] mb-1">Lingkup Media</label>
                <select
                  value={formData.mediaScope}
                  onChange={(e) => setFormData({ ...formData, mediaScope: e.target.value as "lokal" | "nasional" | "sosmed" })}
                  className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
                >
                  <option value="lokal">Media Lokal Tangsel / Banten</option>
                  <option value="nasional">Media Nasional</option>
                  <option value="sosmed">Media Sosial / Aduan Publik</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Sentimen</label>
                  <select
                    value={formData.sentiment}
                    onChange={(e) => setFormData({ ...formData, sentiment: e.target.value as SentimentType })}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
                  >
                    <option value="negatif">Negatif</option>
                    <option value="netral">Netral</option>
                    <option value="positif">Positif</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Keparahan</label>
                  <select
                    disabled={formData.sentiment !== "negatif"}
                    value={formData.severity}
                    onChange={(e) => setFormData({ ...formData, severity: e.target.value as SeverityType })}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none disabled:opacity-40"
                  >
                    <option value="tinggi">Tinggi (Atensi Utama)</option>
                    <option value="sedang">Sedang</option>
                    <option value="rendah">Rendah</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Jumlah Like</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.likes}
                    onChange={(e) => setFormData({ ...formData, likes: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Jumlah Share</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.shares}
                    onChange={(e) => setFormData({ ...formData, shares: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#b8b8c2] mb-1">Jumlah Komentar</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.comments}
                    onChange={(e) => setFormData({ ...formData, comments: Math.max(0, Number(e.target.value) || 0) })}
                    className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-[#b8b8c2] mb-1">Rekomendasi Tindak Lanjut Humas</label>
                <input
                  type="text"
                  placeholder="Siapkan rilis pers kronologi..."
                  value={formData.followUpNote}
                  onChange={(e) => setFormData({ ...formData, followUpNote: e.target.value })}
                  className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-3.5 py-1.5 text-xs text-[#8b8f8c] hover:text-white cursor-pointer">
                  Batal
                </button>
                <button type="submit" className="bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] font-medium text-xs px-4 py-1.5 rounded-full transition-colors cursor-pointer">
                  Simpan ke Feed
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: REKAPITULASI LAPORAN PIMPINAN */}
      {isReportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-xl p-6 shadow-2xl text-[#f0f2f0]">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-sm font-medium flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-[#379777]" /> Ringkasan Laporan Pimpinan
                </h3>
                <p className="text-xs text-[#8b8f8c] mt-0.5">Format teks laporan cepat WhatsApp Kepala Kantor</p>
              </div>
              <button onClick={() => setIsReportModalOpen(false)} className="text-[#8b8f8c] hover:text-white font-mono p-1 cursor-pointer">
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#b8b8c2]">Format WhatsApp:</span>
                <button onClick={handleCopyWA} className="flex items-center gap-1 text-[#f4ce15] hover:text-white cursor-pointer font-mono">
                  {copiedWA ? <><Check className="w-3.5 h-3.5 text-emerald-400" /> Tersalin!</> : <><Copy className="w-3.5 h-3.5" /> Salin Teks</>}
                </button>
              </div>
              <textarea
                readOnly
                rows={9}
                value={waBriefText}
                className="w-full bg-[#222124] border border-white/12 rounded-xl p-3.5 text-xs text-[#e4e4ec] font-mono leading-relaxed select-all focus:outline-none"
              />
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 text-xs text-[#d4d4dc] hover:text-white border border-white/15 px-3 py-1.5 rounded-full cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak PDF</span>
                </button>
                <button
                  onClick={handleCopyWA}
                  className="flex items-center gap-1.5 text-xs font-medium bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] px-4 py-1.5 rounded-full cursor-pointer"
                >
                  {copiedWA ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedWA ? "Tersalin!" : "Salin ke WhatsApp"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: KELOLA PORTAL MEDIA LOKAL TANGSEL */}
      {isManageSourcesOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
          <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-md p-6 shadow-2xl text-[#f0f2f0]">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <h3 className="text-sm font-medium flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#f4ce15]" /> Portal Berita Lokal Tangsel
                </h3>
                <p className="text-xs text-[#8b8f8c] mt-0.5">Daftar portal wilayah Tangsel yang dipantau radar</p>
              </div>
              <button onClick={() => setIsManageSourcesOpen(false)} className="text-[#8b8f8c] hover:text-white font-mono p-1 cursor-pointer">
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <form onSubmit={handleAddDomain} className="flex gap-2">
                <input
                  type="text"
                  placeholder="pelitanews.id atau https://..."
                  value={newDomainInput}
                  onChange={(e) => setNewDomainInput(e.target.value)}
                  className="flex-1 bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                />
                <button
                  type="submit"
                  disabled={isCrawling}
                  className="bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] font-medium text-xs px-3.5 py-1.5 rounded-full cursor-pointer disabled:opacity-50"
                >
                  {isCrawling ? "Memindai..." : "Tambah & Pindai"}
                </button>
              </form>
              {crawlMessage && (
                <p className="text-[11px] text-[#379777] font-mono bg-[#379777]/10 border border-[#379777]/30 rounded-lg px-3 py-1.5">
                  {crawlMessage}
                </p>
              )}

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8b8f8c] block">
                  Portal Terdaftar ({customLocalDomains.length} / maks. 100):
                </span>
                {customLocalDomains.map((dom) => (
                  <div key={dom} className="flex items-center justify-between bg-[#222124] border border-white/10 px-3 py-1.5 rounded-lg text-xs">
                    <span className="font-mono text-[#f0f2f0]">{dom}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveDomain(dom)}
                      className="text-[#8b8f8c] hover:text-rose-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-t border-white/10 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setIsManageSourcesOpen(false)}
                  className="bg-white/10 hover:bg-white/20 text-white text-xs px-4 py-1.5 rounded-full cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: GOOGLE REVIEW FULLSCREEN AUDIT MODAL */}
      {isGoogleReviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md">
          <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-4xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden text-[#f0f2f0]">
            <div className="p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#f4ce15]/15 border border-[#f4ce15]/35 text-[#f4ce15]">
                  GOOGLE MAPS REVIEW • RATING ⭐ 1.0
                </span>
                <h3 className="text-base font-medium mt-1">Audit Ulasan Bintang 1 (2023–2026)</h3>
              </div>
              <button
                onClick={() => setIsGoogleReviewModalOpen(false)}
                className="px-3 py-1 rounded-full border border-white/15 hover:bg-white/10 text-xs font-mono cursor-pointer self-start sm:self-auto"
              >
                ✕ Tutup
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
              {filteredGoogleReviews.map((rev) => (
                <div key={rev.id} className="bg-[#222124] border border-white/10 rounded-xl p-4">
                  <div className="flex items-center justify-between pb-2.5 border-b border-white/10 text-xs">
                    <span className="font-medium text-white">{rev.author} • {rev.dateStr}</span>
                    <span className="font-mono text-[#f4ce15]">TAHUN {rev.year}</span>
                  </div>
                  <p className="mt-2.5 text-xs text-[#e4e4ec] italic">&ldquo;{rev.reviewText}&rdquo;</p>
                </div>
              ))}
            </div>

            <div className="p-4 bg-[#222124] border-t border-white/10 flex items-center justify-between text-xs">
              <span className="text-[#8b8f8c] font-mono">{filteredGoogleReviews.length} ulasan</span>
              <a
                href={sanitizeExternalHttpUrl(GOOGLE_MAPS_DIRECT_PLACE_URL) || "#"}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-[#f4ce15] text-[#222124] font-semibold px-4 py-1.5 rounded-full"
              >
                Buka Maps Kantah Tangsel
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
