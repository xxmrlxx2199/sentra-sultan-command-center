"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  MessageCircle,
  PlusCircle,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import type { InstagramPostItem } from "@/app/api/instagram/route";
import type { LiveChannelState } from "@/app/api/social-other/route";
import type {
  OtherSocialPlatform,
  TrackedSentiment,
  TrackedSocialPost,
} from "@/lib/social-storage";

interface OtherSocialChannelsPanelProps {
  facebook: LiveChannelState | null;
  threads: LiveChannelState | null;
  igPosts?: InstagramPostItem[];
  trackedPosts: TrackedSocialPost[];
  loading: boolean;
  error: string;
  userRole: "admin" | "operator" | "viewer" | null;
  serverlessEnvironment: boolean;
  onRefresh: () => void;
  onTrackedPostsChange: (items: TrackedSocialPost[]) => void;
}

const PLATFORM_META: Record<
  OtherSocialPlatform,
  { label: string; badgeClass: string; profileUrl: string; handle: string }
> = {
  facebook: {
    label: "Facebook",
    badgeClass: "bg-blue-500/15 text-blue-300 border-blue-400/35",
    profileUrl: "https://www.facebook.com/",
    handle: "Kantor Pertanahan Tangsel",
  },
  threads: {
    label: "Threads",
    badgeClass: "bg-white/12 text-white border-white/30",
    profileUrl: "https://www.threads.net/@kantahtangsel",
    handle: "@kantahtangsel",
  },
  tiktok: {
    label: "TikTok",
    badgeClass: "bg-cyan-500/15 text-cyan-300 border-cyan-400/35",
    profileUrl: "https://www.tiktok.com/@kantahtangsel",
    handle: "@kantahtangsel",
  },
  twitter: {
    label: "X / Twitter",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/35",
    profileUrl: "https://x.com/kantahtangsel",
    handle: "@kantahtangsel",
  },
};

