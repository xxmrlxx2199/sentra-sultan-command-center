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
                  Pantau Komentar &amp; Mirror Konten (Layar Socmed)
                </p>
                <p className="text-[#b8bcc4]">
                  Tab <strong>Live Notifikasi</strong> menggabungkan komentar dan pertumbuhan pengikut/like dari Instagram, Threads, dan YouTube secara real-time. Untuk menerbitkan ulang konten IG ke Facebook Page, buka tab <strong>Kanal, Token &amp; Pantauan</strong> lalu klik <strong>Mirror / Post</strong> pada kartu Facebook Page.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-mono text-[10px]">
                    4
                  </span>
                  Audit Ulasan Bintang 1 (Layar Review)
                </p>
                <p className="text-[#b8bcc4]">
                  Buka menu <strong>Review</strong> untuk menyaring arsip ulasan bintang 1 Google Maps per tahun dan topik, lalu salin draf jawaban resmi Humas yang sudah disiapkan.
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
                Bila salah satu kartu di halaman <strong>Socmed</strong> berubah status menjadi{" "}
                <span className="text-rose-300 font-semibold">PERLU TOKEN</span> (biasanya karena perubahan sandi akun Facebook atau masa akses data 90 hari Meta habis), Admin dapat memperbaruinya langsung tanpa menyentuh kode:
              </p>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white">Facebook Page (`494470480412968`)</p>
                <p className="text-[#b8bcc4]">
                  Buka <strong>Meta Business Suite → Business Settings → Users → System Users</strong> (disarankan agar tidak terikat akun pribadi) atau Graph API Explorer untuk app <em>Command Center Humas Tangsel</em>. Pastikan izin <code>pages_show_list</code>, <code>pages_read_engagement</code>, dan <code>pages_manage_posts</code> aktif, lalu tempel di menu <strong>Socmed → Kanal, Token &amp; Pantauan → Atur (Facebook)</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white">Instagram (`@kantahtangsel`) &amp; Threads</p>
                <p className="text-[#b8bcc4]">
                  Token Threads diperpanjang otomatis setiap 15 hari oleh server. Untuk Instagram, buka <strong>Socmed → Kanal, Token &amp; Pantauan → Diagnosa &amp; Token IG</strong>, tempel <code>META_ACCESS_TOKEN</code> baru lalu klik <strong>Verifikasi &amp; Simpan</strong>.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#222124]/75 p-4 space-y-1.5">
                <p className="font-semibold text-white">YouTube Data API v3</p>
                <p className="text-[#b8bcc4]">
                  Menggunakan <code>YOUTUBE_API_KEY</code> dari Google Cloud Console di file <code>.env.local</code> server (tidak kedaluwarsa selama project &amp; kuota aktif).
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
