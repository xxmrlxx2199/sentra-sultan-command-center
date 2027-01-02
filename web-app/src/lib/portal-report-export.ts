import {
  classifyNewsKaswil,
  KASWIL_DEFINITIONS,
  type KaswilNumber,
} from "@/lib/kaswil-classification";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatDmyDateTime } from "@/lib/wib-time";
import type { GoogleReviewItem, NewsItem } from "@/types/news";

export interface KaswilSentimentRow {
  key: string;
  label: string;
  kecamatanSummary: string;
  positif: number;
  netral: number;
  negatif: number;
  total: number;
}

export interface PortalReportSummary {
  total: number;
  positif: number;
  netral: number;
  negatif: number;
  negatifTinggi: number;
  negatifSedang: number;
  negatifRendah: number;
  lokal: number;
  nasional: number;
  sosmed: number;
  kaswilBreakdown: KaswilSentimentRow[];
}

export interface PortalReportMeta {
  periodLabel: string;
  kaswilLabel: string;
  scopeLabel: string;
  statusLabel: string;
  generatedAtLabel: string;
}

export interface SocmedChannelSummaryRow {
  channel: string;
  account: string;
  status: string;
  audienceOrTotal: number;
  commentOrTrackedCount: number;
  alertCount: number;
  note: string;
}

export interface SocmedFeedExportRow {
  timestamp: string;
  platform: string;
  kind: string;
  actor: string;
  isAlert: boolean;
  text: string;
  context: string;
  url: string;
}

export interface SocmedReportInput {
  generatedAtLabel: string;
  filterLabel: string;
  channelRows: SocmedChannelSummaryRow[];
  feedRows: SocmedFeedExportRow[];
  googleReviews: GoogleReviewItem[];
}

export function buildPortalReportSummary(items: NewsItem[]): PortalReportSummary {
  const kaswilMap = new Map<KaswilNumber, { positif: number; netral: number; negatif: number; total: number }>();
  for (const def of KASWIL_DEFINITIONS) {
    kaswilMap.set(def.id, { positif: 0, netral: 0, negatif: 0, total: 0 });
  }
  const umumBucket = { positif: 0, netral: 0, negatif: 0, total: 0 };

  let positif = 0;
  let netral = 0;
  let negatifTinggi = 0;
  let negatifSedang = 0;
  let negatifRendah = 0;
  let lokal = 0;
  let nasional = 0;
  let sosmed = 0;

  for (const item of items) {
    if (item.sentiment === "positif") positif++;
    else if (item.sentiment === "netral") netral++;
    else if (item.sentiment === "negatif") {
      if (item.severity === "tinggi") negatifTinggi++;
      else if (item.severity === "sedang") negatifSedang++;
      else negatifRendah++;
    }

    const scope = item.mediaScope || (item.platform === "Portal Berita" ? "lokal" : "sosmed");
    if (scope === "lokal") lokal++;
    else if (scope === "nasional") nasional++;
    else sosmed++;

    const kw = classifyNewsKaswil(item);
    if (kw.isGeneralCity) {
      umumBucket.total++;
      if (item.sentiment === "positif") umumBucket.positif++;
      else if (item.sentiment === "netral") umumBucket.netral++;
      else umumBucket.negatif++;
    } else {
      for (const k of kw.kaswils) {
        const b = kaswilMap.get(k);
        if (!b) continue;
        b.total++;
        if (item.sentiment === "positif") b.positif++;
        else if (item.sentiment === "netral") b.netral++;
        else b.negatif++;
      }
    }
  }

  const kaswilBreakdown: KaswilSentimentRow[] = [
    ...KASWIL_DEFINITIONS.map((def) => {
      const b = kaswilMap.get(def.id) || { positif: 0, netral: 0, negatif: 0, total: 0 };
      return {
        key: String(def.id),
        label: def.code,
        kecamatanSummary: def.shortLabel,
        ...b,
      };
    }),
    {
      key: "umum",
      label: "Kota / Umum",
      kecamatanSummary: "Lintas Kaswil & Kebijakan Kota Tangsel",
      ...umumBucket,
    },
  ];

  return {
    total: items.length,
    positif,
    netral,
    negatif: negatifTinggi + negatifSedang + negatifRendah,
    negatifTinggi,
    negatifSedang,
    negatifRendah,
    lokal,
    nasional,
    sosmed,
    kaswilBreakdown,
  };
}