export default function OtherSocialChannelsPanel({
  facebook,
  threads,
  igPosts = [],
  trackedPosts,
  loading,
  error,
  userRole,
  serverlessEnvironment,
  onRefresh,
  onTrackedPostsChange,
}: OtherSocialChannelsPanelProps) {
  const isAdmin = userRole === "admin";
  const canMutate = userRole === "admin" || userRole === "operator";

  const [platformFilter, setPlatformFilter] = useState<"all" | OtherSocialPlatform>("all");
  const [openConfigTarget, setOpenConfigTarget] = useState<"facebook" | "threads" | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showFbPublisher, setShowFbPublisher] = useState(false);

  // FB Page Mirror & Publish State
  const [fbPubMessage, setFbPubMessage] = useState("");
  const [fbPubImageUrl, setFbPubImageUrl] = useState("");
  const [fbPubLinkUrl, setFbPubLinkUrl] = useState("");
  const [fbPubBusy, setFbPubBusy] = useState(false);
  const [fbPubFeedback, setFbPubFeedback] = useState<{
    type: "ok" | "err";
    text: string;
    url?: string;
  } | null>(null);

  // Admin Token Inputs (Threads / FB Page)
  const [threadsTokenInput, setThreadsTokenInput] = useState("");
  const [showThreadsToken, setShowThreadsToken] = useState(false);
  const [fbTokenInput, setFbTokenInput] = useState("");
  const [fbPageIdInput, setFbPageIdInput] = useState("");
  const [fbProfileUrlInput, setFbProfileUrlInput] = useState("");
  const [showFbToken, setShowFbToken] = useState(false);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenFeedback, setTokenFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Add Tracked Post Form
  const [urlInput, setUrlInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [captionInput, setCaptionInput] = useState("");
  const [authorInput, setAuthorInput] = useState("");
  const [handleInput, setHandleInput] = useState("");
  const [viewsInput, setViewsInput] = useState("");
  const [likesInput, setLikesInput] = useState("");
  const [commentsInput, setCommentsInput] = useState("");
  const [sentimentInput, setSentimentInput] = useState<TrackedSentiment>("Netral");
  const [noteInput, setNoteInput] = useState("");
  const [oembedBusy, setOembedBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const trackedCounts = useMemo(() => {
    return {
      all: trackedPosts.length,
      facebook: trackedPosts.filter((p) => p.platform === "facebook").length,
      threads: trackedPosts.filter((p) => p.platform === "threads").length,
      tiktok: trackedPosts.filter((p) => p.platform === "tiktok").length,
      twitter: trackedPosts.filter((p) => p.platform === "twitter").length,
    };
  }, [trackedPosts]);

  const filteredTracked = useMemo(() => {
    if (platformFilter === "all") return trackedPosts;
    return trackedPosts.filter((p) => p.platform === platformFilter);
  }, [trackedPosts, platformFilter]);

  const handlePreviewOembed = async () => {
    if (!urlInput.trim() || oembedBusy) return;
    setOembedBusy(true);
    setFormFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview_oembed", url: urlInput.trim() }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        platform?: OtherSocialPlatform;
        oembedLoaded?: boolean;
        preview?: {
          title?: string;
          caption?: string;
          authorName?: string;
          authorHandle?: string;
        };
      };
      if (!res.ok || !json.success) {
        setFormFeedback({
          type: "err",
          text: json.error || "Gagal membaca tautan media sosial.",
        });
        return;
      }
      if (json.oembedLoaded && json.preview) {
        if (json.preview.title && !titleInput.trim()) setTitleInput(json.preview.title);
        if (json.preview.caption && !captionInput.trim()) setCaptionInput(json.preview.caption);
        if (json.preview.authorName && !authorInput.trim()) setAuthorInput(json.preview.authorName);
        if (json.preview.authorHandle && !handleInput.trim()) setHandleInput(json.preview.authorHandle);
        setFormFeedback({
          type: "ok",
          text: `Metadata ${json.platform?.toUpperCase()} berhasil diambil otomatis via oEmbed.`,
        });
      } else {
        if (json.preview?.authorName && !authorInput.trim()) {
          setAuthorInput(json.preview.authorName);
        }
        if (json.preview?.authorHandle && !handleInput.trim()) {
          setHandleInput(json.preview.authorHandle);
        }
        setFormFeedback({
          type: "ok",
          text: `Link ${json.platform?.toUpperCase()} valid (oEmbed minimal — lengkapi judul/ringkasan lalu simpan).`,
        });
      }
    } catch {
      setFormFeedback({ type: "err", text: "Gagal menghubungi endpoint /api/social-other." });
    } finally {
      setOembedBusy(false);
    }
  };

  const handleAddTracked = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || saveBusy || !canMutate) return;
    setSaveBusy(true);
    setFormFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_tracked",
          url: urlInput.trim(),
          title: titleInput.trim(),
          caption: captionInput.trim(),
          authorName: authorInput.trim(),
          authorHandle: handleInput.trim(),
          views: Number(viewsInput || 0),
          likes: Number(likesInput || 0),
          comments: Number(commentsInput || 0),
          sentiment: sentimentInput,
          note: noteInput.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
        trackedPosts?: TrackedSocialPost[];
      };
      if (!res.ok || !json.success) {
        setFormFeedback({ type: "err", text: json.error || "Gagal menyimpan pantauan." });
        return;
      }
      if (Array.isArray(json.trackedPosts)) {
        onTrackedPostsChange(json.trackedPosts);
      }
      setUrlInput("");
      setTitleInput("");
      setCaptionInput("");
      setAuthorInput("");
      setHandleInput("");
      setViewsInput("");
      setLikesInput("");
      setCommentsInput("");
      setNoteInput("");
      setFormFeedback({ type: "ok", text: json.message || "Berhasil ditambahkan ke pantauan." });
    } catch {
      setFormFeedback({ type: "err", text: "Koneksi gagal saat menyimpan pantauan." });
    } finally {
      setSaveBusy(false);
    }
  };

  const handleDeleteTracked = async (id: string) => {
    if (!canMutate) return;
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_tracked", id }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        trackedPosts?: TrackedSocialPost[];
      };
      if (res.ok && json.success && Array.isArray(json.trackedPosts)) {
        onTrackedPostsChange(json.trackedPosts);
        setConfirmDeleteId(null);
      }
    } catch {
      // Ignore transient error
    }
  };

  const handleSaveChannelToken = async (
    target: "threads" | "facebook",
    e: React.FormEvent
  ) => {
    e.preventDefault();
    if (!isAdmin || tokenBusy) return;
    const token = target === "threads" ? threadsTokenInput.trim() : fbTokenInput.trim();
    if (!token) return;

    setTokenBusy(true);
    setTokenFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          target === "threads"
            ? { action: "save_threads_token", token }
            : {
                action: "save_fb_token",
                token,
                pageId: fbPageIdInput.trim() || undefined,
              }
        ),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.success) {
        setTokenFeedback({
          type: "err",
          text: json.error || "Gagal memverifikasi token.",
        });
        return;
      }
      if (target === "threads") setThreadsTokenInput("");
      else setFbTokenInput("");
      setTokenFeedback({ type: "ok", text: json.message || "Token terhubung." });
      onRefresh();
    } catch {
      setTokenFeedback({ type: "err", text: "Koneksi ke /api/social-other gagal." });
    } finally {
      setTokenBusy(false);
    }
  };

  const handleClearChannelToken = async (target: "threads" | "facebook") => {
    if (!isAdmin || tokenBusy) return;
    setTokenBusy(true);
    setTokenFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: target === "threads" ? "clear_threads_token" : "clear_fb_token",
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };
      if (res.ok && json.success) {
        setTokenFeedback({ type: "ok", text: json.message || "Token runtime dihapus." });
        onRefresh();
      }
    } finally {
      setTokenBusy(false);
    }
  };

  const handleRefreshThreadsToken = async () => {
    if (!isAdmin || tokenBusy) return;
    setTokenBusy(true);
    setTokenFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "refresh_threads_token" }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.success) {
        setTokenFeedback({
          type: "err",
          text: json.error || "Gagal memperpanjang masa aktif token Threads.",
        });
        return;
      }
      setTokenFeedback({
        type: "ok",
        text: json.message || "Masa aktif token Threads diperpanjang +60 hari.",
      });
      onRefresh();
    } catch {
      setTokenFeedback({ type: "err", text: "Koneksi ke /api/social-other gagal." });
    } finally {
      setTokenBusy(false);
    }
  };

  const handleSaveFbProfileUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || tokenBusy) return;
    setTokenBusy(true);
    setTokenFeedback(null);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_fb_profile_url",
          profileUrl: fbProfileUrlInput.trim(),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !json.success) {
        setTokenFeedback({
          type: "err",
          text: json.error || "Gagal menyimpan link profil Facebook.",
        });
        return;
      }
      setTokenFeedback({
        type: "ok",
        text: json.message || "Link profil Facebook tersimpan.",
      });
      onRefresh();
    } catch {
      setTokenFeedback({ type: "err", text: "Koneksi ke /api/social-other gagal." });
    } finally {
      setTokenBusy(false);
    }
  };

  const handleSelectIgPostForFb = (post: InstagramPostItem) => {
    setFbPubFeedback(null);
    setFbPubMessage(post.caption || "");
    const candidateImg = post.thumbnail || "";
    setFbPubImageUrl(candidateImg);
    setFbPubLinkUrl(candidateImg ? "" : post.permalink || "");
  };

  const handlePublishFbPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canMutate) return;
    setFbPubFeedback(null);
    setFbPubBusy(true);
    try {
      const res = await fetch("/api/social-other", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "publish_fb_post",
          message: fbPubMessage,
          imageUrl: fbPubImageUrl,
          linkUrl: fbPubLinkUrl,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        error?: string;
        message?: string;
        permalinkUrl?: string;
      };
      if (!res.ok || !json.success) {
        setFbPubFeedback({
          type: "err",
          text: json.error || "Gagal menerbitkan konten ke Facebook Page.",
        });
        return;
      }
      setFbPubFeedback({
        type: "ok",
        text: json.message || "Konten berhasil diterbitkan ke Facebook Page!",
        url: json.permalinkUrl,
      });
      setFbPubMessage("");
      setFbPubImageUrl("");
      setFbPubLinkUrl("");
      onRefresh();
    } catch {
      setFbPubFeedback({ type: "err", text: "Koneksi ke /api/social-other gagal." });
    } finally {
      setFbPubBusy(false);
    }
  };

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Share2 className="w-4 h-4 text-cyan-300" />
          <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
            Kanal Lintas Platform: Facebook, Threads, TikTok &amp; X ({trackedPosts.length} Pantauan)
          </h2>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          {canMutate && (
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-[#f4f4f6] hover:bg-white text-[#222124] cursor-pointer transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{showAddForm ? "Tutup Form" : "Tambah Link TikTok / X / FB"}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/8 hover:bg-white/15 border border-white/12 text-[#f4f4f6] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh Kanal Lain</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 Official Platform Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
        {/* Facebook */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">
                {facebook?.status === "connected" ? "Facebook Page" : "Facebook"}
              </p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">
                {facebook?.accountName || "Kantah Tangerang Selatan"}
              </p>
            </div>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                facebook?.status === "connected"
                  ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                  : facebook?.status === "error"
                    ? "bg-rose-500/15 border-rose-400/35 text-rose-300"
                    : "bg-blue-500/15 border-blue-400/30 text-blue-200"
              }`}
            >
              {facebook?.status === "connected"
                ? "LIVE PAGE API"
                : facebook?.status === "error"
                  ? "TOKEN ERROR"
                  : "PROFIL AKTIF"}
            </span>
          </div>

          {facebook?.status !== "connected" && (
            <p className="text-[10px] font-mono text-blue-200/80 truncate">
              Pantauan Manual • Profil Pribadi
            </p>
          )}

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>
              {facebook?.status === "connected"
                ? `${(facebook.followersCount ?? 0).toLocaleString("id-ID")} Pengikut • ${facebook.posts.length} Post`
                : `${trackedCounts.facebook} Pantauan Tercatat`}
            </span>
            <div className="flex items-center gap-2">
              {canMutate && (
                <button
                  type="button"
                  onClick={() => {
                    setFbPubFeedback(null);
                    setShowFbPublisher((v) => !v);
                  }}
                  className="text-sky-300 hover:text-sky-200 underline cursor-pointer"
                >
                  {showFbPublisher ? "Tutup Post" : "Mirror / Post"}
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setTokenFeedback(null);
                    if (
                      facebook?.profileUrl &&
                      facebook.profileUrl !== "https://www.facebook.com/"
                    ) {
                      setFbProfileUrlInput(facebook.profileUrl);
                    }
                    setOpenConfigTarget((t) => (t === "facebook" ? null : "facebook"));
                  }}
                  className="text-blue-300 hover:text-blue-200 underline cursor-pointer"
                >
                  Atur
                </button>
              )}
              <a
                href={sanitizeExternalHttpUrl(facebook?.profileUrl) || PLATFORM_META.facebook.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[#d4d4dc] hover:text-white"
              >
                Buka <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Threads */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">Threads</p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">
                {threads?.handle || "@kantahtangsel"}
              </p>
            </div>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 ${
                threads?.status === "connected"
                  ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                  : threads?.status === "error"
                    ? "bg-rose-500/15 border-rose-400/35 text-rose-300"
                    : "bg-white/10 border-white/25 text-[#e2e2ea]"
              }`}
            >
              {threads?.status === "connected"
                ? "LIVE THREADS"
                : threads?.status === "error"
                  ? "TOKEN ERROR"
                  : "SIAP TOKEN META"}
            </span>
          </div>

          {threads?.status === "connected" && threads.tokenNotice && (
            <p
              className="text-[10px] font-mono text-emerald-300/85 truncate"
              title={threads.tokenNotice}
            >
              {threads.tokenNotice}
            </p>
          )}

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>
              {threads?.status === "connected"
                ? `${threads.posts.length} Utas Terbaru`
                : `${trackedCounts.threads} Pantauan Tercatat`}
            </span>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setTokenFeedback(null);
                    setOpenConfigTarget((t) => (t === "threads" ? null : "threads"));
                  }}
                  className="text-white hover:text-[#d4d4dc] underline cursor-pointer"
                >
                  API
                </button>
              )}
              <a
                href={PLATFORM_META.threads.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-[#d4d4dc] hover:text-white"
              >
                Buka <ArrowUpRight className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>

        {/* TikTok */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">TikTok</p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">@kantahtangsel</p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border bg-cyan-500/15 border-cyan-400/35 text-cyan-300 whitespace-nowrap shrink-0">
              AUTO OEMBED
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>{trackedCounts.tiktok} Konten Terpantau</span>
            <a
              href={PLATFORM_META.tiktok.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-cyan-300 hover:text-cyan-200"
            >
              Buka <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
        </div>

        {/* X / Twitter */}
        <div className="rounded-xl p-4 border border-white/10 bg-[#222124]/80 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white">X / Twitter</p>
              <p className="text-[11px] font-mono text-[#9898a2] truncate">@kantahtangsel</p>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full border bg-sky-500/15 border-sky-400/35 text-sky-300 whitespace-nowrap shrink-0">
              AUTO OEMBED
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-[#b8b8c0] pt-2 border-t border-white/10">
            <span>{trackedCounts.twitter} Cuitan Terpantau</span>
            <a
              href={PLATFORM_META.twitter.profileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-sky-300 hover:text-sky-200"
            >
              Buka <ArrowUpRight className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* Admin API Config Box for Threads or Facebook Page */}
      {isAdmin && openConfigTarget && (
        <div className="rounded-xl p-4 sm:p-5 border border-white/15 bg-[#222124]/90 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-white flex items-center gap-2">
              <KeyRound className="w-3.5 h-3.5 text-cyan-300" />
              {openConfigTarget === "threads"
                ? "Hubungkan Threads API (@kantahtangsel)"
                : "Konfigurasi Facebook (Profil Aktif & Opsional Page API)"}
            </span>
            <button
              type="button"
              onClick={() => setOpenConfigTarget(null)}
              className="text-xs text-[#9898a2] hover:text-white cursor-pointer"
            >
              Tutup
            </button>
          </div>

          <p className="text-[11px] text-[#b8b8c0] leading-relaxed">
            {openConfigTarget === "threads"
              ? "Di Meta App Command Center Humas Tangsel, buka Use cases -> Access the Threads API -> Generate token untuk akun @kantahtangsel, lalu tempel di bawah. Token User Threads berlaku 60 hari dan diperpanjang +60 hari secara otomatis setiap 15 hari (Data Access tetap mengikuti aturan Meta 90 hari)."
              : "Meta membatasi pembacaan otomatis feed profil Facebook pribadi lewat API, sehingga postingan profil aktif dicatat lewat Pantauan Manual. Tempel URL profil Facebook aktif Kantah Tangsel di bawah agar tombol Buka mengarah langsung ke profil tersebut (atau isi token opsional di bawahnya bila memakai Facebook Page)."}
          </p>

          {openConfigTarget === "facebook" && (
            <form
              onSubmit={(e) => void handleSaveFbProfileUrl(e)}
              className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 pb-2 border-b border-white/10"
            >
              <input
                type="url"
                value={fbProfileUrlInput}
                onChange={(e) => setFbProfileUrlInput(e.target.value)}
                placeholder="URL Profil Facebook aktif (mis. https://www.facebook.com/...)"
                className="lg:col-span-9 px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white font-mono outline-none"
              />
              <button
                type="submit"
                disabled={tokenBusy}
                className="lg:col-span-3 px-4 py-2 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/35 text-blue-100 text-xs font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap"
              >
                {tokenBusy ? "Menyimpan..." : "Simpan Link Profil"}
              </button>
            </form>
          )}

          <form
            onSubmit={(e) => void handleSaveChannelToken(openConfigTarget, e)}
            className="grid grid-cols-1 lg:grid-cols-12 gap-2.5"
          >
            <div className={`${openConfigTarget === "facebook" ? "lg:col-span-6" : "lg:col-span-9"} relative`}>
              <input
                type={
                  (openConfigTarget === "threads" ? showThreadsToken : showFbToken)
                    ? "text"
                    : "password"
                }
                value={openConfigTarget === "threads" ? threadsTokenInput : fbTokenInput}
                onChange={(e) =>
                  openConfigTarget === "threads"
                    ? setThreadsTokenInput(e.target.value)
                    : setFbTokenInput(e.target.value)
                }
                placeholder={
                  openConfigTarget === "threads"
                    ? "Tempel THREADS_ACCESS_TOKEN..."
                    : "Tempel FB_PAGE_ACCESS_TOKEN..."
                }
                className="w-full px-3.5 py-2 pr-10 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white font-mono outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  openConfigTarget === "threads"
                    ? setShowThreadsToken((v) => !v)
                    : setShowFbToken((v) => !v)
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8f8f99] hover:text-white cursor-pointer"
              >
                {(openConfigTarget === "threads" ? showThreadsToken : showFbToken) ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {openConfigTarget === "facebook" && (
              <input
                type="text"
                value={fbPageIdInput}
                onChange={(e) => setFbPageIdInput(e.target.value)}
                placeholder="Page ID (opsional)"
                className="lg:col-span-3 px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white font-mono outline-none"
              />
            )}

            <button
              type="submit"
              disabled={tokenBusy}
              className="lg:col-span-3 px-4 py-2 rounded-xl bg-[#f4f4f6] hover:bg-white text-[#222124] text-xs font-semibold cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {tokenBusy ? "Memverifikasi..." : "Verifikasi & Simpan"}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-4">
            {openConfigTarget === "threads" && threads?.status === "connected" && (
              <button
                type="button"
                disabled={tokenBusy}
                onClick={() => void handleRefreshThreadsToken()}
                className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-300 hover:text-emerald-200 underline cursor-pointer disabled:opacity-45"
              >
                <RefreshCw className={`w-3 h-3 ${tokenBusy ? "animate-spin" : ""}`} />
                Perpanjang +60 Hari
              </button>
            )}

            {((openConfigTarget === "threads" && threads?.runtimeOverrideActive) ||
              (openConfigTarget === "facebook" && facebook?.runtimeOverrideActive)) && (
              <button
                type="button"
                disabled={tokenBusy}
                onClick={() => void handleClearChannelToken(openConfigTarget)}
                className="text-[11px] font-mono text-amber-300 hover:text-amber-200 underline cursor-pointer disabled:opacity-45"
              >
                Hapus Token Runtime
              </button>
            )}
          </div>

          {serverlessEnvironment && (
            <p className="text-[11px] font-mono text-[#8f8f99]">
              Catatan Vercel: Simpan juga token di Vercel Environment Variables agar persisten.
            </p>
          )}

          {tokenFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                tokenFeedback.type === "ok"
                  ? "bg-emerald-500/12 border-emerald-400/40 text-emerald-200"
                  : "bg-rose-500/12 border-rose-400/40 text-rose-200"
              }`}
            >
              {tokenFeedback.text}
            </div>
          )}
        </div>
      )}

      {/* Facebook Page Mirror IG & Direct Post Studio */}
      {showFbPublisher && canMutate && (
        <div className="rounded-xl p-4 sm:p-5 border border-sky-400/35 bg-[#222124]/95 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4 text-sky-300" />
              <span className="text-xs font-semibold text-white">
                Mirror IG &amp; Terbitkan Konten ke Facebook Page
              </span>
            </div>
            <span className="text-[10px] font-mono text-sky-200/80">
              {facebook?.status === "connected"
                ? `Target: ${facebook.accountName}`
                : "Catatan: Simpan token FB Page dulu di menu Atur"}
            </span>
          </div>

          {igPosts.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-mono text-[#a9a9b3]">
                1. Pilih cepat dari postingan Instagram terbaru (otomatis isi caption &amp; gambar):
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {igPosts.slice(0, 4).map((post) => {
                  const thumb = post.thumbnail;
                  return (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => handleSelectIgPostForFb(post)}
                      className="text-left rounded-lg p-2.5 border border-white/10 hover:border-sky-400/45 bg-white/[0.03] hover:bg-sky-500/10 transition flex items-start gap-2.5 cursor-pointer"
                    >
                      {thumb ? (
                        <img
                          src={thumb}
                          alt="IG post"
                          className="w-11 h-11 rounded-md object-cover border border-white/10 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-md bg-white/5 border border-white/10 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] text-[#f4f4f6] line-clamp-2 leading-snug">
                          {post.caption || "(Tanpa caption)"}
                        </p>
                        <p className="text-[10px] font-mono text-sky-300 mt-1">
                          Salin ke Form →
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <form onSubmit={(e) => void handlePublishFbPost(e)} className="space-y-3">
            <div>
              <label className="block text-[11px] font-mono text-[#a9a9b3] mb-1">
                2. Caption / Pesan Facebook Page
              </label>
              <textarea
                rows={3}
                value={fbPubMessage}
                onChange={(e) => setFbPubMessage(e.target.value)}
                placeholder="Tulis caption atau pilih postingan IG di atas untuk mirror otomatis..."
                className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs text-white placeholder-[#787882] focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-[#a9a9b3] mb-1">
                  URL Gambar (Opsional — otomatis terisi dari IG)
                </label>
                <input
                  type="url"
                  value={fbPubImageUrl}
                  onChange={(e) => setFbPubImageUrl(e.target.value)}
                  placeholder="https://... (dikirim ke /{pageId}/photos)"
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs font-mono text-white placeholder-[#787882] focus:outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-[#a9a9b3] mb-1">
                  URL Tautan (Opsional — jika tanpa gambar)
                </label>
                <input
                  type="url"
                  value={fbPubLinkUrl}
                  onChange={(e) => setFbPubLinkUrl(e.target.value)}
                  placeholder="https://instagram.com/p/..."
                  className="w-full px-3 py-2 rounded-xl bg-black/35 border border-white/15 text-xs font-mono text-white placeholder-[#787882] focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-[10px] font-mono text-[#8f8f99]">
                Menggunakan izin resmi Meta Graph API <code className="text-sky-300">pages_manage_posts</code> (settingan IG tetap utuh).
              </p>
              <button
                type="submit"
                disabled={fbPubBusy || facebook?.status !== "connected"}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#12161f] text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                <Send className="w-3.5 h-3.5" />
                {fbPubBusy ? "Menerbitkan..." : "Terbitkan ke FB Page"}
              </button>
            </div>
          </form>

          {fbPubFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                fbPubFeedback.type === "ok"
                  ? "bg-emerald-500/12 border-emerald-400/40 text-emerald-200"
                  : "bg-rose-500/12 border-rose-400/40 text-rose-200"
              }`}
            >
              <span>{fbPubFeedback.text}</span>
              {fbPubFeedback.url && (
                <a
                  href={sanitizeExternalHttpUrl(fbPubFeedback.url) || "#"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono underline text-emerald-300 hover:text-emerald-200"
                >
                  Lihat Postingan <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Add Link Tracked Post Form (TikTok / X / FB / Threads with Auto oEmbed) */}
      {showAddForm && canMutate && (
        <form
          onSubmit={(e) => void handleAddTracked(e)}
          className="rounded-xl p-4 sm:p-5 border border-cyan-400/30 bg-[#222124]/90 space-y-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              Tambah Pantauan Konten TikTok / X / Facebook / Threads
            </span>
            <span className="text-[10px] font-mono text-[#9898a2]">
              Auto-tarik metadata via oEmbed untuk TikTok &amp; X
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Tempel URL video TikTok, tweet X, post Facebook, atau utas Threads..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 focus:border-cyan-400/60 text-xs text-white outline-none"
            />
            <button
              type="button"
              onClick={() => void handlePreviewOembed()}
              disabled={oembedBusy || !urlInput.trim()}
              className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-medium cursor-pointer disabled:opacity-45 whitespace-nowrap"
            >
              {oembedBusy ? "Mengambil..." : "Ambil Info Otomatis"}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Judul / Topik singkat (otomatis terisi jika oEmbed sukses)"
              className="px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={authorInput}
                onChange={(e) => setAuthorInput(e.target.value)}
                placeholder="Nama Akun (opsional)"
                className="px-3 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
              />
              <select
                value={sentimentInput}
                onChange={(e) => setSentimentInput(e.target.value as TrackedSentiment)}
                className="px-3 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
              >
                <option value="Positif">Sentimen: Positif</option>
                <option value="Netral">Sentimen: Netral</option>
                <option value="Negatif">Sentimen: Negatif</option>
              </select>
            </div>
          </div>

          <textarea
            rows={2}
            value={captionInput}
            onChange={(e) => setCaptionInput(e.target.value)}
            placeholder="Ringkasan isi postingan / keluhan warga..."
            className="w-full px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
          />

          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            <input
              type="number"
              min={0}
              value={viewsInput}
              onChange={(e) => setViewsInput(e.target.value)}
              placeholder="Views (opsional)"
              className="px-3 py-1.5 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
            />
            <input
              type="number"
              min={0}
              value={likesInput}
              onChange={(e) => setLikesInput(e.target.value)}
              placeholder="Likes (opsional)"
              className="px-3 py-1.5 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
            />
            <input
              type="number"
              min={0}
              value={commentsInput}
              onChange={(e) => setCommentsInput(e.target.value)}
              placeholder="Komentar (opsional)"
              className="px-3 py-1.5 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
            />
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Catatan humas..."
              className="px-3 py-1.5 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
            />
          </div>

          {formFeedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                formFeedback.type === "ok"
                  ? "bg-emerald-500/12 border-emerald-400/40 text-emerald-200"
                  : "bg-rose-500/12 border-rose-400/40 text-rose-200"
              }`}
            >
              {formFeedback.type === "ok" && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{formFeedback.text}</span>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-3.5 py-1.5 rounded-full bg-white/8 hover:bg-white/15 text-xs text-[#d4d4dc] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saveBusy || !urlInput.trim()}
              className="px-4 py-1.5 rounded-full bg-[#f4f4f6] hover:bg-white text-[#222124] text-xs font-semibold cursor-pointer disabled:opacity-45"
            >
              {saveBusy ? "Menyimpan..." : "Simpan ke Pantauan"}
            </button>
          </div>
        </form>
      )}

      {/* Tracked Posts Filter Bar */}
      <div className="flex items-center flex-wrap gap-1.5">
        {(
          [
            { id: "all", label: `Semua (${trackedCounts.all})` },
            { id: "tiktok", label: `TikTok (${trackedCounts.tiktok})` },
            { id: "twitter", label: `X / Twitter (${trackedCounts.twitter})` },
            { id: "facebook", label: `Facebook (${trackedCounts.facebook})` },
            { id: "threads", label: `Threads (${trackedCounts.threads})` },
          ] as Array<{ id: "all" | OtherSocialPlatform; label: string }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setPlatformFilter(tab.id)}
            className={`px-3 py-1 rounded-full text-[11px] font-mono border transition-colors cursor-pointer ${
              platformFilter === tab.id
                ? "bg-[#f4f4f6] text-[#222124] border-[#f4f4f6] font-semibold"
                : "bg-white/5 hover:bg-white/10 text-[#b8b8c0] border-white/10"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tracked Multi-Platform Cards */}
      {filteredTracked.length === 0 ? (
        <div className="p-6 rounded-xl border border-white/10 bg-[#222124]/60 text-center space-y-1">
          <p className="text-xs text-[#d4d4dc]">
            Belum ada konten terpantau pada filter kanal ini.
          </p>
          <p className="text-[11px] text-[#8f8f99]">
            Klik &quot;Tambah Link TikTok / X / FB&quot; di atas untuk mencatat atau menarik metadata otomatis lewat oEmbed.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTracked.map((item) => {
            const meta = PLATFORM_META[item.platform];
            const safeUrl = sanitizeExternalHttpUrl(item.url) || "#";
            return (
              <div
                key={item.id}
                className="rounded-xl border border-white/10 bg-[#222124]/85 overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <div className="flex items-center gap-1.5">
                        {item.isAlert && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500 text-white">
                            ATENSI
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                            item.sentiment === "Positif"
                              ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                              : item.sentiment === "Negatif"
                                ? "bg-rose-500/15 border-rose-400/35 text-rose-300"
                                : "bg-white/8 border-white/15 text-[#c2c2cc]"
                          }`}
                        >
                          {item.sentiment}
                        </span>
                      </div>
                    </div>

                    <h3 className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#b8b8c0] line-clamp-3 leading-relaxed">
                      {item.caption}
                    </p>
                    <p className="text-[11px] font-mono text-[#8f8f99]">
                      {item.authorName} • {item.publishedAt}
                    </p>
                  </div>
                </div>

                <div className="px-4 py-2.5 border-t border-white/10 bg-[#252428] flex items-center justify-between gap-2 text-[11px] font-mono text-[#a6a6b0]">
                  <div className="flex items-center gap-2.5">
                    {item.views > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Eye className="w-3 h-3" /> {item.views.toLocaleString("id-ID")}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <ThumbsUp className="w-3 h-3" /> {item.likes.toLocaleString("id-ID")}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3 h-3" /> {item.comments.toLocaleString("id-ID")}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {canMutate &&
                      (confirmDeleteId === item.id ? (
                        <button
                          type="button"
                          onClick={() => void handleDeleteTracked(item.id)}
                          className="text-rose-300 hover:text-rose-200 underline cursor-pointer"
                        >
                          Ya, Hapus
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="Hapus pantauan"
                          className="text-[#8f8f99] hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ))}
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200"
                    >
                      Buka <ArrowUpRight className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
