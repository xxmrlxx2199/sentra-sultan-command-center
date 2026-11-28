"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Edit3,
  Film,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { sanitizeSocialMediaAssetUrl } from "@/lib/url-safety";
import type { RepostListItem } from "@/app/api/repost/route";

type FilterKind = "all" | "video" | "photo" | "kementerian";

interface RepostQueuePanelProps {
  items: RepostListItem[];
  loading: boolean;
  error: string;
  corsConfigured: boolean;
  canMutate: boolean;
  onRefresh: () => void;
  onUpdateItem: (updated: RepostListItem) => void;
  onDeleteItem: (shortcode: string) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "Metadata";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatWib(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16).replace("T", " ");
}

export default function RepostQueuePanel({
  items,
  loading,
  error,
  corsConfigured,
  canMutate,
  onRefresh,
  onUpdateItem,
  onDeleteItem,
}: RepostQueuePanelProps) {
  const [filterKind, setFilterKind] = useState<FilterKind>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Modal Inspect / Edit Draft State
  const [activeDraft, setActiveDraft] = useState<RepostListItem | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editCaption, setEditCaption] = useState("");
  const [editTwitter, setEditTwitter] = useState("");
  const [editThreads, setEditThreads] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [modalFeedback, setModalFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const counts = useMemo(() => {
    return {
      all: items.length,
      video: items.filter((i) => i.isVideo).length,
      photo: items.filter((i) => !i.isVideo).length,
      kementerian: items.filter((i) => i.shortcode.startsWith("kemen_")).length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterKind === "video" && !item.isVideo) return false;
      if (filterKind === "photo" && item.isVideo) return false;
      if (filterKind === "kementerian" && !item.shortcode.startsWith("kemen_")) return false;
      if (!q) return true;
      return (
        item.shortcode.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.caption.toLowerCase().includes(q) ||
        item.twitterDraft.toLowerCase().includes(q)
      );
    });
  }, [items, filterKind, searchQuery]);

  const handleCopy = (key: string, text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const openModal = (item: RepostListItem) => {
    setActiveDraft(item);
    setEditTitle(item.title || "");
    setEditCaption(item.caption || "");
    setEditTwitter(item.twitterDraft || "");
    setEditThreads(item.threadsDraft || "");
    setConfirmDelete(false);
    setModalFeedback(null);
  };

  const closeModal = () => {
    setActiveDraft(null);
    setConfirmDelete(false);
    setModalFeedback(null);
  };

  const handleSaveDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDraft || !canMutate || saving) return;
    setSaving(true);
    setModalFeedback(null);
    try {
      const res = await fetch("/api/repost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_draft",
          shortcode: activeDraft.shortcode,
          title: editTitle,
          caption: editCaption,
          twitterDraft: editTwitter,
          threadsDraft: editThreads,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        data?: RepostListItem;
      };
      if (!res.ok || !json.success || !json.data) {
        setModalFeedback({
          type: "err",
          text: json.message || "Gagal menyimpan perubahan draf.",
        });
        return;
      }
      onUpdateItem(json.data);
      setActiveDraft(json.data);
      setModalFeedback({
        type: "ok",
        text: json.message || "Draf repost berhasil diperbarui.",
      });
    } catch {
      setModalFeedback({
        type: "err",
        text: "Terjadi gangguan koneksi ke /api/repost.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!activeDraft || !canMutate || deleting) return;
    setDeleting(true);
    setModalFeedback(null);
    try {
      const res = await fetch("/api/repost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_draft",
          shortcode: activeDraft.shortcode,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
      };
      if (!res.ok || !json.success) {
        setModalFeedback({
          type: "err",
          text: json.message || "Gagal menghapus draf.",
        });
        return;
      }
      onDeleteItem(activeDraft.shortcode);
      closeModal();
    } catch {
      setModalFeedback({
        type: "err",
        text: "Gagal menghapus draf dari server.",
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="bg-[#29282c]/85 backdrop-blur-xl border border-white/10 rounded-2xl p-5 sm:p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div className="flex items-center gap-2.5 flex-wrap">
          <Layers className="w-4 h-4 text-sky-300" />
          <h2 className="text-sm font-medium tracking-tight text-[#f4f4f6]">
            Galeri &amp; Antrean Repost Omni-Publisher ({items.length} Aset Tersimpan)
          </h2>
          <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300">
            BRIDGE ONLINE
          </span>
          {!corsConfigured && (
            <span
              title="Isi REPOST_ALLOWED_ORIGINS di .env.local dengan origin chrome-extension://... bila ingin dipakai dari Chrome Extension lintas origin."
              className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200"
            >
              EXTENSION CORS: LOKAL ONLY
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-white/8 hover:bg-white/15 border border-white/12 text-[#f4f4f6] cursor-pointer disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh Antrean</span>
        </button>
      </div>

      {/* Filter Pills + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center flex-wrap gap-1.5">
          {(
            [
              { id: "all", label: `Semua (${counts.all})` },
              { id: "video", label: `Video / Reels (${counts.video})` },
              { id: "photo", label: `Foto / Grafis (${counts.photo})` },
              { id: "kementerian", label: `Kementerian (${counts.kementerian})` },
            ] as Array<{ id: FilterKind; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterKind(tab.id)}
              className={`px-3 py-1 rounded-full text-[11px] font-mono transition-colors cursor-pointer border ${
                filterKind === tab.id
                  ? "bg-[#f4f4f6] text-[#222124] border-[#f4f4f6] font-semibold"
                  : "bg-white/5 hover:bg-white/10 text-[#b8b8c0] border-white/10"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-[#8f8f99] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari judul, caption, kode..."
            className="w-full pl-8 pr-3 py-1.5 rounded-full bg-[#222124] border border-white/12 focus:border-white/40 text-xs text-white placeholder-[#7d7f88] outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {!loading && filteredItems.length === 0 ? (
        <div className="p-8 rounded-xl border border-white/10 bg-[#222124]/60 text-center space-y-1.5">
          <p className="text-xs font-medium text-[#e2e2ea]">
            Tidak ada draf repost yang cocok dengan filter saat ini.
          </p>
          <p className="text-[11px] text-[#8f8f99]">
            Aset baru akan otomatis muncul di sini saat dikirim melalui bridge `/api/repost`.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const thumbSrc = item.thumbAvailable
              ? sanitizeSocialMediaAssetUrl(
                  `/api/repost?action=get_thumb&code=${encodeURIComponent(item.shortcode)}`
                )
              : !item.isVideo && item.mediaAvailable
                ? sanitizeSocialMediaAssetUrl(
                    `/api/repost?action=get_file&code=${encodeURIComponent(item.shortcode)}`
                  )
                : null;
            const downloadHref = item.mediaAvailable
              ? sanitizeSocialMediaAssetUrl(
                  `/api/repost?action=get_file&code=${encodeURIComponent(item.shortcode)}&download=1`
                )
              : null;
            const isMinistry = item.shortcode.startsWith("kemen_");

            return (
              <div
                key={item.shortcode}
                className="border border-white/10 rounded-xl overflow-hidden bg-[#222124]/85 hover:border-white/30 transition-all flex flex-col justify-between"
              >
                <div>
                  {/* Media Thumbnail Preview */}
                  <button
                    type="button"
                    onClick={() => openModal(item)}
                    className="relative w-full aspect-video bg-[#18171b] overflow-hidden block cursor-pointer group text-left"
                    title="Lihat pratinjau media & edit draf"
                  >
                    {thumbSrc ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={thumbSrc}
                        alt={item.title || item.shortcode}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-[#7d7f88]">
                        {item.isVideo ? (
                          <Film className="w-6 h-6" />
                        ) : (
                          <ImageIcon className="w-6 h-6" />
                        )}
                        <span className="text-[10px] font-mono uppercase">TANPA PREVIEW</span>
                      </div>
                    )}

                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-[#222124]/85 border border-white/20 text-white backdrop-blur-md">
                        {item.isVideo ? "VIDEO" : "FOTO"}
                      </span>
                      {isMinistry && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-sky-500/85 text-[#09121a] font-semibold">
                          KEMEN
                        </span>
                      )}
                    </div>

                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#222124]/85 border border-white/15 text-[#d4d4dc] backdrop-blur-md">
                      {formatBytes(item.fileSize)}
                    </span>
                  </button>

                  {/* Metadata */}
                  <div className="p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#8f8f99]">
                      <span className="truncate">{item.shortcode}</span>
                      <span className="shrink-0">{formatWib(item.updatedAt)} WIB</span>
                    </div>
                    <h3 className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                      {item.title || item.caption?.slice(0, 90) || item.shortcode}
                    </h3>
                    <p className="text-xs text-[#b8b8c0] line-clamp-3 leading-relaxed">
                      {item.caption || "(Belum ada caption)"}
                    </p>
                  </div>
                </div>

                {/* Action Strip */}
                <div className="px-3.5 py-2.5 border-t border-white/10 bg-[#252428] flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-mono">
                  <div className="flex items-center flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCopy(`ig_${item.shortcode}`, item.caption)}
                      disabled={!item.caption}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#e2e2ea] cursor-pointer disabled:opacity-35 transition-colors"
                      title="Salin Caption Instagram"
                    >
                      {copiedKey === `ig_${item.shortcode}` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>IG</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(`x_${item.shortcode}`, item.twitterDraft)}
                      disabled={!item.twitterDraft}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#e2e2ea] cursor-pointer disabled:opacity-35 transition-colors"
                      title="Salin Draf X / Twitter"
                    >
                      {copiedKey === `x_${item.shortcode}` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>X</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopy(`th_${item.shortcode}`, item.threadsDraft)}
                      disabled={!item.threadsDraft}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/8 hover:bg-white/15 text-[#e2e2ea] cursor-pointer disabled:opacity-35 transition-colors"
                      title="Salin Draf Threads"
                    >
                      {copiedKey === `th_${item.shortcode}` ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>Threads</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {downloadHref && (
                      <a
                        href={downloadHref}
                        download
                        title="Unduh file media siap unggah"
                        className="p-1.5 rounded-md bg-white/8 hover:bg-white/15 text-[#e2e2ea] transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openModal(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#f4f4f6] hover:bg-white text-[#222124] font-semibold cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{canMutate ? "Kelola" : "Lihat"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL INSPEKSI & EDIT DRAF REPOST */}
      {activeDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detail Draf Repost ${activeDraft.shortcode}`}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
        >
          <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 space-y-5 text-[#f4f4f6] shadow-2xl">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/10">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-sky-300">
                  OMNI-PUBLISHER DRAFT • {activeDraft.shortcode}
                </span>
                <h3 className="text-sm font-semibold text-white mt-0.5">
                  Pratinjau Media &amp; Editor Draf Lintas Kanal
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-full text-[#9898a2] hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Tutup modal draf repost"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Live Media Preview */}
            {activeDraft.mediaAvailable && (
              <div className="rounded-xl overflow-hidden bg-[#18171b] border border-white/10 flex flex-col">
                {activeDraft.isVideo ? (
                  <video
                    controls
                    preload="metadata"
                    poster={
                      activeDraft.thumbAvailable
                        ? sanitizeSocialMediaAssetUrl(
                            `/api/repost?action=get_thumb&code=${encodeURIComponent(activeDraft.shortcode)}`
                          ) || undefined
                        : undefined
                    }
                    src={
                      sanitizeSocialMediaAssetUrl(
                        `/api/repost?action=get_file&code=${encodeURIComponent(activeDraft.shortcode)}`
                      ) || undefined
                    }
                    className="w-full max-h-72 object-contain bg-black"
                  />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={
                      sanitizeSocialMediaAssetUrl(
                        `/api/repost?action=get_file&code=${encodeURIComponent(activeDraft.shortcode)}`
                      ) || ""
                    }
                    alt={activeDraft.title || activeDraft.shortcode}
                    className="w-full max-h-72 object-contain bg-black"
                  />
                )}
                <div className="px-3.5 py-2 border-t border-white/10 flex items-center justify-between text-[11px] font-mono text-[#a6a6b0]">
                  <span>
                    {activeDraft.fileName || activeDraft.shortcode} • {formatBytes(activeDraft.fileSize)}
                  </span>
                  <a
                    href={
                      sanitizeSocialMediaAssetUrl(
                        `/api/repost?action=get_file&code=${encodeURIComponent(activeDraft.shortcode)}&download=1`
                      ) || "#"
                    }
                    download
                    className="inline-flex items-center gap-1.5 text-sky-300 hover:text-sky-200 font-medium"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Unduh File Media</span>
                  </a>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveDraft} className="space-y-4">
              <div>
                <label className="block text-[11px] font-mono uppercase tracking-wider text-[#9898a2] mb-1">
                  Judul Singkat
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  disabled={!canMutate}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#222124] border border-white/15 focus:border-white/45 text-xs text-white outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-mono uppercase tracking-wider text-[#9898a2]">
                    Caption Lengkap (Instagram / TikTok / Facebook)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleCopy("modal_ig", editCaption)}
                    className="text-[11px] font-mono text-fuchsia-300 hover:text-fuchsia-200 flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === "modal_ig" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === "modal_ig" ? "Disalin!" : "Salin"}</span>
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={editCaption}
                  onChange={(e) => setEditCaption(e.target.value)}
                  disabled={!canMutate}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#222124] border border-white/15 focus:border-white/45 text-xs text-white leading-relaxed outline-none disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-mono uppercase tracking-wider text-[#9898a2]">
                      Draf X / Twitter ({editTwitter.length}/280)
                    </label>
                    <button
                      type="button"
                      onClick={() => handleCopy("modal_x", editTwitter)}
                      className="text-[11px] font-mono text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === "modal_x" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === "modal_x" ? "Disalin!" : "Salin"}</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={editTwitter}
                    onChange={(e) => setEditTwitter(e.target.value)}
                    disabled={!canMutate}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-[#222124] border text-xs text-white leading-relaxed outline-none disabled:opacity-60 ${
                      editTwitter.length > 280
                        ? "border-amber-400/70 focus:border-amber-400"
                        : "border-white/15 focus:border-white/45"
                    }`}
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-mono uppercase tracking-wider text-[#9898a2]">
                      Draf Threads ({editThreads.length}/500)
                    </label>
                    <button
                      type="button"
                      onClick={() => handleCopy("modal_th", editThreads)}
                      className="text-[11px] font-mono text-emerald-300 hover:text-emerald-200 flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === "modal_th" ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === "modal_th" ? "Disalin!" : "Salin"}</span>
                    </button>
                  </div>
                  <textarea
                    rows={4}
                    value={editThreads}
                    onChange={(e) => setEditThreads(e.target.value)}
                    disabled={!canMutate}
                    className={`w-full px-3.5 py-2.5 rounded-xl bg-[#222124] border text-xs text-white leading-relaxed outline-none disabled:opacity-60 ${
                      editThreads.length > 500
                        ? "border-amber-400/70 focus:border-amber-400"
                        : "border-white/15 focus:border-white/45"
                    }`}
                  />
                </div>
              </div>

              {modalFeedback && (
                <div
                  className={`p-3 rounded-xl border text-xs ${
                    modalFeedback.type === "ok"
                      ? "bg-emerald-500/12 border-emerald-400/40 text-emerald-200"
                      : "bg-rose-500/12 border-rose-400/40 text-rose-200"
                  }`}
                >
                  {modalFeedback.text}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                {canMutate ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDeleteDraft()}
                        disabled={deleting}
                        className="px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {deleting ? "Menghapus..." : "Ya, Hapus Draf"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-1.5 rounded-full bg-white/8 hover:bg-white/15 text-xs text-[#d4d4dc] cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/30 text-rose-300 text-xs cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Draf</span>
                    </button>
                  )
                ) : (
                  <span className="text-[11px] font-mono text-[#8f8f99]">
                    Mode View Only (Pimpinan)
                  </span>
                )}

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="px-4 py-1.5 rounded-full bg-white/8 hover:bg-white/15 text-xs text-[#e2e2ea] cursor-pointer"
                  >
                    Tutup
                  </button>
                  {canMutate && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-1.5 rounded-full bg-[#f4f4f6] hover:bg-white text-[#222124] text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {saving ? "Menyimpan..." : "Simpan Perubahan"}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
