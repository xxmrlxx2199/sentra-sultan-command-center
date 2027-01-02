"use client";

import React, { useEffect } from "react";
import { Building2, Check, Copy, ExternalLink, PlusCircle, Printer, Share2, Trash2 } from "lucide-react";
import type { KaswilOverrideValue, PlatformType, SentimentType, SeverityType } from "@/types/news";
import { KASWIL_DEFINITIONS } from "@/lib/kaswil-classification";
import { MAX_CUSTOM_DOMAINS } from "@/lib/news-classification";
import type { PortalDomainCandidate } from "@/lib/portal-discovery";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

export interface PortalManualFormState {
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  platform: PlatformType;
  mediaScope: "lokal" | "nasional" | "sosmed";
  sentiment: SentimentType;
  severity: SeverityType;
  publishedDate: string;
  likes: number;
  shares: number;
  comments: number;
  followUpNote: string;
  kaswilOverride?: KaswilOverrideValue | "auto";
}

function useEscapeToClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
}

export function ManualNewsModal({
  open,
  formData,
  setFormData,
  onClose,
  onSubmit,
}: {
  open: boolean;
  formData: PortalManualFormState;
  setFormData: React.Dispatch<React.SetStateAction<PortalManualFormState>>;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}) {
  useEscapeToClose(open, onClose);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-lg p-6 shadow-2xl text-[#f0f2f0]">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h3 className="text-sm font-medium flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-[#f4ce15]" /> Tambah Berita / Aduan Manual
            </h3>
            <p className="text-xs text-[#9898a2] mt-0.5">Input laporan terkait Kantah Tangsel</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="text-[#9898a2] hover:text-white font-mono p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-3.5 mt-4">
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
                      const host = nextUrl
                        .trim()
                        .replace(/^https?:\/\//i, "")
                        .split("/")[0]
                        .replace(/^www\./i, "");
                      if (host.includes(".")) detectedSource = host;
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#b8b8c2] mb-1">Lingkup Media</label>
              <select
                value={formData.mediaScope}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    mediaScope: e.target.value as "lokal" | "nasional" | "sosmed",
                  })
                }
                className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="lokal">Media Lokal Tangsel / Banten</option>
                <option value="nasional">Media Nasional</option>
                <option value="sosmed">Media Sosial / Aduan Publik</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#b8b8c2] mb-1">Kasi Wilayah (Kaswil)</label>
              <select
                value={formData.kaswilOverride || "auto"}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    kaswilOverride: e.target.value as KaswilOverrideValue | "auto",
                  })
                }
                className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none"
              >
                <option value="auto">Otomatis dari Judul / Ringkasan</option>
                {KASWIL_DEFINITIONS.map((def) => (
                  <option key={def.id} value={String(def.id)}>
                    {def.code}: {def.shortLabel}
                  </option>
                ))}
                <option value="umum">Umum / Kota Tangsel</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#b8b8c2] mb-1">Sentimen</label>
              <select
                value={formData.sentiment}
                onChange={(e) =>
                  setFormData({ ...formData, sentiment: e.target.value as SentimentType })
                }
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
                onChange={(e) =>
                  setFormData({ ...formData, severity: e.target.value as SeverityType })
                }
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
                onChange={(e) =>
                  setFormData({ ...formData, likes: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
              />
            </div>
            <div>
              <label className="block text-xs text-[#b8b8c2] mb-1">Jumlah Share</label>
              <input
                type="number"
                min={0}
                value={formData.shares}
                onChange={(e) =>
                  setFormData({ ...formData, shares: Math.max(0, Number(e.target.value) || 0) })
                }
                className="w-full bg-[#222124] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-white/45"
              />
            </div>
            <div>
              <label className="block text-xs text-[#b8b8c2] mb-1">Jumlah Komentar</label>
              <input
                type="number"
                min={0}
                value={formData.comments}
                onChange={(e) =>
                  setFormData({ ...formData, comments: Math.max(0, Number(e.target.value) || 0) })
                }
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
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs text-[#9898a2] hover:text-white cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] font-medium text-xs px-4 py-1.5 rounded-full transition-colors cursor-pointer"
            >
              Simpan ke Feed
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function WhatsAppBriefModal({
  open,
  waBriefText,
  copiedWA,
  onCopy,
  onPrintPdf,
  onClose,
}: {
  open: boolean;
  waBriefText: string;
  copiedWA: boolean;
  onCopy: () => void;
  onPrintPdf?: () => void;
  onClose: () => void;
}) {
  useEscapeToClose(open, onClose);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-xl p-6 shadow-2xl text-[#f0f2f0]">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div>
            <h3 className="text-sm font-medium flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#379777]" /> Ringkasan Laporan Pimpinan
            </h3>
            <p className="text-xs text-[#9898a2] mt-0.5">
              Format teks laporan cepat WhatsApp Kepala Kantor
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="text-[#9898a2] hover:text-white font-mono p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#b8b8c2]">Format WhatsApp:</span>
            <button
              type="button"
              onClick={onCopy}
              className="flex items-center gap-1 text-[#f4ce15] hover:text-white cursor-pointer font-mono"
            >
              {copiedWA ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" /> Tersalin!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Salin Teks
                </>
              )}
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
              onClick={onPrintPdf ?? (() => window.print())}
              className="flex items-center gap-1.5 text-xs text-[#d4d4dc] hover:text-white border border-white/15 px-3 py-1.5 rounded-full cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Simpan / Cetak PDF Laporan</span>
            </button>
            <button
              type="button"
              onClick={onCopy}
              className="flex items-center gap-1.5 text-xs font-medium bg-[#f0f2f0] hover:bg-[#f4ce15] text-[#222124] px-4 py-1.5 rounded-full cursor-pointer"
            >
              {copiedWA ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedWA ? "Tersalin!" : "Salin ke WhatsApp"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ManageSourcesModal({
  open,
  domains,
  pendingDomains = [],
  nationalDomains = [],
  customNationalDomains = [],
  newDomainInput,
  setNewDomainInput,
  isCrawling,
  crawlMessage,
  onAddDomain,
  onRemoveDomain,
  onApproveCandidate,
  onRejectCandidate,
  onRemoveNationalDomain,
  onClose,
}: {
  open: boolean;
  domains: string[];
  pendingDomains?: PortalDomainCandidate[];
  nationalDomains?: string[];
  customNationalDomains?: string[];
  newDomainInput: string;
  setNewDomainInput: (val: string) => void;
  isCrawling: boolean;
  crawlMessage: string;
  onAddDomain: (e: React.FormEvent) => void;
  onRemoveDomain: (domain: string) => void;
  onApproveCandidate?: (domain: string, scope: "lokal" | "nasional") => void;
  onRejectCandidate?: (domain: string) => void;
  onRemoveNationalDomain?: (domain: string) => void;
  onClose: () => void;
}) {
  useEscapeToClose(open, onClose);
  if (!open) return null;
  const customNatSet = new Set(customNationalDomains);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
      <div className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-lg max-h-[88vh] flex flex-col p-6 shadow-2xl text-[#f0f2f0]">
        <div className="flex items-center justify-between pb-3 border-b border-white/10 shrink-0">
          <div>
            <h3 className="text-sm font-medium flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#f4ce15]" /> Manajemen Portal Berita
            </h3>
            <p className="text-xs text-[#9898a2] mt-0.5">
              Portal lokal, nasional, dan usulan otomatis dari radar berita
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="text-[#9898a2] hover:text-white font-mono p-1 cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 space-y-4 overflow-y-auto pr-1">
          <form onSubmit={onAddDomain} className="flex gap-2">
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

          {pendingDomains.length > 0 && (
            <div className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3">
              <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 block">
                Usulan Portal Baru ({pendingDomains.length}) menunggu persetujuan:
              </span>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {pendingDomains.map((cand) => {
                  const safeUrl = sanitizeExternalHttpUrl(cand.sampleUrl);
                  return (
                    <div
                      key={cand.domain}
                      className="rounded-lg bg-[#222124] border border-white/10 p-2.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs text-white break-all">
                              {cand.domain}
                            </span>
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/8 text-[#b8bcc4]">
                              {cand.hitCount} berita
                            </span>
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                                cand.suggestedScope === "nasional"
                                  ? "border-sky-400/35 bg-sky-500/15 text-sky-200"
                                  : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                              }`}
                            >
                              Usul: {cand.suggestedScope === "nasional" ? "Nasional" : "Lokal"}
                            </span>
                          </div>
                          {cand.sampleTitle && (
                            safeUrl ? (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#9aa0a8] hover:text-cyan-300 line-clamp-1"
                              >
                                <span className="truncate">{cand.sampleTitle}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <p className="mt-1 text-[11px] text-[#9aa0a8] truncate">
                                {cand.sampleTitle}
                              </p>
                            )
                          )}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApproveCandidate?.(cand.domain, "lokal")}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 cursor-pointer"
                        >
                          + Lokal
                        </button>
                        <button
                          type="button"
                          onClick={() => onApproveCandidate?.(cand.domain, "nasional")}
                          className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 cursor-pointer"
                        >
                          + Nasional
                        </button>
                        <button
                          type="button"
                          onClick={() => onRejectCandidate?.(cand.domain)}
                          className="text-[11px] px-2.5 py-1 rounded-full bg-white/5 hover:bg-rose-500/20 border border-white/15 hover:border-rose-400/35 text-[#a6a6b0] hover:text-rose-200 cursor-pointer"
                        >
                          Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#9898a2] block">
              Portal Lokal Terdaftar ({domains.length} / maks. {MAX_CUSTOM_DOMAINS}):
            </span>
            {domains.map((dom) => (
              <div
                key={dom}
                className="flex items-center justify-between bg-[#222124] border border-white/10 px-3 py-1.5 rounded-lg text-xs"
              >
                <span className="font-mono text-[#f0f2f0]">{dom}</span>
                <button
                  type="button"
                  onClick={() => onRemoveDomain(dom)}
                  aria-label={`Hapus portal lokal ${dom}`}
                  className="text-[#9898a2] hover:text-rose-400 p-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          {nationalDomains.length > 0 && (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1 pt-2 border-t border-white/10">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#9898a2] block">
                Portal Nasional Terdaftar ({nationalDomains.length}):
              </span>
              {nationalDomains.map((dom) => (
                <div
                  key={dom}
                  className="flex items-center justify-between bg-[#222124] border border-white/10 px-3 py-1.5 rounded-lg text-xs"
                >
                  <span className="font-mono text-[#d4d4dc]">{dom}</span>
                  {customNatSet.has(dom) ? (
                    <button
                      type="button"
                      onClick={() => onRemoveNationalDomain?.(dom)}
                      aria-label={`Hapus portal nasional ${dom}`}
                      className="text-[#9898a2] hover:text-rose-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <span className="text-[10px] font-mono text-[#9898a2]">bawaan</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-3 mt-3 border-t border-white/10 flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="bg-white/10 hover:bg-white/20 text-white text-xs px-4 py-1.5 rounded-full cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
