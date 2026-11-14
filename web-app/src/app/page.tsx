"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import ModuleLauncherModal from "@/components/ModuleLauncherModal";
import StardustCursor from "@/components/StardustCursor";
import {
  AlertTriangle,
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
  Sparkles,
  ArrowUpRight,
  ArrowLeft,
  ChevronRight,
  SlidersHorizontal,
  Star
} from "lucide-react";
import {
  NewsItem,
  INITIAL_NEWS_DATA,
  SentimentType,
  SeverityType,
  PlatformType,
  GOOGLE_REVIEWS_BINTANG_SATU,
  GOOGLE_MAPS_DIRECT_PLACE_URL
} from "@/types/news";

const IngrassiaParticleUniverse = dynamic(
  () => import("@/components/IngrassiaParticleUniverse"),
  { ssr: false }
);

const AmbientParticleBackdrop = dynamic(
  () => import("@/components/AmbientParticleBackdrop"),
  { ssr: false }
);

export default function Home() {
  // Navigation State: 'hero' (Single-Screen Monochrome Particle Intro) vs 'radar' (Portal Berita Command Center)
  const [currentView, setCurrentView] = useState<"hero" | "radar">("hero");

  // Scroll (locked at 0 on single-viewport intro) & Preloader Refs for 120fps WebGL Shader Uniforms
  const scrollProgressRef = useRef(0);
  const introProgressRef = useRef(0);
  const [introPct, setIntroPct] = useState(0);
  const [introDone, setIntroDone] = useState(false);

  // Data & Operational Workspace State
  const [newsList, setNewsList] = useState<NewsItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [sentimentFilter, setSentimentFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [scopeFilter, setScopeFilter] = useState<string>("all");
  const [selectedBentoCategory, setSelectedBentoCategory] = useState<string | null>("closed");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isManageSourcesOpen, setIsManageSourcesOpen] = useState(false);
  const [isGoogleReviewModalOpen, setIsGoogleReviewModalOpen] = useState(false);
  const [isModuleLauncherOpen, setIsModuleLauncherOpen] = useState(false);
  const [reviewYearFilter, setReviewYearFilter] = useState<"all" | "2026" | "2025" | "2024" | "2023">("all");
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState<string>("all");
  const [copiedReviewReplyId, setCopiedReviewReplyId] = useState<string | null>(null);
  const [customLocalDomains, setCustomLocalDomains] = useState<string[]>([
    "tangselpos.id",
    "tangerangnews.com",
    "palapanews.com",
    "kabar6.com",
    "detakbanten.com"
  ]);
  const [newDomainInput, setNewDomainInput] = useState("");
  const [copiedWA, setCopiedWA] = useState(false);
  const [currentTime, setCurrentTime] = useState("");
  const [todayString, setTodayString] = useState("");
  const [isCrawling, setIsCrawling] = useState(false);
  const [crawlMessage, setCrawlMessage] = useState("");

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
    likes: 0,
    shares: 0,
    comments: 0,
    followUpNote: ""
  });

  // Check URL param (?view=radar) cleanly on mount
  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "radar") {
      queueMicrotask(() => {
        if (!active) return;
        setCurrentView("radar");
        introProgressRef.current = 1;
        setIntroPct(100);
        setIntroDone(true);
      });
    }
    return () => {
      active = false;
    };
  }, []);

  // Signature WebGL Preloader Intro Condensation (000 -> 100)
  useEffect(() => {
    if (currentView !== "hero") return;
    if (introDone) return;

    const alreadyVisited = sessionStorage.getItem("kantah_intro_seen") === "1";
    const duration = alreadyVisited ? 420 : 1050;
    const t0 = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const raw = Math.min(1, (now - t0) / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - raw, 3);
      introProgressRef.current = eased;
      setIntroPct(Math.round(eased * 100));

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        sessionStorage.setItem("kantah_intro_seen", "1");
        setTimeout(() => setIntroDone(true), 160);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [currentView, introDone]);

  // Keep WebGL progress locked at 0 on single-viewport intro
  useEffect(() => {
    scrollProgressRef.current = 0;
  }, [currentView]);

  // Load Initial Data with localStorage fallback
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      const savedSources = localStorage.getItem("kantah_tangsel_local_sources");
      if (savedSources) {
        try {
          setCustomLocalDomains(JSON.parse(savedSources));
        } catch {
          // default
        }
      }

      const saved = localStorage.getItem("kantah_tangsel_news_feed_v7");
      if (saved) {
        try {
          const parsed: NewsItem[] = JSON.parse(saved);
          const minDate = new Date("2026-01-01T00:00:00Z");
          const filtered = parsed.filter((item) => {
            if (item.sourceUrl.includes("google.com/search") || item.sourceUrl.includes("youtube.com/results")) {
              return false;
            }
            try {
              const d = new Date(item.publishedAt.replace(" ", "T"));
              return isNaN(d.getTime()) || d >= minDate;
            } catch {
              return true;
            }
          });
          setNewsList(filtered.length > 0 ? filtered : INITIAL_NEWS_DATA);
        } catch {
          setNewsList(INITIAL_NEWS_DATA);
        }
      } else {
        setNewsList(INITIAL_NEWS_DATA);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Save to LocalStorage on update
  useEffect(() => {
    if (newsList.length > 0) {
      localStorage.setItem("kantah_tangsel_news_feed_v7", JSON.stringify(newsList));
    }
  }, [newsList]);

  // Live Clock & Date
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTodayString(
        now.toLocaleDateString("id-ID", {
          day: "numeric",
          month: "long",
          year: "numeric"
        })
      );
      setCurrentTime(
        now.toLocaleDateString("id-ID", {
          weekday: "short",
          day: "numeric",
          month: "short",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit"
        }) + " WIB"
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleOpenRadar = () => {
    setCurrentView("radar");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleReturnHero = () => {
    setCurrentView("hero");
    window.history.replaceState(null, "", "/");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const parseDateToMs = (dateStr: string): number => {
    if (!dateStr) return 0;
    const clean = dateStr.trim().replace(" ", "T");
    const parsed = Date.parse(clean);
    return isNaN(parsed) ? 0 : parsed;
  };

  const sortedAndFilteredNews = useMemo(() => {
    return [...newsList]
      .filter((item) => item.status === "active")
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
  }, [newsList, searchTerm, sentimentFilter, severityFilter, scopeFilter, selectedBentoCategory]);

  const highPriorityItems = useMemo(() => {
    return newsList.filter(
      (item) =>
        item.status === "active" &&
        item.sentiment === "negatif" &&
        item.severity === "tinggi"
    );
  }, [newsList]);

  const stats = useMemo(() => {
    const active = newsList.filter((n) => n.status === "active");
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
    const countLokal = active.filter((n) => n.mediaScope === "lokal" || (n.platform === "Portal Berita" && n.sourceName.toLowerCase().includes("tangsel"))).length;
    const countNasional = active.filter((n) => n.mediaScope === "nasional").length;
    return { activeCount: active.length, negHigh, negMed, negLow, totalNegatif, totalPositif, totalNetral, totalEngagement, countLokal, countNasional };
  }, [newsList]);

  const handleMarkResolved = (id: string) => {
    setNewsList((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: "resolved" as const } : item
      )
    );
  };

  const handleDeleteItem = (id: string) => {
    if (confirm("Hapus isu ini dari monitoring?")) {
      setNewsList((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const handleResetData = () => {
    if (confirm("Reset ulang data pantauan ke standar awal 2026?")) {
      setNewsList(INITIAL_NEWS_DATA);
      localStorage.removeItem("kantah_tangsel_news_feed");
      localStorage.removeItem("kantah_tangsel_news_feed_v2");
      localStorage.removeItem("kantah_tangsel_news_feed_v4");
      localStorage.removeItem("kantah_tangsel_news_feed_v5");
      localStorage.removeItem("kantah_tangsel_news_feed_v6");
      localStorage.removeItem("kantah_tangsel_news_feed_v7");
    }
  };

  const handleFetchLiveNews = async () => {
    try {
      setIsCrawling(true);
      setCrawlMessage("Menyaring berita radar nasional & lokal Tangsel...");
      const res = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customLocalDomains })
      });
      const json = await res.json();
      if (json.success && Array.isArray(json.data) && json.data.length > 0) {
        setNewsList((prev) => {
          const existingUrls = new Set(prev.map((n) => n.sourceUrl.trim().toLowerCase()));
          const existingIds = new Set(prev.map((n) => n.id));
          const newUnique = json.data.filter((item: NewsItem) => {
            const normalizedUrl = item.sourceUrl.trim().toLowerCase();
            return !existingUrls.has(normalizedUrl) && !existingIds.has(item.id);
          });
          setCrawlMessage(`Sinkronisasi selesai: ${newUnique.length} berita baru berhasil dipetakan.`);
          setTimeout(() => setCrawlMessage(""), 4000);
          const merged = [...newUnique, ...prev];
          merged.sort((a, b) => parseDateToMs(b.publishedAt) - parseDateToMs(a.publishedAt));
          return merged;
        });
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

  const handleAddDomain = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDomainInput.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "").toLowerCase();
    if (!cleaned) return;
    if (customLocalDomains.includes(cleaned)) {
      alert("Domain portal berita ini sudah terdaftar!");
      return;
    }
    const updated = [...customLocalDomains, cleaned];
    setCustomLocalDomains(updated);
    localStorage.setItem("kantah_tangsel_local_sources", JSON.stringify(updated));
    setNewDomainInput("");
  };

  const handleRemoveDomain = (domain: string) => {
    const updated = customLocalDomains.filter((d) => d !== domain);
    setCustomLocalDomains(updated);
    localStorage.setItem("kantah_tangsel_local_sources", JSON.stringify(updated));
  };

  const handleAddNews = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.sourceName) {
      alert("Harap lengkapi Judul dan Sumber Berita.");
      return;
    }

    const newItem: NewsItem = {
      id: `manual-${Date.now()}`,
      title: formData.title,
      summary: formData.summary || formData.title,
      sourceName: formData.sourceName,
      sourceUrl: formData.sourceUrl || "https://kantahtangsel.atrbpn.go.id",
      platform: formData.platform,
      mediaScope: formData.mediaScope,
      sentiment: formData.sentiment,
      severity: formData.sentiment === "negatif" ? formData.severity : "none",
      publishedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      detectedAt: new Date().toISOString().replace("T", " ").substring(0, 16),
      metrics: {
        likes: Number(formData.likes) || 0,
        shares: Number(formData.shares) || 0,
        comments: Number(formData.comments) || 0
      },
      status: "active",
      followUpNote: formData.followUpNote
    };

    setNewsList((prev) => [newItem, ...prev]);
    setIsAddModalOpen(false);
    setFormData({
      title: "",
      summary: "",
      sourceName: "",
      sourceUrl: "",
      platform: "Portal Berita",
      mediaScope: "lokal",
      sentiment: "negatif",
      severity: "tinggi",
      likes: 0,
      shares: 0,
      comments: 0,
      followUpNote: ""
    });
  };

  const waBriefText = useMemo(() => {
    const today = todayString || "Hari Ini";
    let text = `*LAPORAN MONITORING SITUASI MEDIA & SENTIMEN PUBLIK*\n`;
    text += `*Kantor Pertanahan Kota Tangerang Selatan*\n`;
    text += `Tanggal: ${today}\n\n`;
    text += `*RINGKASAN EKSEKUTIF:*\n`;
    text += `• Total Isu Aktif: ${stats.activeCount} (Lokal: ${stats.countLokal} | Nasional: ${stats.countNasional})\n`;
    text += `• Isu Perhatian (Negatif): ${stats.totalNegatif} (Tinggi: ${stats.negHigh}, Sedang: ${stats.negMed}, Rendah: ${stats.negLow})\n`;
    text += `• Capaian & Apresiasi (Positif): ${stats.totalPositif}\n`;
    text += `• Publikasi & Agenda (Netral): ${stats.totalNetral}\n\n`;

    if (highPriorityItems.length > 0) {
      text += `🚨 *ATENSI KHUSUS / TINDAK LANJUT SEGERA:*\n`;
      highPriorityItems.forEach((item, idx) => {
        text += `${idx + 1}. *${item.title}*\n`;
        text += `   - Sumber: ${item.sourceName} (${item.platform})\n`;
        text += `   - Interaksi: ${item.metrics.likes.toLocaleString()} Like | ${item.metrics.comments.toLocaleString()} Komentar\n`;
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
  }, [stats, highPriorityItems, todayString]);

  const handleCopyWA = () => {
    navigator.clipboard.writeText(waBriefText);
    setCopiedWA(true);
    setTimeout(() => setCopiedWA(false), 2500);
  };

  const handleExportCSV = () => {
    const headers = ["ID", "Judul", "Sumber", "Platform", "Lingkup", "Sentimen", "Tingkat Keparahan", "Likes", "Shares", "Comments", "Waktu Publikasi", "Rekomendasi"];
    const rows = newsList.map((n) => [
      `"${n.id}"`,
      `"${n.title.replace(/"/g, '""')}"`,
      `"${n.sourceName}"`,
      `"${n.platform}"`,
      `"${n.mediaScope || "lokal"}"`,
      `"${n.sentiment}"`,
      `"${n.severity}"`,
      n.metrics.likes,
      n.metrics.shares,
      n.metrics.comments,
      `"${n.publishedAt}"`,
      `"${(n.followUpNote || "").replace(/"/g, '""')}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Rekap_Media_Kantah_Tangsel_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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

      {currentView === "hero" ? (
        /* =====================================================================
           1. HALAMAN UTAMA INTRO (SINGLE-VIEWPORT 100vh TANPA SCROLL • MONOCHROME)
           ===================================================================== */
        <div className="relative h-screen w-full overflow-hidden bg-[#222124] text-[#f0f2f0]">
          {/* Preloader Overlay with Numerical Counter (000 -> 100) */}
          {!introDone && (
            <div
              className={`fixed inset-0 z-[80] bg-[#222124] flex flex-col items-center justify-center transition-opacity duration-700 ${
                introPct >= 100 ? "opacity-0 pointer-events-none" : "opacity-100"
              }`}
            >
              <div className="flex flex-col items-center gap-3">
                <span className="font-mono text-4xl sm:text-5xl font-light tracking-tight text-[#f0f2f0]">
                  {String(introPct).padStart(3, "0")}
                </span>
                <div className="w-32 h-px bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#f0f2f0] transition-all duration-75"
                    style={{ width: `${introPct}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] tracking-[0.25em] uppercase text-[#8b8f8c]">
                  KANTAH TANGSEL • HUMAS RADAR
                </span>
              </div>
            </div>
          )}

          {/* Persistent Full-Screen WebGL 22,000-Particle Monochrome Emblem Engine */}
          <IngrassiaParticleUniverse
            scrollProgressRef={scrollProgressRef}
            introProgressRef={introProgressRef}
            isLauncherOpen={isModuleLauncherOpen}
          />

          {/* Top Fixed Minimal Hairline Header */}
          <header className="fixed top-0 inset-x-0 z-40 px-6 sm:px-10 md:px-14 py-6 flex items-center justify-between gap-4 pointer-events-none">
            <button
              type="button"
              onClick={() => setIsModuleLauncherOpen(true)}
              className="pointer-events-auto group flex items-center gap-3 cursor-pointer text-left shrink-0"
              title="Buka Bubble Menu Partikel"
            >
              <div className="relative w-8 h-8 rounded-full border border-white/15 bg-white/5 overflow-hidden group-hover:border-white/60 transition-colors shrink-0">
                <Image
                  src="/logo-atrbpn.png"
                  alt="ATR/BPN"
                  fill
                  className="object-contain p-0.5"
                  priority
                />
              </div>
              <div className="hidden sm:flex flex-col">
                <span className="text-[11px] font-medium tracking-[0.18em] uppercase text-[#f0f2f0] group-hover:text-white transition-colors whitespace-nowrap">
                  KANTAH TANGSEL
                </span>
                <span className="hidden xl:block text-[10px] font-mono text-[#8b8f8c] whitespace-nowrap">
                  ATR / BPN REPUBLIK INDONESIA
                </span>
              </div>
            </button>

            <nav className="pointer-events-auto flex items-center gap-4 sm:gap-6 lg:gap-8 shrink-0">
              <button
                type="button"
                onClick={handleOpenRadar}
                className="text-[11px] font-mono tracking-[0.14em] uppercase text-[#8b8f8c] hover:text-[#f0f2f0] transition-colors cursor-pointer whitespace-nowrap"
              >
                Portal Media
              </button>
              <Link
                href="/socmed"
                className="text-[11px] font-mono tracking-[0.14em] uppercase text-[#8b8f8c] hover:text-[#f0f2f0] transition-colors whitespace-nowrap"
              >
                Social Media
              </Link>
              <Link
                href="/google-review"
                className="hidden sm:inline-block text-[11px] font-mono tracking-[0.14em] uppercase text-[#8b8f8c] hover:text-[#f0f2f0] transition-colors whitespace-nowrap"
              >
                Google Review
              </Link>
              <button
                type="button"
                onClick={() => setIsModuleLauncherOpen(true)}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono tracking-[0.14em] uppercase px-3.5 py-1.5 rounded-full border border-white/20 bg-white/5 hover:bg-[#f0f2f0] hover:text-[#222124] text-[#f0f2f0] transition-all cursor-pointer backdrop-blur-md whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3 text-[#f0f2f0]" />
                <span>Masuk</span>
              </button>
            </nav>
          </header>

          {/* HERO SINGLE SCREEN (Logo Particle Bust + Flanked Minimal Editorial Identity) */}
          <section
            id="hero-top"
            className="relative z-20 h-screen w-full flex flex-col justify-between px-6 sm:px-12 md:px-16 py-20 select-none"
          >
            <div />

            {/* Flanked Typography Row (Exactly aligned left & right of center 3D Sculpture) */}
            <div
              className={`w-full max-w-[92vw] mx-auto flex flex-col md:flex-row items-center justify-between gap-6 transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                !isModuleLauncherOpen && introDone
                  ? "opacity-100 blur-0 translate-y-0"
                  : "opacity-0 blur-[10px] translate-y-3 pointer-events-none"
              }`}
            >
              <div className="text-center md:text-left shrink-0">
                <h1 className="text-base sm:text-lg md:text-xl font-medium tracking-[0.04em] uppercase text-[#f0f2f0] md:whitespace-nowrap">
                  Command Center
                </h1>
                <p className="text-xs font-mono text-[#8b8f8c] mt-1 tracking-wider whitespace-nowrap">
                  HUMAS KANTAH TANGSEL
                </p>
              </div>

              {/* Center Interactive Hitbox over the 3D Emblem Particle Sculpture */}
              <button
                type="button"
                onClick={() => setIsModuleLauncherOpen(true)}
                aria-label="Klik logo partikel untuk memilih modul Command Center"
                className="relative w-52 h-52 sm:w-64 sm:h-64 rounded-full cursor-pointer focus:outline-none group flex items-end justify-center pb-1"
              >
                <span className="opacity-75 group-hover:opacity-100 transition-all duration-500 text-[10px] font-mono tracking-[0.22em] uppercase px-3.5 py-1.5 rounded-full border border-white/15 bg-[#222124]/75 backdrop-blur-md text-[#f0f2f0] group-hover:border-white/60 whitespace-nowrap">
                  Klik Emblem • Pilih Modul
                </span>
              </button>

              <div className="text-center md:text-right shrink-0">
                <p className="text-base sm:text-lg md:text-xl font-normal tracking-tight text-[#f0f2f0] md:whitespace-nowrap">
                  Media &amp; Sentiment Radar
                </p>
                <p className="text-xs font-mono text-[#8b8f8c] mt-1 tracking-wider whitespace-nowrap">
                  {todayString || (currentTime ? "LIVE RADAR" : "LIVE 2026")} • WIB
                </p>
              </div>
            </div>

            {/* Bottom Signature Strip (No scroll prompt on intro) */}
            <div
              className={`flex items-center justify-between text-[10px] font-mono tracking-[0.2em] uppercase text-[#8b8f8c] transition-opacity duration-700 ${
                introDone && !isModuleLauncherOpen ? "opacity-100" : "opacity-0"
              }`}
            >
              <span>TANGERANG SELATAN, BANTEN</span>
              <span className="flex items-center gap-2 text-[#f0f2f0]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#f0f2f0] animate-pulse" />
                SYSTEM READY • © 2026
              </span>
              <span className="hidden sm:inline">{stats.activeCount} ISU TERPANTAU</span>
            </div>
          </section>
        </div>
      ) : (
        /* =====================================================================
           2. HALAMAN OPERASIONAL PORTAL MEDIA / RADAR (DARK MATTE CHARCOAL #222124)
           ===================================================================== */
        <section className="relative min-h-screen bg-[#222124] text-[#f0f2f0] font-sans">
          <AmbientParticleBackdrop />

          {/* STICKY MINIMAL DARK HEADER */}
          <header className="border-b border-white/10 bg-[#222124]/85 backdrop-blur-xl sticky top-0 z-40">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={handleReturnHero}
                  title="Kembali ke Tampilan Utama Ingrassia Particle"
                  className="p-2 rounded-full border border-white/15 hover:border-white/40 bg-white/5 text-[#f0f2f0] hover:bg-white/15 transition-all cursor-pointer flex items-center gap-1.5 text-xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline font-mono text-[11px]">OVERVIEW</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsModuleLauncherOpen(true)}
                  title="Pilih Modul Command Center"
                  className="relative w-8 h-8 rounded-full overflow-hidden border border-white/20 shrink-0 bg-white/5 p-0.5 cursor-pointer hover:border-[#f4ce15]/70 transition-colors"
                >
                  <Image
                    src="/logo-badge-only.png"
                    alt="Logo Mini"
                    fill
                    className="object-contain"
                  />
                </button>

                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono tracking-[0.2em] uppercase text-[#8b8f8c]">
                      ATR / BPN TANGSEL
                    </span>
                    <span className="text-[10px] text-[#379777] font-mono flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#379777] animate-pulse" /> LIVE RADAR
                    </span>
                  </div>
                  <h2 className="text-sm font-medium tracking-tight text-[#f0f2f0]">
                    Command Center Pantauan Isu &amp; Sentimen Media
                  </h2>
                </div>
              </div>

              {/* Action Toolbar */}
              <div className="flex items-center flex-wrap gap-2 text-xs">
                <div className="hidden lg:flex items-center gap-1.5 text-[#a6a6b0] px-2.5 py-1 rounded-full font-mono text-[11px] bg-white/5 border border-white/10">
                  <Clock className="w-3.5 h-3.5 text-[#8b8f8c]" />
                  <span>{currentTime || "Sinkronisasi..."}</span>
                </div>

                <Link
                  href="/socmed"
                  className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5 text-fuchsia-300" />
                  <span className="hidden sm:inline">Social Media</span>
                </Link>

                <Link
                  href="/google-review"
                  className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors"
                >
                  <Star className="w-3.5 h-3.5 text-[#f4ce15]" />
                  <span className="hidden sm:inline">Google Review</span>
                </Link>

                <button
                  onClick={() => setIsManageSourcesOpen(true)}
                  className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                  title="Kelola portal berita lokal Tangsel"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#8b8f8c]" />
                  <span>Portal ({customLocalDomains.length})</span>
                </button>

                <button
                  onClick={handleFetchLiveNews}
                  disabled={isCrawling}
                  className="flex items-center gap-1.5 font-medium bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] px-3.5 py-1.5 rounded-full transition-colors cursor-pointer disabled:opacity-50"
                  title="Perbarui data pantauan berita"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isCrawling ? "animate-spin" : ""}`} />
                  <span>{isCrawling ? "Scanning..." : "Update Radar"}</span>
                </button>

                <button
                  onClick={() => setIsAddModalOpen(true)}
                  className="flex items-center gap-1.5 font-medium bg-white/5 hover:bg-white/12 text-[#f0f2f0] border border-white/12 px-3 py-1.5 rounded-full transition-colors cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5 text-[#8b8f8c]" />
                  <span>Manual</span>
                </button>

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

                <button
                  onClick={handleResetData}
                  title="Reset Data ke Sampel 2026"
                  className="p-1.5 bg-white/5 hover:bg-white/12 border border-white/12 text-[#a6a6b0] hover:text-white rounded-full transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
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
                      <AlertTriangle className="w-3.5 h-3.5" /> Sedang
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
                      href={GOOGLE_MAPS_DIRECT_PLACE_URL}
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
                    onClick={() => setSelectedBentoCategory("neg-high")}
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
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full bg-[#222124] border border-white/12 rounded-lg pl-8 pr-3 py-1.5 text-xs text-[#f0f2f0] placeholder:text-[#71717a] focus:outline-none focus:border-white/40 transition-colors"
                />
              </div>

              <div className="flex items-center flex-wrap gap-2 w-full md:w-auto text-xs">
                <div className="flex items-center gap-0.5 bg-[#222124] p-0.5 rounded-lg border border-white/10">
                  <span className="text-[10px] text-[#8b8f8c] font-mono uppercase px-2">Kanal:</span>
                  {(["all", "lokal", "nasional", "sosmed"] as const).map((sc) => (
                    <button
                      key={sc}
                      onClick={() => setScopeFilter(sc)}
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
                      onClick={() => setSentimentFilter(s)}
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
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="bg-[#222124] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-[#f0f2f0] focus:outline-none cursor-pointer"
                  aria-label="Filter Tingkat Keparahan"
                >
                  <option value="all">Semua Atensi</option>
                  <option value="tinggi">Atensi Tinggi</option>
                  <option value="sedang">Sedang</option>
                  <option value="rendah">Rendah</option>
                </select>
              </div>
            </section>

            {/* 4. NEWS FEED LIST / GOOGLE REVIEW INLINE PANEL */}
            <section className="space-y-3.5">
              <div className="flex items-center justify-between text-xs text-[#8b8f8c] px-1">
                <span className="font-medium text-[#d4d4dc] flex items-center gap-1.5">
                  <Radio className="w-3 h-3 text-[#379777]" />
                  {selectedBentoCategory === "google-reviews"
                    ? `Audit Ulasan Bintang 1 Google Maps (${filteredGoogleReviews.length} ulasan)`
                    : `Daftar Pantauan ${selectedBentoCategory === "closed" ? "(Tertutup)" : `(${sortedAndFilteredNews.length} artikel)`}`}
                </span>
                <span className="text-[11px] font-mono">
                  {selectedBentoCategory === "closed"
                    ? "Pilih kategori di atas untuk menampilkan feed"
                    : selectedBentoCategory === "google-reviews"
                    ? "Tahun: 2026 s/d 2023"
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
                        href={GOOGLE_MAPS_DIRECT_PLACE_URL}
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
                              href={rev.reviewUrl}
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
              ) : sortedAndFilteredNews.length === 0 ? (
                <div className="p-12 text-center rounded-xl border border-white/10 bg-[#29282c]/70">
                  <CheckCircle2 className="w-8 h-8 text-[#8b8f8c] mx-auto mb-2" />
                  <h3 className="text-sm font-medium text-[#f0f2f0]">Tidak ada artikel yang cocok</h3>
                  <p className="text-xs text-[#8b8f8c] mt-1">Coba sesuaikan kata kunci pencarian atau saringan sentimen.</p>
                </div>
              ) : (
                sortedAndFilteredNews.map((item, idx) => {
                  const isHigh = item.sentiment === "negatif" && item.severity === "tinggi";
                  const isMed = item.sentiment === "negatif" && item.severity === "sedang";
                  const isPos = item.sentiment === "positif";

                  return (
                    <article
                      key={`${item.id}-${idx}`}
                      className={`rounded-xl p-5 transition-all duration-200 border bg-[#29282c]/85 backdrop-blur-md hover:bg-[#2f2e34] ${
                        isHigh
                          ? "border-l-4 border-l-rose-400 border-white/10"
                          : isMed
                          ? "border-l-4 border-l-amber-400 border-white/10"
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
                                isHigh ? "bg-rose-500/15 text-rose-300 border border-rose-400/35" : "bg-amber-500/15 text-amber-300 border border-amber-400/35"
                              }`}>
                                {isHigh ? "Perhatian Tinggi" : "Perhatian Sedang"}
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

                            <span className="text-white/20">•</span>
                            <span className="text-[#8b8f8c] font-mono text-[10px]">{item.publishedAt}</span>
                          </div>

                          <h3 className="text-sm sm:text-base font-medium text-white tracking-tight leading-snug">
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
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

                        <div className="flex md:flex-col items-center md:items-end justify-between w-full md:w-auto gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-white/10">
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

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleMarkResolved(item.id)}
                              className="text-xs bg-white/8 hover:bg-emerald-500/20 text-[#f0f2f0] border border-white/15 hover:border-emerald-400/40 px-2.5 py-1 rounded-full transition-colors cursor-pointer flex items-center gap-1"
                              title="Tandai Sudah Ditangani"
                            >
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span>Selesai</span>
                            </button>

                            <button
                              onClick={() => handleDeleteItem(item.id)}
                              className="p-1.5 bg-white/5 hover:bg-rose-500/20 text-[#8b8f8c] hover:text-rose-300 border border-white/12 hover:border-rose-400/40 rounded-full transition-colors cursor-pointer"
                              title="Hapus"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </main>
        </section>
      )}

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
                    onChange={(e) => setFormData({ ...formData, platform: e.target.value as PlatformType })}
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
                  placeholder="satelitnews.com"
                  value={newDomainInput}
                  onChange={(e) => setNewDomainInput(e.target.value)}
                  className="flex-1 bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
                />
                <button type="submit" className="bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] font-medium text-xs px-3.5 py-1.5 rounded-full cursor-pointer">
                  Tambah
                </button>
              </form>

              <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#8b8f8c] block">
                  Portal Terdaftar ({customLocalDomains.length}):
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
                href={GOOGLE_MAPS_DIRECT_PLACE_URL}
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

      {/* WEBGL 3,600-PARTICLE CURL-NOISE 3-TAB LAUNCHER */}
      <ModuleLauncherModal
        open={isModuleLauncherOpen}
        onClose={() => setIsModuleLauncherOpen(false)}
        onSelectPortalMedia={() => {
          setIsModuleLauncherOpen(false);
          handleOpenRadar();
        }}
      />
    </div>
  );
}
