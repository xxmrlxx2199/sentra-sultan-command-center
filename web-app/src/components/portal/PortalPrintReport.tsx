"use client";

import React from "react";
import { classifyNewsKaswil } from "@/lib/kaswil-classification";
import {
  buildPortalReportSummary,
  type PortalReportMeta,
} from "@/lib/portal-report-export";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime } from "@/lib/wib-time";
import type { NewsItem } from "@/types/news";

interface PortalPrintReportProps {
  items: NewsItem[];
  meta: PortalReportMeta;
}

export default function PortalPrintReport({
  items,
  meta,
}: PortalPrintReportProps) {
  const summary = buildPortalReportSummary(items);

  return (
    <div className="hidden print:block bg-white text-slate-900 font-sans text-[11px] leading-snug">
      {/* KOP LAPORAN RESMI */}
      <header className="border-b-2 border-slate-900 pb-3 mb-4">
        <p className="text-[10px] uppercase tracking-[0.16em] text-slate-600 font-semibold">
          Kementerian Agraria dan Tata Ruang / Badan Pertanahan Nasional
        </p>
        <h1 className="text-base font-bold text-slate-950 mt-0.5">
          LAPORAN REKAPITULASI MEDIA &amp; SENTIMEN PUBLIK
        </h1>
        <p className="text-xs font-medium text-slate-700">
          Kantor Pertanahan Kota Tangerang Selatan
        </p>
        <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-[10px] text-slate-700 bg-slate-50 border border-slate-200 rounded p-2">
          <div>
            <span className="font-semibold text-slate-900">Periode:</span> {meta.periodLabel}
          </div>
          <div>
            <span className="font-semibold text-slate-900">Wilayah:</span> {meta.kaswilLabel}
          </div>
          <div>
            <span className="font-semibold text-slate-900">Status / Kanal:</span> {meta.statusLabel} • {meta.scopeLabel}
          </div>
          <div>
            <span className="font-semibold text-slate-900">Waktu Cetak:</span> {meta.generatedAtLabel}
          </div>
        </div>
      </header>

      {/* BAGIAN 1: REKAP JUMLAH TOTAL PER SENTIMEN */}
      <section className="mb-4 break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">
          1. Ringkasan Jumlah Total per Sentimen
        </h2>
        <div className="grid grid-cols-4 gap-2 mb-2.5">
          <div className="border border-slate-300 rounded p-2 bg-slate-50">
            <div className="text-[10px] text-slate-600">Total Berita</div>
            <div className="text-lg font-bold text-slate-950">{summary.total}</div>
            <div className="text-[9px] text-slate-600">
              Lokal: {summary.lokal} | Nas: {summary.nasional} | Sos: {summary.sosmed}
            </div>
          </div>
          <div className="border border-emerald-300 rounded p-2 bg-emerald-50">
            <div className="text-[10px] font-semibold text-emerald-800">Positif</div>
            <div className="text-lg font-bold text-emerald-900">{summary.positif}</div>
            <div className="text-[9px] text-emerald-700">
              {summary.total > 0 ? Math.round((summary.positif / summary.total) * 100) : 0}% dari total
            </div>
          </div>
          <div className="border border-slate-300 rounded p-2 bg-white">
            <div className="text-[10px] font-semibold text-slate-700">Netral</div>
            <div className="text-lg font-bold text-slate-900">{summary.netral}</div>
            <div className="text-[9px] text-slate-600">
              {summary.total > 0 ? Math.round((summary.netral / summary.total) * 100) : 0}% dari total
            </div>
          </div>
          <div className="border border-rose-300 rounded p-2 bg-rose-50">
            <div className="text-[10px] font-semibold text-rose-800">Negatif (Perhatian)</div>
            <div className="text-lg font-bold text-rose-900">{summary.negatif}</div>
            <div className="text-[9px] text-rose-700">
              Tinggi: {summary.negatifTinggi} | Sedang: {summary.negatifSedang} | Rendah: {summary.negatifRendah}
            </div>
          </div>
        </div>
      </section>

      {/* BAGIAN 2: SEBARAN PER KASI WILAYAH */}
      <section className="mb-5 break-inside-avoid">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">
          2. Sebaran Sentimen per Kasi Wilayah (Kaswil 1–6)
        </h2>
        <table className="w-full border-collapse border border-slate-300 text-[10px]">
          <thead>
            <tr className="bg-slate-800 text-white text-left">
              <th className="border border-slate-300 px-2 py-1">Wilayah</th>
              <th className="border border-slate-300 px-2 py-1">Kecamatan Cakupan</th>
              <th className="border border-slate-300 px-2 py-1 text-right">Positif</th>
              <th className="border border-slate-300 px-2 py-1 text-right">Netral</th>
              <th className="border border-slate-300 px-2 py-1 text-right">Negatif</th>
              <th className="border border-slate-300 px-2 py-1 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {summary.kaswilBreakdown.map((row) => (
              <tr key={row.key} className="odd:bg-white even:bg-slate-50">
                <td className="border border-slate-300 px-2 py-1 font-semibold">{row.label}</td>
                <td className="border border-slate-300 px-2 py-1 text-slate-700">
                  {row.kecamatanSummary}
                </td>
                <td className="border border-slate-300 px-2 py-1 text-right">{row.positif}</td>
                <td className="border border-slate-300 px-2 py-1 text-right">{row.netral}</td>
                <td className="border border-slate-300 px-2 py-1 text-right">{row.negatif}</td>
                <td className="border border-slate-300 px-2 py-1 text-right font-bold">{row.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* BAGIAN 3: DAFTAR BERITA & LINK TAUTAN */}
      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 mb-2">
          3. Daftar Berita &amp; Tautan Sumber ({items.length} Berita)
        </h2>
        <table className="w-full border-collapse border border-slate-300 text-[9.5px]">
          <thead>
            <tr className="bg-slate-800 text-white text-left">
              <th className="border border-slate-300 px-1.5 py-1 w-7 text-center">No</th>
              <th className="border border-slate-300 px-1.5 py-1 w-24">Tanggal &amp; Media</th>
              <th className="border border-slate-300 px-1.5 py-1 w-24">Wilayah</th>
              <th className="border border-slate-300 px-1.5 py-1 w-20">Sentimen</th>
              <th className="border border-slate-300 px-1.5 py-1">Judul &amp; Tautan Berita</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={5} className="border border-slate-300 px-3 py-4 text-center text-slate-600">
                  Tidak ada berita pada filter periode dan wilayah yang dipilih.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const kw = classifyNewsKaswil(item);
                const safeUrl = sanitizeExternalHttpUrl(item.sourceUrl);
                const sentText =
                  item.sentiment === "positif"
                    ? "Positif"
                    : item.sentiment === "netral"
                      ? "Netral"
                      : `Negatif (${item.severity})`;

                return (
                  <tr key={`${item.id}-${idx}`} className="break-inside-avoid align-top odd:bg-white even:bg-slate-50/70">
                    <td className="border border-slate-300 px-1.5 py-1.5 text-center font-medium">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="font-medium text-slate-900">{formatDmyDateTime(item.publishedAt)}</div>
                      <div className="text-slate-600">{item.sourceName}</div>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5 font-medium text-slate-800">
                      {kw.badgeLabel}
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <span
                        className={`font-semibold ${
                          item.sentiment === "positif"
                            ? "text-emerald-800"
                            : item.sentiment === "negatif"
                              ? "text-rose-800"
                              : "text-slate-700"
                        }`}
                      >
                        {sentText}
                      </span>
                    </td>
                    <td className="border border-slate-300 px-1.5 py-1.5">
                      <div className="font-semibold text-slate-950">{item.title}</div>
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
                      {item.followUpNote && (
                        <div className="text-[9px] text-slate-700 mt-0.5 italic">
                          Catatan: {item.followUpNote}
                        </div>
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
