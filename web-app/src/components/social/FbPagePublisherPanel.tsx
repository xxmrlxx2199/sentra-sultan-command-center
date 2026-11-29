"use client";

import React, { useState } from "react";
import { ArrowUpRight, Send } from "lucide-react";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import type { InstagramPostItem } from "@/app/api/instagram/route";
import type { LiveChannelState } from "@/app/api/social-other/route";

interface FbPagePublisherPanelProps {
  facebook: LiveChannelState | null;
  igPosts: InstagramPostItem[];
  onRefresh: () => void;
}

export default function FbPagePublisherPanel({
  facebook,
  igPosts,
  onRefresh,
}: FbPagePublisherPanelProps) {
  const [fbPubMessage, setFbPubMessage] = useState("");
  const [fbPubImageUrl, setFbPubImageUrl] = useState("");
  const [fbPubLinkUrl, setFbPubLinkUrl] = useState("");
  const [fbPubBusy, setFbPubBusy] = useState(false);
  const [fbPubFeedback, setFbPubFeedback] = useState<{
    type: "ok" | "err";
    text: string;
    url?: string;
  } | null>(null);

  const handleSelectIgPost = (post: InstagramPostItem) => {
    setFbPubFeedback(null);
    setFbPubMessage(post.caption || "");
    const candidateImg = post.thumbnail || "";
    setFbPubImageUrl(candidateImg);
    setFbPubLinkUrl(candidateImg ? "" : post.permalink || "");
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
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
                  onClick={() => handleSelectIgPost(post)}
                  className="text-left rounded-lg p-2.5 border border-white/10 hover:border-sky-400/45 bg-white/[0.03] hover:bg-sky-500/10 transition flex items-start gap-2.5 cursor-pointer"
                >
                  {thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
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
                    <p className="text-[10px] font-mono text-sky-300 mt-1">Salin ke Form →</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <form onSubmit={(e) => void handlePublish(e)} className="space-y-3">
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
  );
}
