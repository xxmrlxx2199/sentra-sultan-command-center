"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  CheckCircle2,
  Eye,
  MessageCircle,
  Sparkles,
  ThumbsUp,
  Trash2,
} from "lucide-react";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime } from "@/lib/wib-time";
import type {
  OtherSocialPlatform,
  TrackedSentiment,
  TrackedSocialPost,
} from "@/lib/social-storage";

export const OTHER_PLATFORM_META: Record<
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

interface TrackedPostsSectionProps {
  trackedPosts: TrackedSocialPost[];
  trackedCounts: Record<"all" | OtherSocialPlatform, number>;
  canMutate: boolean;
  showAddForm: boolean;
  onCloseAddForm: () => void;
  onTrackedPostsChange: (items: TrackedSocialPost[]) => void;
}

export default function TrackedPostsSection({
  trackedPosts,
  trackedCounts,
  canMutate,
  showAddForm,
  onCloseAddForm,
  onTrackedPostsChange,
}: TrackedPostsSectionProps) {
  const [platformFilter, setPlatformFilter] = useState<"all" | OtherSocialPlatform>("all");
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
        setFormFeedback({ type: "err", text: json.error || "Gagal membaca tautan media sosial." });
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
        if (json.preview?.authorName && !authorInput.trim()) setAuthorInput(json.preview.authorName);
        if (json.preview?.authorHandle && !handleInput.trim()) setHandleInput(json.preview.authorHandle);
        setFormFeedback({
          type: "ok",
          text: `Link ${json.platform?.toUpperCase()} valid (oEmbed minimal, lengkapi judul/ringkasan lalu simpan).`,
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
      if (Array.isArray(json.trackedPosts)) onTrackedPostsChange(json.trackedPosts);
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

  return (
    <>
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
                className="px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
              />
              <select
                value={sentimentInput}
                onChange={(e) => setSentimentInput(e.target.value as TrackedSentiment)}
                className="px-3.5 py-2 rounded-xl bg-[#1a191c] border border-white/15 text-xs text-white outline-none"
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
              onClick={onCloseAddForm}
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

      {filteredTracked.length === 0 ? (
        <div className="p-6 rounded-xl border border-white/10 bg-[#222124]/60 text-center space-y-1">
          <p className="text-xs text-[#d4d4dc]">Belum ada konten terpantau pada filter kanal ini.</p>
          <p className="text-[11px] text-[#8f8f99]">
            Klik &quot;Tambah Link TikTok / X / FB&quot; di atas untuk mencatat atau menarik metadata otomatis lewat oEmbed.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTracked.map((item) => {
            const meta = OTHER_PLATFORM_META[item.platform];
            const safeUrl = sanitizeExternalHttpUrl(item.url) || "#";
            return (
              <div
                key={item.id}
                className="rounded-xl border border-white/10 bg-[#222124]/85 overflow-hidden flex flex-col justify-between"
              >
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${meta.badgeClass}`}>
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
                  <p className="text-xs text-[#b8b8c0] line-clamp-3 leading-relaxed">{item.caption}</p>
                  <p className="text-[11px] font-mono text-[#8f8f99]">
                    {item.authorName} • {formatDmyDateTime(item.publishedAt)}
                  </p>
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
    </>
  );
}
