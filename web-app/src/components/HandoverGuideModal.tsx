"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  BookOpen,
  CheckCircle2,
  KeyRound,
  Layers,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

type GuideTab = "daily" | "roles" | "tokens";

interface HandoverGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export default function HandoverGuideModal({
  open,
  onClose,
}: HandoverGuideModalProps) {
  const [tab, setTab] = useState<GuideTab>("daily");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="handover-guide-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="bg-[#29282c] border border-white/15 rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl text-[#f0f2f0] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-white/10 flex items-center justify-between gap-3 bg-[#222124]/80">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#379777]/15 border border-[#379777]/35 text-[#379777]">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 id="handover-guide-title" className="text-sm sm:text-base font-semibold text-white">
                Panduan Penggunaan &amp; Serah Terima Tim
              </h2>
              <p className="text-[11px] text-[#a4a8b0]">
                Ringkasan cepat operasional Command Center Humas Kantah Tangsel
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan"
            className="p-1.5 rounded-full text-[#a4a8b0] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="px-5 sm:px-6 pt-3.5 pb-2 border-b border-white/10 flex flex-wrap gap-2 bg-[#222124]/40">
          {(
            [
              { id: "daily", label: "Alur Kerja Harian", Icon: Layers },
              { id: "roles", label: "Akun & Hak Akses", Icon: Users },
              { id: "tokens", label: "Perawatan Token API", Icon: KeyRound },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer border ${
                tab === id
                  ? "bg-[#f0f2f0] text-[#222124] border-[#f0f2f0]"
                  : "bg-white/5 text-[#c8cac8] border-white/10 hover:bg-white/10"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs text-[#d4d4dc] leading-relaxed">
          {tab === "daily" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-[#379777]/20 text-emerald-300 font-mono text-[10px]">
                    1
                  </span>
                  Pantau &amp; Saring Berita (Layar Portal Web)
                </p>
                <p className="text-[#b8bcc4]">
                  Klik <strong>Update Radar</strong> untuk menarik berita terbaru dari Google News, Bing News, dan daftar portal lokal Tangsel. Berita negatif kategori <strong>Tinggi</strong> selalu diletakkan di paling atas. Setelah ditindaklanjuti, klik tombol <strong>Selesai</strong> agar pindah ke tab Arsip Selesai.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-[#379777]/20 text-emerald-300 font-mono text-[10px]">
                    2
                  </span>
                  Catat Aduan / Berita Secara Manual &amp; Rekap ke Pimpinan
                </p>
                <p className="text-[#b8bcc4]">
                  Bila ada aduan dari WhatsApp, SP4N LAPOR!, atau tautan yang belum terdeteksi otomatis, klik tombol <strong>Manual</strong>. Untuk melaporkan rekap harian ke Kepala Kantor, klik <strong>WA Pimpinan</strong> lalu klik <strong>Salin ke WhatsApp</strong>, atau klik <strong>CSV</strong> untuk unduh Excel.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-fuchsia-500/20 text-fuchsia-300 font-mono text-[10px]">
                    3
                  </span>
                  Pantau Mention Publik, Link Manual &amp; Google Review (Layar Socmed &amp; Review)
                </p>
                <p className="text-[#b8bcc4]">
                  Halaman <strong>Socmed &amp; Review</strong> menghimpun mention publik lintas 6 medsos (IG, Threads, YouTube, Facebook, TikTok, X) dan ulasan bintang 1 Google Maps melalui <strong>1 API key Serper.dev</strong>, ditambah tab <strong>Pantauan Manual</strong> untuk menempel tautan khusus. Laporan tersedia dalam format <strong>Briefing WA</strong>, <strong>Excel (.xlsx)</strong>, dan <strong>Cetak PDF</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-mono text-[10px]">
                    4
                  </span>
                  Analitik Isu, Aktor &amp; Peta Jejaring (Layar Analytic &amp; Intelijen)
                </p>
                <p className="text-[#b8bcc4]">
                  Gunakan menu <strong>Analytic &amp; Intelijen</strong> untuk melihat tren harian, deteksi lonjakan isu, pemetaan aktor aktif, jejaring SNA, dan pencarian arsip berita maupun mention di PostgreSQL.
                </p>
              </div>
            </div>
          )}

          {tab === "roles" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-semibold text-emerald-200">
                    Dua Cara Masuk di Halaman Login
                  </p>
                  <p className="text-[#d4e8df]">
                    <strong>1. Mode Kode Instansi:</strong> masukkan sandi bersama sesuai role (Admin / Operator / Pimpinan).<br />
                    <strong>2. Mode Email Akun Tim:</strong> klik <em>&ldquo;Masuk dengan Email Akun&rdquo;</em> jika Admin sudah membuatkan akun pribadi di menu <strong>Akun</strong>.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-amber-400/30 bg-[#222124]/75 p-3.5 space-y-1">
                  <span className="inline-block text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-200 border border-amber-400/35">
                    ADMIN
                  </span>
                  <p className="text-[#b8bcc4] pt-1">
                    Akses penuh: tambah/hapus akun tim di <code>/akun</code>, ganti role, reset sandi, serta perbarui token API IG/FB/Threads.
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-400/30 bg-[#222124]/75 p-3.5 space-y-1">
                  <span className="inline-block text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-400/35">
                    OPERATOR
                  </span>
                  <p className="text-[#b8bcc4] pt-1">
                    Kerja harian Humas: scan berita, input manual, tandai selesai, kelola daftar portal, dan mirror post FB.
                  </p>
                </div>

                <div className="rounded-xl border border-white/20 bg-[#222124]/75 p-3.5 space-y-1">
                  <span className="inline-block text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-[#e2e2ea] border border-white/20">
                    VIEWER (PIMPINAN)
                  </span>
                  <p className="text-[#b8bcc4] pt-1">
                    Mode baca saja: memantau seluruh dashboard, melihat notifikasi, dan menyalin ringkasan WA atau mengunduh CSV tanpa mengubah data.
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-[#a4a8b0]">
                Tips serah-terima: Sebelum pegawai lama pindah tugas, buat akun <strong>ADMIN</strong> baru untuk penggantinya di menu <strong>Akun</strong> dan pastikan pengganti sudah mencoba login dengan akun tersebut.
              </p>
            </div>
          )}

          {tab === "tokens" && (
            <div className="space-y-3">
              <p className="text-[#b8bcc4]">
                Command Center menggunakan arsitektur <strong>Jalur A (ringan &amp; minim perawatan)</strong>: berita portal ditarik lewat <strong>RSS gratis</strong> tanpa API key, sedangkan mention publik medsos &amp; Google Review ★1 cukup memakai <strong>1 API key (Serper.dev)</strong>.
              </p>

              <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4 space-y-1.5">
                <p className="font-semibold text-emerald-200">Serper.dev (1 Key Utama — Wajib untuk Medsos &amp; Review)</p>
                <p className="text-[#d4e8df]">
                  Atur atau ganti key melalui menu <strong>Pengaturan API (Serper &amp; AI)</strong>. Sinkronisasi berjalan otomatis 2× sehari (cooldown 12 jam) agar kuota gratis 2.500 kredit tahan lama.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white">Gemini AI (Opsional)</p>
                <p className="text-[#b8bcc4]">
                  Bila <code>GEMINI_API_KEY</code> diisi di menu <strong>Pengaturan API (Serper &amp; AI)</strong>, sentimen dan wilayah Kaswil 1–6 diperhalus otomatis oleh AI. Bila dikosongkan, klasifikasi rule-based lokal tetap berjalan penuh.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white">Integrasi Legacy (Dinonaktifkan di UI &amp; Scheduler)</p>
                <p className="text-[#b8bcc4]">
                  Token Meta (Instagram, Facebook Page, Threads) dan YouTube API tidak lagi wajib dirawat. Untuk membalas komentar akun resmi, gunakan <strong>Meta Business Suite</strong> dan <strong>YouTube Studio</strong> secara langsung.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-white/10 flex items-center justify-between gap-3 bg-[#222124]/80">
          <span className="text-[11px] text-[#9ea3ad] flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#379777]" />
            Tersedia di seluruh layar Command Center
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-full bg-[#f0f2f0] hover:bg-white text-[#222124] text-xs font-semibold cursor-pointer"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
