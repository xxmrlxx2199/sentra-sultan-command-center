"use client";

import React from "react";
import type { SocmedReportInput } from "@/lib/portal-report-export";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime } from "@/lib/wib-time";

interface SocmedPrintReportProps {
  report: SocmedReportInput;
}

export default function SocmedPrintReport({ report }: SocmedPrintReportProps) {
  const totalAlerts = report.feedRows.filter((r) => r.isAlert).length;
  const followUpReviews = report.googleReviews.filter(
    (r) => r.status === "perlu_tindak_lanjut"
  ).length;

  return (
    <div className="hidden print:block bg-white text-slate-900 font-sans text-[11px] leading-snug">
      {/* KOP LAPORAN RESMI */}
      <header className="border-b-2 border-slate-900 pb-3 mb-4">
        <p className="text-[10px] uppercase tracking-[0.16em] text-slate-600 font-semibold">
          Kementerian Agraria dan Tata Ruang / Badan Pertanahan Nasional
        </p>
        <h1 className="text-base font-bold text-slate-950 mt-0.5">
          LAPORAN REKAPITULASI MEDIA SOSIAL &amp; GOOGLE REVIEW
        </h1>
        <p className="text-xs font-medium text-slate-700">
          Kantor Pertanahan Kota Tangerang Selatan
        </p>
        <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-[10px] text-slate-700 bg-slate-50 border border-slate-200 rounded p-2">
          <div>
            <span className="font-semibold text-slate-900">Cakupan Filter:</span> {report.filterLabel}
          </div>
          <div>
            <span className="font-semibold text-slate-900">Waktu Cetak:</span> {report.generatedAtLabel}
          </div>
        </div>
      </header>

      {/* BAGIAN 1: RINGKASAN EKSEKUTIF */}
      <section className="mb-4 break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">
          1. Ringkasan Eksekutif
        </h2>
        <div className="grid grid-cols-4 gap-2">
          <div className="border border-slate-300 rounded p-2 bg-slate-50">
            <div className="text-[10px] text-slate-600">Total Kanal</div>
            <div className="text-lg font-bold text-slate-950">
              {report.channelRows.length.toLocaleString("id-ID")}
            </div>
            <div className="text-[9px] text-slate-600">6 Sosmed + Google Review</div>
          </div>
          <div className="border border-slate-300 rounded p-2 bg-white">
            <div className="text-[10px] font-semibold text-slate-700">Komentar &amp; Pantauan</div>
            <div className="text-lg font-bold text-slate-950">
              {report.feedRows.length.toLocaleString("id-ID")}
            </div>
            <div className="text-[9px] text-slate-600">Sesuai cakupan filter aktif</div>
          </div>
          <div className="border border-rose-300 rounded p-2 bg-rose-50">
            <div className="text-[10px] font-semibold text-rose-800">Perlu Perhatian (Alert)</div>
            <div className="text-lg font-bold text-rose-900">
              {totalAlerts.toLocaleString("id-ID")}
            </div>
            <div className="text-[9px] text-rose-700">Komentar / mention / post alert</div>
          </div>
          <div className="border border-amber-300 rounded p-2 bg-amber-50">
            <div className="text-[10px] font-semibold text-amber-800">Google Review ★1</div>
            <div className="text-lg font-bold text-amber-900">
              {report.googleReviews.length.toLocaleString("id-ID")}
            </div>
            <div className="text-[9px] text-amber-700">
              Perlu Tindak Lanjut: {followUpReviews.toLocaleString("id-ID")}
            </div>
          </div>
        </div>
      </section>

      {/* BAGIAN 2: REKAPITULASI KANAL SOSMED & GOOGLE REVIEW */}
      <section className="mb-5 break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">
          2. Rekapitulasi 7 Kanal Sosmed &amp; Google Review
        </h2>
        <table className="w-full border-collapse border border-slate-300 text-[9.5px]">
          <thead>
            <tr className="bg-slate-800 text-white text-left">
              <th className="border border-slate-300 px-2 py-1">Kanal</th>
              <th className="border border-slate-300 px-2 py-1">Akun / Sumber</th>
              <th className="border border-slate-300 px-2 py-1">Status</th>
              <th className="border border-slate-300 px-2 py-1 text-right">Pengikut / Total</th>
              <th className="border border-slate-300 px-2 py-1 text-right">Komentar / Pantauan</th>
              <th className="border border-slate-300 px-2 py-1 text-right">Alert</th>
              <th className="border border-slate-300 px-2 py-1">Keterangan</th>
            </tr>
          </thead>
          <tbody>
            {report.channelRows.map((row) => (
              <tr key={row.channel} className="odd:bg-white even:bg-slate-50">
                <td className="border border-slate-300 px-2 py-1 font-semibold">{row.channel}</td>
                <td className="border border-slate-300 px-2 py-1 text-slate-700">{row.account}</td>
                <td className="border border-slate-300 px-2 py-1">{row.status}</td>
                <td className="border border-slate-300 px-2 py-1 text-right">
                  {row.audienceOrTotal.toLocaleString("id-ID")}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-right">
                  {row.commentOrTrackedCount.toLocaleString("id-ID")}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-right font-semibold">
                  {row.alertCount.toLocaleString("id-ID")}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-slate-700">{row.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* BAGIAN 3: DAFTAR KOMENTAR, MENTION & PANTAUAN */}
      <section className="mb-5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">
          3. Daftar Komentar, Mention &amp; Pantauan ({report.feedRows.length})
        </h2>
        <table className="w-full border-collapse border border-slate-300 text-[9.5px]">
          <thead>
            <tr className="bg-slate-800 text-white text-left">
              <th className="border border-slate-300 px-1.5 py-1 w-7 text-center">No</th>
              <th className="border border-slate-300 px-1.5 py-1 w-24">Waktu &amp; Platform</th>
              <th className="border border-slate-300 px-1.5 py-1 w-28">Jenis &amp; Akun</th>
              <th className="border border-slate-300 px-1.5 py-1 w-20">Atensi</th>
              <th className="border border-slate-300 px-1.5 py-1">Isi Komentar / Konten &amp; Tautan</th>
            </tr>
          </thead>
          <tbody>
            {report.feedRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-slate-300 px-3 py-4 text-center text-slate-600">
                  Tidak ada komentar atau pantauan pada filter yang dipilih.
                </td>
              </tr>
            ) : (
              report.feedRows.map((row, idx) => {
                const safeUrl = sanitizeExternalHttpUrl(row.url);
                return (
                  <tr
                    key={`${row.platform}-${row.actor}-${row.timestamp}-${idx}`}
                    className="break-inside-avoid align-top odd:bg-white even:bg-slate-50/70"
                  >
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center font-medium">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="font-medium text-slate-900">{formatDmyDateTime(row.timestamp) || "-"}</div>
                      <div className="text-slate-600">{row.platform}</div>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="font-medium text-slate-900">{row.kind}</div>
                      <div className="text-slate-600 break-words">{row.actor || "-"}</div>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <span
                        className={
                          row.isAlert
                            ? "font-semibold text-rose-800"
                            : "text-slate-700"
                        }
                      >
                        {row.isAlert ? "Perlu Perhatian" : "Normal"}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="text-slate-950">{row.text || "-"}</div>
                      {row.context && row.context !== "-" && (
                        <div className="text-[9px] text-slate-600 mt-0.5 italic">
                          Konteks: {row.context}
                        </div>
                      )}
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 underline break-all block mt-0.5"
                        >
                          {safeUrl}
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      {/* BAGIAN 4: ARSIP AUDIT GOOGLE REVIEW ★1 */}
      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">
          4. Arsip Audit Google Review ★1 ({report.googleReviews.length})
        </h2>
        <table className="w-full border-collapse border border-slate-300 text-[9.5px]">
          <thead>
            <tr className="bg-slate-800 text-white text-left">
              <th className="border border-slate-300 px-1.5 py-1 w-7 text-center">No</th>
              <th className="border border-slate-300 px-1.5 py-1 w-24">Tahun &amp; Tanggal</th>
              <th className="border border-slate-300 px-1.5 py-1 w-28">Pengulas &amp; Kategori</th>
              <th className="border border-slate-300 px-1.5 py-1 w-24">Status</th>
              <th className="border border-slate-300 px-1.5 py-1">Ulasan, Rekomendasi &amp; Tautan</th>
            </tr>
          </thead>
          <tbody>
            {report.googleReviews.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-slate-300 px-3 py-4 text-center text-slate-600">
                  Tidak ada data ulasan Google Review.
                </td>
              </tr>
            ) : (
              report.googleReviews.map((rev, idx) => {
                const safeUrl = sanitizeExternalHttpUrl(rev.reviewUrl);
                const statusLabel =
                  rev.status === "perlu_tindak_lanjut"
                    ? "Perlu Tindak Lanjut"
                    : rev.status === "terverifikasi"
                      ? "Terverifikasi"
                      : "Selesai";

                return (
                  <tr
                    key={`${rev.id}-${idx}`}
                    className="break-inside-avoid align-top odd:bg-white even:bg-slate-50/70"
                  >
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center font-medium">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="font-semibold text-slate-900">{rev.year}</div>
                      <div className="text-slate-600">{formatDmyDateTime(rev.dateStr)}</div>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="font-medium text-slate-900">{rev.author}</div>
                      <div className="text-slate-600">{rev.category}</div>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <span
                        className={
                          rev.status === "perlu_tindak_lanjut"
                            ? "font-semibold text-amber-800"
                            : "text-slate-700"
                        }
                      >
                        {statusLabel}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="text-slate-950">{rev.reviewText}</div>
                      {rev.recommendedAction && (
                        <div className="text-[9px] text-slate-700 mt-0.5 italic">
                          Rekomendasi: {rev.recommendedAction}
                        </div>
                      )}
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-700 underline break-all block mt-0.5"
                        >
                          {safeUrl}
                        </a>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