function escapeXmlText(raw: string): string {
  // Strip XML-illegal control characters except tab/newline/carriage return
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
  return cleaned
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizeSpreadsheetString(raw: unknown): string {
  const str = String(raw ?? "").replace(/\0/g, "");
  return /^[\s]*[=+\-@\t\r]/.test(str) ? `'${str}` : str;
}

function colLetters(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function strCell(ref: string, value: unknown, styleId: number, skipFormulaEscape = false): string {
  const safeVal = skipFormulaEscape
    ? String(value ?? "").replace(/\0/g, "")
    : sanitizeSpreadsheetString(value);
  return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escapeXmlText(safeVal)}</t></is></c>`;
}

function numCell(ref: string, value: number, styleId: number): string {
  const safeNum = Number.isFinite(value) ? value : 0;
  return `<c r="${ref}" s="${styleId}" t="n"><v>${safeNum}</v></c>`;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildStoredZip(files: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = encoder.encode(file.content);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed 2.0
    lv.setUint16(6, 0x0800, true); // UTF-8 filename
    lv.setUint16(8, 0, true); // method 0 (STORE)
    lv.setUint16(10, 0, true); // time
    lv.setUint16(12, 0x5421, true); // date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of localParts) {
    out.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    out.set(part, pos);
    pos += part.length;
  }
  out.set(eocd, pos);
  return out;
}

const SHARED_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="10"/><name val="Calibri"/></font>
    <font><b/><sz val="12"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><u/><sz val="10"/><color rgb="FF0563C1"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
  </cellXfs>
</styleSheet>`;

function buildXlsxZip(
  sheets: Array<{ name: string; xml: string; linkRelsXml?: string }>
): Uint8Array {
  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `  <Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join("\n");

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheetOverrides}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const sheetNodes = sheets
    .map(
      (s, i) =>
        `    <sheet name="${escapeXmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join("\n");

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
${sheetNodes}
  </sheets>
</workbook>`;

  const sheetRels = sheets
    .map(
      (_, i) =>
        `  <Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join("\n");

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheetRels}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipFiles: Array<{ name: string; content: string }> = [
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "xl/workbook.xml", content: workbookXml },
    { name: "xl/_rels/workbook.xml.rels", content: workbookRelsXml },
    { name: "xl/styles.xml", content: SHARED_STYLES_XML },
  ];

  sheets.forEach((s, i) => {
    zipFiles.push({ name: `xl/worksheets/sheet${i + 1}.xml`, content: s.xml });
    if (s.linkRelsXml) {
      zipFiles.push({
        name: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`,
        content: s.linkRelsXml,
      });
    }
  });

  return buildStoredZip(zipFiles);
}

/**
 * Generates a genuine 2-sheet OpenXML `.xlsx` workbook:
 * - Sheet 1: Rekap Sentimen (totals by sentiment & breakdown by Kaswil 1-6)
 * - Sheet 2: Daftar & Link Berita (full rows with clickable external URLs)
 */
export function generatePortalExcelBytes(
  items: NewsItem[],
  meta: PortalReportMeta
): Uint8Array {
  const summary = buildPortalReportSummary(items);

  // Sheet 1: Rekap Sentimen & Kaswil
  const s1Rows: string[] = [];
  const pushS1 = (rowIdx: number, cellsXml: string) => {
    s1Rows.push(`<row r="${rowIdx}">${cellsXml}</row>`);
  };

  pushS1(1, strCell("A1", "REKAPITULASI PANTAUAN BERITA & SENTIMEN PUBLIK", 1));
  pushS1(2, strCell("A2", "Kantor Pertanahan Kota Tangerang Selatan (ATR/BPN)", 1));
  pushS1(3, `${strCell("A3", "Periode", 5)}${strCell("B3", meta.periodLabel, 3)}${strCell("C3", "Wilayah", 5)}${strCell("D3", meta.kaswilLabel, 3)}`);
  pushS1(4, `${strCell("A4", "Status / Kanal", 5)}${strCell("B4", `${meta.statusLabel} • ${meta.scopeLabel}`, 3)}${strCell("C4", "Dicetak", 5)}${strCell("D4", meta.generatedAtLabel, 3)}`);

  pushS1(6, strCell("A6", "A. RINGKASAN TOTAL PER SENTIMEN", 1));
  pushS1(7, `${strCell("A7", "Kategori Sentimen", 2)}${strCell("B7", "Jumlah Berita", 2)}${strCell("C7", "Keterangan", 2)}`);
  pushS1(8, `${strCell("A8", "Positif", 3)}${numCell("B8", summary.positif, 3)}${strCell("C8", "Capaian, penghargaan, layanan mandiri, apresiasi", 3)}`);
  pushS1(9, `${strCell("A9", "Netral", 3)}${numCell("B9", summary.netral, 3)}${strCell("C9", "Publikasi kegiatan, agenda, atau pemberitaan berimbang", 3)}`);
  pushS1(10, `${strCell("A10", "Negatif (Total)", 3)}${numCell("B10", summary.negatif, 3)}${strCell("C10", `Tinggi: ${summary.negatifTinggi} | Sedang: ${summary.negatifSedang} | Rendah: ${summary.negatifRendah}`, 3)}`);
  pushS1(11, `${strCell("A11", "  - Perhatian Tinggi", 3)}${numCell("B11", summary.negatifTinggi, 3)}${strCell("C11", "Prioritas atensi pimpinan & koordinasi tindak lanjut", 3)}`);
  pushS1(12, `${strCell("A12", "  - Perhatian Sedang", 3)}${numCell("B12", summary.negatifSedang, 3)}${strCell("C12", "Pemantauan intensif / klarifikasi berkala", 3)}`);
  pushS1(13, `${strCell("A13", "  - Perhatian Rendah", 3)}${numCell("B13", summary.negatifRendah, 3)}${strCell("C13", "Catatan ringan / aspirasi layanan", 3)}`);
  pushS1(14, `${strCell("A14", "TOTAL KESELURUHAN BERITA", 5)}${numCell("B14", summary.total, 5)}${strCell("C14", `Lokal: ${summary.lokal} | Nasional: ${summary.nasional} | Sosmed: ${summary.sosmed}`, 5)}`);

  pushS1(16, strCell("A16", "B. SEBARAN BERITA PER KASI WILAYAH (KASWIL 1-6)", 1));
  pushS1(
    17,
    `${strCell("A17", "Wilayah", 2)}${strCell("B17", "Kecamatan Cakupan", 2)}${strCell("C17", "Positif", 2)}${strCell("D17", "Netral", 2)}${strCell("E17", "Negatif", 2)}${strCell("F17", "Total", 2)}`
  );

  summary.kaswilBreakdown.forEach((kwRow, idx) => {
    const r = 18 + idx;
    pushS1(
      r,
      `${strCell(`A${r}`, kwRow.label, 3)}${strCell(`B${r}`, kwRow.kecamatanSummary, 3)}${numCell(`C${r}`, kwRow.positif, 3)}${numCell(`D${r}`, kwRow.netral, 3)}${numCell(`E${r}`, kwRow.negatif, 3)}${numCell(`F${r}`, kwRow.total, 5)}`
    );
  });

  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="28" customWidth="1"/>
    <col min="2" max="2" width="34" customWidth="1"/>
    <col min="3" max="3" width="44" customWidth="1"/>
    <col min="4" max="4" width="22" customWidth="1"/>
    <col min="5" max="5" width="14" customWidth="1"/>
    <col min="6" max="6" width="14" customWidth="1"/>
  </cols>
  <sheetData>${s1Rows.join("")}</sheetData>
</worksheet>`;

  // Sheet 2: Daftar & Link Berita
  const s2Headers = [
    "No",
    "Tanggal Publikasi",
    "Wilayah Kaswil",
    "Kecamatan / Kelurahan Terdeteksi",
    "Sentimen",
    "Atensi",
    "Lingkup",
    "Sumber / Media",
    "Judul Berita",
    "Link Berita (URL)",
    "Rekomendasi Humas",
  ];

  const s2Rows: string[] = [];
  const hyperlinksXml: string[] = [];
  const linkRelsXml: string[] = [];

  s2Rows.push(
    `<row r="1">${s2Headers
      .map((h, ci) => strCell(`${colLetters(ci)}1`, h, 2))
      .join("")}</row>`
  );

  items.forEach((item, idx) => {
    const r = idx + 2;
    const kw = classifyNewsKaswil(item);
    const safeUrl = sanitizeExternalHttpUrl(item.sourceUrl) || "";
    const sentimentLabel =
      item.sentiment === "positif"
        ? "Positif"
        : item.sentiment === "netral"
          ? "Netral"
          : "Negatif";
    const severityLabel =
      item.sentiment !== "negatif"
        ? "-"
        : item.severity === "tinggi"
          ? "Tinggi"
          : item.severity === "sedang"
            ? "Sedang"
            : "Rendah";

    const cells = [
      numCell(`A${r}`, idx + 1, 3),
      strCell(`B${r}`, formatDmyDateTime(item.publishedAt), 3),
      strCell(`C${r}`, kw.badgeLabel, 3),
      strCell(`D${r}`, kw.matchedLocations.map((m) => m.label).join("; ") || "-", 3),
      strCell(`E${r}`, sentimentLabel, 3),
      strCell(`F${r}`, severityLabel, 3),
      strCell(`G${r}`, item.mediaScope || "lokal", 3),
      strCell(`H${r}`, `${item.sourceName} (${item.platform})`, 3),
      strCell(`I${r}`, item.title, 3),
      strCell(`J${r}`, safeUrl || "-", safeUrl ? 4 : 3, Boolean(safeUrl)),
      strCell(`K${r}`, item.followUpNote || "-", 3),
    ];
    s2Rows.push(`<row r="${r}">${cells.join("")}</row>`);

    if (safeUrl) {
      const rId = `rIdLink${idx + 1}`;
      hyperlinksXml.push(`<hyperlink ref="J${r}" r:id="${rId}"/>`);
      linkRelsXml.push(
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXmlText(safeUrl)}" TargetMode="External"/>`
      );
    }
  });

  const sheet2Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>
    <col min="1" max="1" width="6" customWidth="1"/>
    <col min="2" max="2" width="18" customWidth="1"/>
    <col min="3" max="3" width="18" customWidth="1"/>
    <col min="4" max="4" width="28" customWidth="1"/>
    <col min="5" max="5" width="12" customWidth="1"/>
    <col min="6" max="6" width="12" customWidth="1"/>
    <col min="7" max="7" width="12" customWidth="1"/>
    <col min="8" max="8" width="26" customWidth="1"/>
    <col min="9" max="9" width="52" customWidth="1"/>
    <col min="10" max="10" width="46" customWidth="1"/>
    <col min="11" max="11" width="38" customWidth="1"/>
  </cols>
  <sheetData>${s2Rows.join("")}</sheetData>
  ${hyperlinksXml.length > 0 ? `<hyperlinks>${hyperlinksXml.join("")}</hyperlinks>` : ""}
</worksheet>`;

  const sheet2RelsXml =
    linkRelsXml.length > 0
      ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${linkRelsXml.join("")}</Relationships>`
      : undefined;

  return buildXlsxZip([
    { name: "Rekap Sentimen", xml: sheet1Xml },
    { name: "Daftar & Link Berita", xml: sheet2Xml, linkRelsXml: sheet2RelsXml },
  ]);
}

/**
 * Generates a genuine 3-sheet OpenXML `.xlsx` workbook for Socmed & Google Review:
 * - Sheet 1: Rekap Kanal & Review (channel totals + overall summary)
 * - Sheet 2: Komentar & Pantauan (feed rows with clickable external URLs)
 * - Sheet 3: Google Review (1-star audit rows with clickable external URLs)
 */
export function generateSocmedExcelBytes(input: SocmedReportInput): Uint8Array {
  const totalAlerts = input.feedRows.filter((r) => r.isAlert).length;
  const followUpReviews = input.googleReviews.filter(
    (r) => r.status === "perlu_tindak_lanjut"
  ).length;

  // Sheet 1: Rekap Kanal & Review
  const s1Rows: string[] = [];
  const pushS1 = (rowIdx: number, cellsXml: string) => {
    s1Rows.push(`<row r="${rowIdx}">${cellsXml}</row>`);
  };

  pushS1(1, strCell("A1", "REKAPITULASI PANTAUAN MEDIA SOSIAL & GOOGLE REVIEW", 1));
  pushS1(2, strCell("A2", "Kantor Pertanahan Kota Tangerang Selatan (ATR/BPN)", 1));
  pushS1(
    3,
    `${strCell("A3", "Dicetak", 5)}${strCell("B3", input.generatedAtLabel, 3)}${strCell("C3", "Cakupan Filter", 5)}${strCell("D3", input.filterLabel, 3)}`
  );

  pushS1(5, strCell("A5", "A. RINGKASAN KANAL SOSMED & GOOGLE REVIEW", 1));
  pushS1(
    6,
    `${strCell("A6", "Kanal", 2)}${strCell("B6", "Akun / Sumber", 2)}${strCell("C6", "Status", 2)}${strCell("D6", "Pengikut / Total", 2)}${strCell("E6", "Komentar / Pantauan", 2)}${strCell("F6", "Alert / Atensi", 2)}${strCell("G6", "Keterangan", 2)}`
  );
  input.channelRows.forEach((row, idx) => {
    const r = 7 + idx;
    pushS1(
      r,
      `${strCell(`A${r}`, row.channel, 3)}${strCell(`B${r}`, row.account, 3)}${strCell(`C${r}`, row.status, 3)}${numCell(`D${r}`, row.audienceOrTotal, 3)}${numCell(`E${r}`, row.commentOrTrackedCount, 3)}${numCell(`F${r}`, row.alertCount, 3)}${strCell(`G${r}`, row.note, 3)}`
    );
  });

  const sumStart = 8 + input.channelRows.length;
  pushS1(sumStart, strCell(`A${sumStart}`, "B. TOTAL KESELURUHAN", 1));
  pushS1(
    sumStart + 1,
    `${strCell(`A${sumStart + 1}`, "Indikator", 2)}${strCell(`B${sumStart + 1}`, "Jumlah", 2)}${strCell(`C${sumStart + 1}`, "Keterangan", 2)}`
  );
  pushS1(
    sumStart + 2,
    `${strCell(`A${sumStart + 2}`, "Total Komentar / Pantauan", 3)}${numCell(`B${sumStart + 2}`, input.feedRows.length, 3)}${strCell(`C${sumStart + 2}`, "Sesuai cakupan filter ekspor aktif", 3)}`
  );
  pushS1(
    sumStart + 3,
    `${strCell(`A${sumStart + 3}`, "Total Alert / Perhatian", 3)}${numCell(`B${sumStart + 3}`, totalAlerts, 3)}${strCell(`C${sumStart + 3}`, "Komentar / mention / postingan bertanda alert", 3)}`
  );
  pushS1(
    sumStart + 4,
    `${strCell(`A${sumStart + 4}`, "Total Ulasan Google Review ★1", 3)}${numCell(`B${sumStart + 4}`, input.googleReviews.length, 3)}${strCell(`C${sumStart + 4}`, "Arsip audit ulasan bintang 1 lintas tahun", 3)}`
  );
  pushS1(
    sumStart + 5,
    `${strCell(`A${sumStart + 5}`, "Ulasan Perlu Tindak Lanjut", 5)}${numCell(`B${sumStart + 5}`, followUpReviews, 5)}${strCell(`C${sumStart + 5}`, "Status perlu_tindak_lanjut pada Google Review", 5)}`
  );

  const sheet1Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="28" customWidth="1"/>
    <col min="2" max="2" width="28" customWidth="1"/>
    <col min="3" max="3" width="20" customWidth="1"/>
    <col min="4" max="4" width="18" customWidth="1"/>
    <col min="5" max="5" width="20" customWidth="1"/>
    <col min="6" max="6" width="16" customWidth="1"/>
    <col min="7" max="7" width="38" customWidth="1"/>
  </cols>
  <sheetData>${s1Rows.join("")}</sheetData>
</worksheet>`;

  // Sheet 2: Komentar & Pantauan
  const s2Headers = [
    "No",
    "Waktu",
    "Platform",
    "Jenis",
    "Akun / Pengirim",
    "Status Atensi",
    "Isi Komentar / Konten",
    "Konteks / Judul",
    "Link (URL)",
  ];
  const s2Rows: string[] = [];
  const s2Links: string[] = [];
  const s2LinkRels: string[] = [];

  s2Rows.push(
    `<row r="1">${s2Headers
      .map((h, ci) => strCell(`${colLetters(ci)}1`, h, 2))
      .join("")}</row>`
  );

  input.feedRows.forEach((row, idx) => {
    const r = idx + 2;
    const safeUrl = sanitizeExternalHttpUrl(row.url) || "";
    const cells = [
      numCell(`A${r}`, idx + 1, 3),
      strCell(`B${r}`, row.timestamp || "-", 3),
      strCell(`C${r}`, row.platform, 3),
      strCell(`D${r}`, row.kind, 3),
      strCell(`E${r}`, row.actor || "-", 3),
      strCell(`F${r}`, row.isAlert ? "Perlu Perhatian" : "Normal", 3),
      strCell(`G${r}`, row.text || "-", 3),
      strCell(`H${r}`, row.context || "-", 3),
      strCell(`I${r}`, safeUrl || "-", safeUrl ? 4 : 3, Boolean(safeUrl)),
    ];
    s2Rows.push(`<row r="${r}">${cells.join("")}</row>`);

    if (safeUrl) {
      const rId = `rIdFeed${idx + 1}`;
      s2Links.push(`<hyperlink ref="I${r}" r:id="${rId}"/>`);
      s2LinkRels.push(
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXmlText(safeUrl)}" TargetMode="External"/>`
      );
    }
  });

  const sheet2Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>
    <col min="1" max="1" width="6" customWidth="1"/>
    <col min="2" max="2" width="18" customWidth="1"/>
    <col min="3" max="3" width="14" customWidth="1"/>
    <col min="4" max="4" width="16" customWidth="1"/>
    <col min="5" max="5" width="24" customWidth="1"/>
    <col min="6" max="6" width="16" customWidth="1"/>
    <col min="7" max="7" width="48" customWidth="1"/>
    <col min="8" max="8" width="36" customWidth="1"/>
    <col min="9" max="9" width="44" customWidth="1"/>
  </cols>
  <sheetData>${s2Rows.join("")}</sheetData>
  ${s2Links.length > 0 ? `<hyperlinks>${s2Links.join("")}</hyperlinks>` : ""}
</worksheet>`;

  const sheet2RelsXml =
    s2LinkRels.length > 0
      ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s2LinkRels.join("")}</Relationships>`
      : undefined;

  // Sheet 3: Google Review
  const s3Headers = [
    "No",
    "Tahun",
    "Tanggal",
    "Pengulas",
    "Kategori",
    "Status",
    "Ulasan Bintang 1",
    "Rekomendasi Tindak Lanjut",
    "Draf Balasan Resmi",
    "Link Ulasan (URL)",
  ];
  const s3Rows: string[] = [];
  const s3Links: string[] = [];
  const s3LinkRels: string[] = [];

  s3Rows.push(
    `<row r="1">${s3Headers
      .map((h, ci) => strCell(`${colLetters(ci)}1`, h, 2))
      .join("")}</row>`
  );

  input.googleReviews.forEach((rev, idx) => {
    const r = idx + 2;
    const safeUrl = sanitizeExternalHttpUrl(rev.reviewUrl) || "";
    const statusLabel =
      rev.status === "perlu_tindak_lanjut"
        ? "Perlu Tindak Lanjut"
        : rev.status === "terverifikasi"
          ? "Terverifikasi"
          : "Selesai";

    const cells = [
      numCell(`A${r}`, idx + 1, 3),
      numCell(`B${r}`, rev.year, 3),
      strCell(`C${r}`, formatDmyDateTime(rev.dateStr), 3),
      strCell(`D${r}`, rev.author, 3),
      strCell(`E${r}`, rev.category, 3),
      strCell(`F${r}`, statusLabel, 3),
      strCell(`G${r}`, rev.reviewText, 3),
      strCell(`H${r}`, rev.recommendedAction || "-", 3),
      strCell(`I${r}`, rev.officialReply || "-", 3),
      strCell(`J${r}`, safeUrl || "-", safeUrl ? 4 : 3, Boolean(safeUrl)),
    ];
    s3Rows.push(`<row r="${r}">${cells.join("")}</row>`);

    if (safeUrl) {
      const rId = `rIdRev${idx + 1}`;
      s3Links.push(`<hyperlink ref="J${r}" r:id="${rId}"/>`);
      s3LinkRels.push(
        `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="${escapeXmlText(safeUrl)}" TargetMode="External"/>`
      );
    }
  });

  const sheet3Xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>
    <col min="1" max="1" width="6" customWidth="1"/>
    <col min="2" max="2" width="8" customWidth="1"/>
    <col min="3" max="3" width="16" customWidth="1"/>
    <col min="4" max="4" width="22" customWidth="1"/>
    <col min="5" max="5" width="24" customWidth="1"/>
    <col min="6" max="6" width="20" customWidth="1"/>
    <col min="7" max="7" width="46" customWidth="1"/>
    <col min="8" max="8" width="38" customWidth="1"/>
    <col min="9" max="9" width="44" customWidth="1"/>
    <col min="10" max="10" width="44" customWidth="1"/>
  </cols>
  <sheetData>${s3Rows.join("")}</sheetData>
  ${s3Links.length > 0 ? `<hyperlinks>${s3Links.join("")}</hyperlinks>` : ""}
</worksheet>`;

  const sheet3RelsXml =
    s3LinkRels.length > 0
      ? `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${s3LinkRels.join("")}</Relationships>`
      : undefined;

  return buildXlsxZip([
    { name: "Rekap Kanal & Review", xml: sheet1Xml },
    { name: "Komentar & Pantauan", xml: sheet2Xml, linkRelsXml: sheet2RelsXml },
    { name: "Google Review", xml: sheet3Xml, linkRelsXml: sheet3RelsXml },
  ]);
}
