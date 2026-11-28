import { NextRequest, NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import * as cheerio from "cheerio";
import { GoogleDecoder } from "google-news-url-decoder";
import { search as ddgSearch, searchNews as ddgSearchNews, SafeSearchType } from "duck-duck-scrape";
import { NewsItem, SentimentType, SeverityType, MediaScopeType, PlatformType } from "@/types/news";
import { authorizeApiRequest } from "@/lib/auth";
import { readBoundedText, safeFetchExternalHttp } from "@/lib/net-security";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

export const maxDuration = 60;

const CRAWL_CACHE_TTL_MS = 60 * 1000;
const DOMAIN_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const DEFAULT_LOCAL_DOMAINS = [
  "ratastv.co",
  "kabarmetro.co",
  "teropongpost.id",
  "suaraharian.net",
  "bantenkini.net",
  "tangselpos.id",
  "tangerangnews.com",
  "palapanews.com",
  "kabar6.com",
  "detakbanten.com",
  "satelitnews.com",
  "tangseloke.com",
  "ekbisbanten.com",
  "pelitanews.id",
  "merdekanusantara.com",
  "radarbanten.co.id",
  "bantennews.co.id",
  "tangerangonline.id",
  "tangselxpress.com",
  "bantenraya.co.id",
  "serpongupdate.com",
  "kabartangsel.com",
  "bidiktangsel.com",
];

interface CrawlCacheEntry {
  cachedAt: number;
  payload: {
    success: true;
    count: number;
    sources: {
      google_news: number;
      direct_rss: number;
      bing_news: number;
      html_probe: number;
      duckduckgo: number;
    };
    data: NewsItem[];
  };
}

const crawlCache = new Map<string, CrawlCacheEntry>();
const MAX_RSS_BYTES = 2 * 1024 * 1024;
const rssXmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  processEntities: false,
});
const googleNewsDecoder = new GoogleDecoder();

const MAX_CUSTOM_DOMAINS = 100;

function sanitizeCustomDomains(input: unknown): string[] {
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_LOCAL_DOMAINS;
  }
  const cleaned = input
    .filter((d): d is string => typeof d === "string")
    .map((d) =>
      d
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "")
        .replace(/^www\./, "")
    )
    .filter((d) => d.length >= 3 && d.length <= 120 && DOMAIN_REGEX.test(d));
  const unique = Array.from(new Set(cleaned)).slice(0, MAX_CUSTOM_DOMAINS);
  return unique.length > 0 ? unique : DEFAULT_LOCAL_DOMAINS;
}

interface RSSItem {
  title?: string;
  link?: string;
  description?: string;
  pubDate?: string;
  source?: { "#text"?: string } | string;
}

interface RawCandidate {
  title: string;
  url: string;
  summary: string;
  sourceName: string;
  publishedDate: Date;
  defaultScope: MediaScopeType;
  crawlerOrigin: "google_news" | "direct_rss" | "bing_news" | "html_probe" | "duckduckgo";
}

const MIN_DATE = new Date("2024-01-01T00:00:00Z");

const LAND_KEYWORDS = [
  "bpn", "kantah", "kantor pertanahan", "atr/bpn", "atr bpn",
  "sertifikat", "sertipikat", "shgb", "shm", "ptsl", "warkah", "roya",
  "mafia tanah", "sengketa tanah", "sengketa lahan", "sengketa rumah", "eksekusi rumah",
  "tanah wakaf", "wakaf tanah", "seto apriyadi", "pelataran", "perintis", "sisgita",
  "balik nama", "peralihan hak", "pertanahan", "agraria", "pengukuran tanah",
  "buku tanah", "arsip tanah", "sertifikat ganda", "sertipikat ganda"
];

const TANGSEL_KEYWORDS = [
  "tangsel", "tangerang selatan", "ciputat", "serpong", "pamulang",
  "pondok aren", "pondok ranji", "jurang mangu", "cirendeu",
  "cempaka putih", "cipayung", "jelupang", "situ rompong",
  "serua", "bukit nusa indah", "benda baru", "pondok benda", "rawa buntu"
];

const OUT_OF_SCOPE_MARKERS = [
  "kementerian atr/bpn", "kementerian atr", "sembilan kepala kantor",
  "bpn kota depok", "bpn depok", "bpn batam", "kabupaten tangerang",
  "kota tangerang", "hercules", "grib jaya", "summarecon",
  "lippo village", "karawaci", "banjarnegara", "cilacap", "buaran bambu"
];

const NEGATIVE_KEYWORDS = [
  "sengketa", "berkas lama", "mandek", "keluhan", "mengeluh", "dikeluhkan",
  "masalah", "dugaan", "diduga", "tumpang tindih", "mafia tanah", "terhambat",
  "gugat", "digugat", "gugatan", "menggugat", "demo", "didemo", "geruduk", "digeruduk",
  "tersangka", "kriminalisasi", "penyerobotan", "maladministrasi", "kejanggalan", "cacat prosedur",
  "pungli", "calo", "percaloan", "setoran", "setor uang", "pungutan", "suap",
  "disorot", "dipertanyakan", "berkedok", "main mata", "kecolongan", "sertifikat ganda", "sertipikat ganda",
  "kecewa", "lambat", "antrean", "belum terima sertifikat", "belum selesai",
  "belum dimanfaatkan", "tak dimanfaatkan", "pembatalan",
  "korupsi", "kpk", "pungutan liar", "sengkarut", "tertunda", "disoal",
  "sidang", "polemik", "ganti rugi", "diperiksa", "sprindik", "tangkap", "ditahan",
  "buntu", "terasa buntu", "tunda eksekusi", "eksekusi lelang", "desak pn", "ptun", "ulah mafia"
];

const NEGATIVE_INCIDENT_TITLE_KEYWORDS = [
  "digugat", "gugatan", "gugat", "didemo", "demo", "geruduk", "digeruduk",
  "calo", "percaloan", "pungli", "pungutan liar", "setoran", "setor uang", "pungutan", "suap",
  "korupsi", "tersangka", "diperiksa", "sprindik", "ditahan", "tangkap", "kecolongan", "main mata",
  "kejanggalan", "cacat prosedur", "maladministrasi", "keluhan", "mengeluh", "dikeluhkan", "kecewa",
  "berkas lama", "mandek", "lambat", "buntu", "terasa buntu", "terhambat", "langka",
  "sengketa", "penyerobotan", "tumpang tindih", "sertifikat ganda", "sertipikat ganda",
  "disoal", "disorot", "dipertanyakan", "sengkarut", "polemik", "mafia tanah",
  "dugaan", "diduga", "pembatalan", "ganti rugi", "tunda eksekusi", "eksekusi lelang",
  "desak pn", "ptun", "ulah mafia", "kriminalisasi"
];

const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7"
};

const POSITIVE_KEYWORDS = [
  "percontohan", "best practice", "rujukan nasional", "berbagi pengalaman", "dilirik", "mulai dilirik",
  "apresiasi", "diapresiasi", "elektronik", "kemudahan", "pelataran",
  "inovasi", "sukses", "tercapai", "antikorupsi", "anti korupsi", "anti-korupsi",
  "anti pungli", "anti-pungli", "antipungli", "bebas pungli", "bebas calo", "bebas korupsi",
  "zero pungli", "zero calo", "tanpa calo", "tanpa perantara", "tak perlu perantara", "tak lagi bergantung perantara", "tidak lagi bergantung perantara",
  "layanan pertanahan mandiri", "layanan mandiri", "pemohon mandiri", "urus tanah sendiri",
  "berantas pungli", "berantas calo", "sikat mafia tanah", "basmi mafia tanah",
  "cegah pungli", "cegah calo", "cegah sengketa", "tuntaskan sengketa", "selesaikan sengketa",
  "berintegritas", "wbbm", "wbk", "perintis", "sisgita", "cepat", "makin cepat", "berjalan efektif",
  "kepastian waktu", "pengukuran terjadwal", "sistem fifo", "pangkas", "layanan prioritas",
  "perkuat", "perkuat komitmen", "perlindungan aset", "isbat wakaf", "budaya antikorupsi",
  "raih penghargaan", "penghargaan", "anugerah", "juara", "pemenang",
  "keberhasilan", "berhasil", "jadi inspirasi", "percepat sertifikasi", "percepat", "mempercepat", "percepatan",
  "atasi mafia tanah", "berantas mafia tanah", "cegah mafia tanah", "ungkap mafia tanah", "pionir",
  "transparan", "zero tunggakan", "layanan digital", "permudah", "mempermudah", "mudahkan", "memudahkan",
  "makin mudah", "lebih pasti", "semakin pasti",
  "tingkatkan layanan", "tingkatkan kualitas", "tingkatkan ekonomi", "peningkatan layanan", "pelayanan prima", "pelayanan terbaik",
  "lampaui target", "capaian positif", "rampung", "serahkan sertifikat", "serahkan sertipikat",
  "bagikan sertifikat", "bagikan sertipikat", "bagi-bagi sertifikat", "bagi-bagi sertipikat",
  "jemput bola", "siap dukung", "dukung penataan", "tak ada biaya",
  "buka ruang dialog", "sinergi", "bersinergi", "kolaborasi", "luncurkan", "resmikan",
  "sosialisasi", "edukasi", "komitmen"
];

const POSITIVE_PHRASE_REGEX =
  /\b(?:serahkan|menyerahkan|bagikan|membagikan|bagi-bagi|terima|menerima|terbitkan|menerbitkan|rampungkan|tuntaskan)\s+(?:(?:\d[\d.]*|puluhan|ratusan|ribuan)\s+)?(?:sertifikat|sertipikat|ptsl|wakaf|bmn)\b/i;

const POSITIVE_MITIGATION_REGEX =
  /\b(?:(?:bebas|anti|zero|tanpa|tak perlu|tidak perlu|tak lagi bergantung|tidak lagi bergantung|jauh dari|hindari|menghindari|cegah|mencegah|pencegahan|berantas|memberantas|pemberantasan|basmi|membasmi|sikat|menyikat|atasi|mengatasi|perangi|memerangi|lawan|melawan|hapus|menghapus|pangkas|memangkas|tuntas|tuntaskan|menuntaskan|selesaikan|menyelesaikan|tidak ada|tak ada|nihil)(?:[\s-]+(?:dari|praktik|adanya|lewat|melalui|pada))?[\s-]+(?:pungli|pungutan liar|calo|percaloan|perantara|mafia tanah|korupsi|suap|sengketa|antrean|berkas lama|masalah|hambatan)|(?:workshop|sosialisasi|edukasi|deklarasi|pembinaan|budaya|komitmen)[\s-]+(?:integritas[\s-]+(?:dan[\s-]+)?)?(?:anti[\s-]*korupsi|anti[\s-]*pungli|anti[\s-]*calo)(?:[\s-]+kpk)?)/gi;

function stripPositiveMitigations(text: string): string {
  return text.replace(POSITIVE_MITIGATION_REGEX, " ");
}

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#160;|&nbsp;/gi, " ")
    .replace(/&#8211;|&ndash;/gi, "-")
    .replace(/&#8212;|&mdash;/gi, "—")
    .replace(/&#8216;|&#8217;/gi, "'")
    .replace(/&#8220;|&#8221;/gi, '"')
    .replace(/&#8230;|&hellip;/gi, "...");
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordMatch(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(kw.toLowerCase())}(?:kah|lah|nya|pun)?([^a-z0-9]|$)`, "i");
    return pattern.test(text);
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label = "timeout"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
  deadlineMs = 22_000
): Promise<void> {
  if (items.length === 0) return;
  let nextIndex = 0;
  const deadlineAt = Date.now() + deadlineMs;
  const workerCount = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (nextIndex < items.length && Date.now() < deadlineAt) {
        const current = items[nextIndex++];
        try {
          await worker(current);
        } catch {
          // ignore individual worker failure
        }
      }
    })
  );
}

function formatWibDate(date: Date): string {
  const wibMs = date.getTime() + 7 * 60 * 60 * 1000;
  return new Date(wibMs).toISOString().slice(0, 16).replace("T", " ");
}

function isValidArticleUrl(urlStr: string): boolean {
  try {
    const parsedUrl = new URL(urlStr);
    if (
      parsedUrl.pathname === "/" ||
      parsedUrl.pathname === "" ||
      (parsedUrl.hostname.includes("google.com") && parsedUrl.pathname.startsWith("/search"))
    ) {
      return false;
    }
    return parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
  } catch {
    return false;
  }
}

function buildNewsItem(candidate: RawCandidate, customLocalDomains: string[]): NewsItem | null {
  // Google News RSS description often embeds escaped HTML (&lt;ol&gt;, &lt;a href=...&gt;)
  const decodedSummary = decodeHtmlEntities(candidate.summary || "");
  const decodedTitle = decodeHtmlEntities(candidate.title || "").trim();
  const cleanDesc = decodedSummary
    .replace(/<ol[\s\S]*?<\/ol>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const titleLower = decodedTitle.toLowerCase();
  const fullText = `${titleLower} ${cleanDesc.toLowerCase()}`;

  const lowerSource = candidate.sourceName.toLowerCase();
  const lowerUrl = candidate.url.toLowerCase();
  let mediaScope: MediaScopeType = candidate.defaultScope;

  const matchesCustomLocal = customLocalDomains.some(
    (d) => lowerUrl.includes(d.toLowerCase()) || lowerSource.includes(d.toLowerCase())
  );

  const isLocalMedia =
    matchesCustomLocal ||
    [
      "tangsel", "tangerang", "palapa", "banten", "kabar6", "detak", "ekbis",
      "satelit", "pelitanews", "merdekanusantara", "radarbanten", "bantennews",
      "bantenraya", "tangselxpress", "tangseloke", "beritajurnalis", "rmbanten",
      "serpongupdate", "kabartangsel", "bidiktangsel"
    ].some(
      (kw) => lowerSource.includes(kw) || lowerUrl.includes(kw)
    );

  // Strict Tangsel scope: MUST match pertanahan/BPN keyword AND explicitly mention Tangerang Selatan area
  const isLandIssue = hasWordMatch(titleLower, LAND_KEYWORDS) || hasWordMatch(fullText, LAND_KEYWORDS);
  const isTangselArea = hasWordMatch(fullText, TANGSEL_KEYWORDS);
  const explicitlyMentionsTangsel =
    hasWordMatch(fullText, ["tangsel", "tangerang selatan", "kantah tangsel", "bpn tangsel", "situ rompong"]);
  const hasOutOfScopeMarker = OUT_OF_SCOPE_MARKERS.some((m) => titleLower.includes(m) || fullText.includes(m));
  const isNonLandCertificate =
    /(sertifikat halal|sertifikasi halal|halal gratis|sertifikat vaksin|sertifikat laik|sertifikat kompetensi|sertifikat profesi)/i.test(fullText) &&
    !hasWordMatch(fullText, ["bpn", "kantah", "kantor pertanahan", "atr/bpn", "tanah", "lahan", "ptsl", "shgb", "shm"]);

  if (!isLandIssue || !isTangselArea || isNonLandCertificate) return null;
  if (hasOutOfScopeMarker && !explicitlyMentionsTangsel) return null;

  // Reject ministry/national-level corruption news (e.g. Hercules / 9 Kakantah) unless specifically about BPN Tangsel
  if (
    (titleLower.includes("hercules") || titleLower.includes("kementerian atr/bpn") || titleLower.includes("sembilan kepala kantor")) &&
    !explicitlyMentionsTangsel
  ) {
    return null;
  }

  if (isNaN(candidate.publishedDate.getTime()) || candidate.publishedDate < MIN_DATE) {
    return null;
  }
  if (!isValidArticleUrl(candidate.url)) return null;

  const isSosmed =
    ["twitter.com", "x.com", "instagram.com", "tiktok.com", "facebook.com", "youtube.com", "threads.net"].some(
      (d) => lowerUrl.includes(d)
    ) || ["twitter", "instagram", "tiktok", "youtube"].some((s) => lowerSource.includes(s));

  let platform: PlatformType = "Portal Berita";
  if (lowerUrl.includes("twitter.com") || lowerUrl.includes("x.com") || lowerSource.includes("twitter")) {
    platform = "Twitter/X";
  } else if (lowerUrl.includes("instagram.com") || lowerSource.includes("instagram")) {
    platform = "Instagram";
  } else if (lowerUrl.includes("tiktok.com") || lowerSource.includes("tiktok")) {
    platform = "TikTok";
  } else if (lowerUrl.includes("youtube.com") || lowerSource.includes("youtube")) {
    platform = "YouTube";
  } else if (lowerUrl.includes("facebook.com")) {
    platform = "Facebook";
  } else if (lowerUrl.includes("threads.net")) {
    platform = "Threads";
  }

  const nationalHosts = [
    "kompas.com", "detik.com", "tribunnews.com", "tempo.co", "cnnindonesia.com",
    "antaranews.com", "mediaindonesia.com", "sindonews.com", "inews.id", "tirto.id",
    "republika.co.id", "bisnis.com", "merdeka.com", "kumparan.com", "liputan6.com",
    "jpnn.com", "pantau.com"
  ];
  const isNationalMedia =
    nationalHosts.some((h) => lowerUrl.includes(h)) ||
    hasWordMatch(lowerSource, ["kompas", "detik", "tribun", "tempo", "cnn indonesia", "antara", "media indonesia", "sindonews", "inews", "tirto", "republika", "jpnn", "kumparan", "pantau"]);

  if (isSosmed) {
    mediaScope = "sosmed";
  } else if (isNationalMedia) {
    mediaScope = "nasional";
  } else if (isLocalMedia) {
    mediaScope = "lokal";
  }

  let sentiment: SentimentType = "netral";
  let severity: SeverityType = "none";
  let followUpNote: string | undefined;

  const titleForNegCheck = stripPositiveMitigations(titleLower);
  const fullTextForNegCheck = stripPositiveMitigations(fullText);

  const isPositiveTitle = hasWordMatch(titleLower, POSITIVE_KEYWORDS) || POSITIVE_PHRASE_REGEX.test(titleLower);
  const isPositiveFull = hasWordMatch(fullText, POSITIVE_KEYWORDS) || POSITIVE_PHRASE_REGEX.test(fullText);
  const hasNegativeIncidentInTitle = hasWordMatch(titleForNegCheck, NEGATIVE_INCIDENT_TITLE_KEYWORDS);
  const isNegativeTitle = hasWordMatch(titleForNegCheck, NEGATIVE_KEYWORDS);
  const isNegativeFull = hasWordMatch(fullTextForNegCheck, NEGATIVE_KEYWORDS);

  // Title-first sentiment:
  // 1) If title reports a positive achievement/initiative/reform without an actual un-mitigated negative incident in title -> POSITIF
  // 2) Else if title or body (after neutralizing "bebas pungli", "anti calo", "cegah sengketa", etc.) has negative keywords -> NEGATIF
  // 3) Else if body is positive -> POSITIF
  if ((isPositiveTitle && !hasNegativeIncidentInTitle) || (isPositiveFull && !isNegativeFull)) {
    sentiment = "positif";
    severity = "none";
  } else if (isNegativeTitle || (isNegativeFull && !isPositiveTitle)) {
    sentiment = "negatif";
    if (hasWordMatch(fullTextForNegCheck, ["demo", "didemo", "geruduk", "digeruduk", "situ rompong", "tersangka", "kriminalisasi", "kpk", "korupsi", "sprindik", "eksekusi rumah"])) {
      severity = "tinggi";
      followUpNote =
        "🚨 ATENSI KRITIS PIMPINAN: Isu unjuk rasa / sengketa lahan / pemeriksaan penegak hukum terkait pertanahan. Siapkan tim mitigasi sengketa, telusuri kronologi warkat/SHGB, dan koordinasikan klarifikasi resmi bersama pimpinan.";
    } else if (hasWordMatch(fullTextForNegCheck, ["pungli", "calo", "percaloan", "setoran", "setor uang", "pungutan liar", "suap", "berkedok", "kecolongan", "main mata", "sertifikat ganda"])) {
      severity = "tinggi";
      followUpNote =
        "🚨 ATENSI KRITIS PIMPINAN: Dugaan praktik percaloan / pungutan liar / setoran pengurusan sertifikat. Koordinasikan tim pengawasan internal (Kepatuhan Internal), telusuri keterlibatan oknum atau pihak eksternal, dan siapkan rilis klarifikasi resmi.";
    } else if (hasWordMatch(fullTextForNegCheck, ["gugat", "digugat", "gugatan", "menggugat", "pn tangerang", "ptun", "mafia tanah", "ulah mafia", "tunda eksekusi", "eksekusi lelang", "tumpang tindih", "maladministrasi"])) {
      severity = "tinggi";
      followUpNote =
        "Atensi Utama Pimpinan: Koordinasi Seksi Pengendalian & Penanganan Sengketa untuk telaah warkat berkas lama dan penyiapan berkas persidangan.";
    } else if (hasWordMatch(fullTextForNegCheck, ["berkas lama", "mandek", "belum selesai", "belum terima sertifikat", "buntu", "terasa buntu"])) {
      severity = "tinggi";
      followUpNote =
        "Atensi Loket Pelayanan: Lacak nomor berkas pemohon di sistem KKP dan segera hubungi yang bersangkutan dengan update progres.";
    } else if (hasWordMatch(fullTextForNegCheck, ["antrean", "ombudsman", "sengketa", "penyerobotan", "kejanggalan", "cacat prosedur", "disorot", "dipertanyakan"])) {
      severity = "sedang";
      followUpNote =
        "Atensi Ketertiban & Pelayanan: Evaluasi prosedur loket pendaftaran harian serta koordinasikan penelaahan aduan masyarakat.";
    } else {
      severity = "rendah";
      followUpNote =
        "Atensi Humas & Layanan Informasi: Berikan respons edukatif terkait persyaratan layanan dan pantau perkembangan diskusi warganet.";
    }
  }

  const cleanUrl = candidate.url.trim().toLowerCase();
  const cleanTitleKey = decodedTitle.toLowerCase();
  const uniqueId = `crawled-${Buffer.from(`${cleanUrl}-${cleanTitleKey}`)
    .toString("base64")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 24)}`;

  const dateStr = formatWibDate(candidate.publishedDate);
  const cleanSummary = cleanDesc && !cleanDesc.startsWith("http")
    ? cleanDesc
    : decodedTitle;

  const safeSourceUrl = sanitizeExternalHttpUrl(candidate.url);
  if (!safeSourceUrl) return null;

  return {
    id: uniqueId,
    title: decodedTitle,
    summary: cleanSummary.length > 240 ? cleanSummary.slice(0, 240) + "..." : cleanSummary,
    sourceName: candidate.sourceName,
    sourceUrl: safeSourceUrl,
    platform,
    mediaScope,
    sentiment,
    severity,
    publishedAt: dateStr,
    detectedAt: dateStr,
    metrics: {
      likes: 0,
      shares: 0,
      comments: 0
    },
    status: "active",
    followUpNote
  };
}

export async function POST(req: NextRequest) {
  const rl = checkRateLimit("crawl-post", getClientIp(req), 12, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const bodyObj = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
    // Hanya admin/operator yang boleh menyuplai customLocalDomains; viewer memakai daftar baku terverifikasi.
    const rawCustomDomains =
      auth.role === "admin" || auth.role === "operator"
        ? bodyObj.customLocalDomains
        : undefined;
    const customLocalDomains = sanitizeCustomDomains(rawCustomDomains);
    const forceRefresh = bodyObj.forceRefresh === true;
    const crawlDnsCache = new Map<string, Promise<void>>();
    const safeCrawlFetch = (
      targetUrl: string,
      opts: {
        headers?: Record<string, string>;
        signal?: AbortSignal;
        httpsOnly?: boolean;
        next?: { revalidate?: number | false };
      } = {}
    ) =>
      safeFetchExternalHttp(targetUrl, {
        ...opts,
        dnsCache: crawlDnsCache,
      });

    const cacheKey = [...customLocalDomains].sort().join(",");
    const cached = !forceRefresh ? crawlCache.get(cacheKey) : undefined;
    if (cached && Date.now() - cached.cachedAt < CRAWL_CACHE_TTL_MS) {
      return NextResponse.json(cached.payload, {
        headers: { "Cache-Control": "private, no-store" },
      });
    }

    const parser = rssXmlParser;
    const decoder = googleNewsDecoder;
    const candidates: RawCandidate[] = [];
    const seenKeys = new Set<string>();

    const originStats = {
      google_news: 0,
      direct_rss: 0,
      bing_news: 0,
      html_probe: 0,
      duckduckgo: 0
    };
    const domainsWithDirectRss = new Set<string>();

    // =========================================================================
    // SUMBER 1: GOOGLE NEWS RSS (PARALEL + PRIORITAS BERITA TERBARU + DOMAIN KUSTOM)
    // =========================================================================
    const googleQueries: { query: string; defaultScope: MediaScopeType }[] = [
      // Prioritas 30 hari terakhir agar berita terbaru tidak kalah slot oleh berita lama
      { query: '"BPN Tangsel" when:30d', defaultScope: "lokal" },
      { query: '"Kantah Tangsel" when:30d', defaultScope: "lokal" },
      { query: '"Situ Rompong" when:30d', defaultScope: "lokal" },
      { query: '"Kantor Pertanahan Kota Tangerang Selatan" when:30d', defaultScope: "lokal" },
      { query: '"sengketa tanah" "Tangerang Selatan" when:30d', defaultScope: "lokal" },

      // Topik Spesifik & Pencarian Umum Terbaru
      { query: '"Kantah Tangsel" OR "BPN Tangsel"', defaultScope: "lokal" },
      { query: '"Kantah Kota Tangsel" OR "BPN Kota Tangsel"', defaultScope: "lokal" },
      { query: '"tanpa perantara" OR "tak perlu perantara" ("BPN Tangsel" OR "Kantah Tangsel" OR "Kantah Kota Tangsel")', defaultScope: "lokal" },
      { query: '"Situ Rompong" Ciputat OR "BPN" OR SHGB', defaultScope: "lokal" },
      { query: '"BPN Tangsel" gugatan OR sidang OR "PN Tangerang" OR PTUN', defaultScope: "lokal" },
      { query: '"Kantah Tangsel" Ombudsman OR "SP4N LAPOR" OR maladministrasi', defaultScope: "lokal" },
      { query: '"BPN Tangsel" keluhan OR berkas OR lambat OR antrean OR calo', defaultScope: "lokal" },
      { query: '"BPN Tangerang Selatan" sengketa OR mafia OR demo OR unjuk rasa', defaultScope: "lokal" },
      { query: 'site:satelitnews.com "BPN Tangsel" OR "Kantah Tangsel" OR "Situ Rompong"', defaultScope: "lokal" },
      { query: 'site:tangselpos.id "BPN Tangsel" OR "Kantah Tangsel" OR "Situ Rompong" OR ("Tangerang Selatan" (BPN OR Kantah OR sertifikat OR sengketa))', defaultScope: "lokal" },
      { query: '"BPN Tangsel" OR "Kantah Tangsel" site:kompas.com OR site:detik.com OR site:mediaindonesia.com', defaultScope: "nasional" }
    ];

    // Prioritaskan domain tambahan user + portal lokal cepat tanggap agar tidak pernah terpotong timeout/limit
    const defaultDomainSet = new Set(DEFAULT_LOCAL_DOMAINS);
    const defaultPriority = new Map(DEFAULT_LOCAL_DOMAINS.map((d, idx) => [d, idx]));
    const userAddedDomains = customLocalDomains.filter((d) => !defaultDomainSet.has(d));
    const prioritizedDefaults = customLocalDomains
      .filter((d) => defaultDomainSet.has(d))
      .sort((a, b) => (defaultPriority.get(a) ?? 999) - (defaultPriority.get(b) ?? 999));
    const orderedDomains = [...userAddedDomains, ...prioritizedDefaults];

    // Batch Google News `site:` (4 domain per kueri untuk domain tambahan, 6 untuk domain bawaan) agar Google RSS tidak kena throttle/timeout
    for (let i = 0; i < userAddedDomains.length; i += 4) {
      const siteClause = userAddedDomains
        .slice(i, i + 4)
        .map((d) => `site:${d}`)
        .join(" OR ");
      googleQueries.push({
        query: `(${siteClause}) ("BPN" OR "Kantah" OR "Pertanahan" OR "perantara" OR "Situ Rompong" OR "sengketa" OR "sertifikat") ("Tangsel" OR "Tangerang Selatan" OR "Ciputat" OR "Serpong" OR "Pamulang" OR "Pondok Aren" OR "Situ Rompong")`,
        defaultScope: "lokal"
      });
    }
    const pendingDefaultDomains = orderedDomains.filter(
      (d) => defaultDomainSet.has(d) && !googleQueries.some((q) => q.query.includes(`site:${d}`))
    );
    for (let i = 0; i < pendingDefaultDomains.length; i += 6) {
      const siteClause = pendingDefaultDomains
        .slice(i, i + 6)
        .map((d) => `site:${d}`)
        .join(" OR ");
      googleQueries.push({
        query: `(${siteClause}) ("BPN Tangsel" OR "Kantah Tangsel" OR "Situ Rompong" OR ("Tangerang Selatan" (BPN OR Kantah OR sengketa OR sertifikat OR calo)))`,
        defaultScope: "lokal"
      });
    }

    const googleLinksToDecode: { candidateIndex: number; link: string }[] = [];

    const googleNewsTask = withTimeout(
      runWithConcurrency(
        googleQueries,
        6,
        async (qObj) => {
          const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(qObj.query)}&hl=id&gl=ID&ceid=ID:id`;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 5500);
          try {
            const res = await safeCrawlFetch(rssUrl, {
              next: { revalidate: 60 },
              signal: controller.signal,
              headers: BROWSER_HEADERS
            });
            if (!res.ok) return;

            const parsed = parser.parse(await readBoundedText(res, MAX_RSS_BYTES));
            const items: RSSItem[] = parsed?.rss?.channel?.item || [];
            const itemsArray = Array.isArray(items) ? items : [items];

            for (const it of itemsArray.slice(0, 35)) {
              if (!it.title || !it.link || !it.pubDate) continue;
              const pubDate = new Date(it.pubDate);
              if (isNaN(pubDate.getTime()) || pubDate < MIN_DATE) continue;

              const normTitle = decodeHtmlEntities(it.title).trim().toLowerCase();
              if (seenKeys.has(normTitle)) continue;

              const quickSummary = decodeHtmlEntities(it.description || "")
                .replace(/<ol[\s\S]*?<\/ol>/gi, " ")
                .replace(/<[^>]+>/g, " ")
                .toLowerCase();
              const quickFull = `${normTitle} ${quickSummary}`;
              if (!hasWordMatch(quickFull, LAND_KEYWORDS) || !hasWordMatch(quickFull, TANGSEL_KEYWORDS)) continue;

              seenKeys.add(normTitle);

              let sourceName = "Portal Berita";
              if (typeof it.source === "object" && it.source?.["#text"]) sourceName = it.source["#text"];
              else if (typeof it.source === "string") sourceName = it.source;

              const idx = candidates.length;
              candidates.push({
                title: it.title,
                url: it.link,
                summary: it.description || it.title,
                sourceName,
                publishedDate: pubDate,
                defaultScope: qObj.defaultScope,
                crawlerOrigin: "google_news"
              });
              googleLinksToDecode.push({ candidateIndex: idx, link: it.link });
            }
          } catch (err) {
            console.error(`Google RSS error (${qObj.query}):`, err);
          } finally {
            clearTimeout(timer);
          }
        },
        9_000
      ),
      10_000,
      "google_news_deadline"
    ).catch(() => {});

    // =========================================================================
    // SUMBER 2: DIRECT RSS & WORDPRESS REST API (PER-HOST POLITE, ANTI-403)
    // =========================================================================
    const blockedDomains = new Set<string>();

    const fetchFeedRss = async (feedUrl: string, feedName: string): Promise<"ok" | "blocked" | "html" | "miss"> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      try {
        const res = await safeCrawlFetch(feedUrl, {
          signal: controller.signal,
          headers: BROWSER_HEADERS
        });
        if (res.status === 403 || res.status === 429) return "blocked";
        if (!res.ok) return "miss";

        const ct = (res.headers.get("content-type") || "").toLowerCase();
        if (ct.includes("html") && !ct.includes("xml") && !ct.includes("rss")) return "html";

        const text = await readBoundedText(res, MAX_RSS_BYTES);
        if (!text.includes("<rss") && !text.includes("<feed") && !text.includes("<channel")) return "miss";

        const parsed = parser.parse(text);
        const items: RSSItem[] = parsed?.rss?.channel?.item || [];
        const itemsArray = Array.isArray(items) ? items : [items];

        let matchedBpnTangsel = false;
        for (const it of itemsArray.slice(0, 25)) {
          if (!it.title || !it.link || !it.pubDate) continue;
          const combinedRssText = decodeHtmlEntities(`${it.title} ${it.description || ""}`).toLowerCase();
          if (hasWordMatch(combinedRssText, LAND_KEYWORDS) && hasWordMatch(combinedRssText, TANGSEL_KEYWORDS)) {
            matchedBpnTangsel = true;
          }
          const normTitle = decodeHtmlEntities(it.title).trim().toLowerCase();
          if (seenKeys.has(normTitle)) continue;

          seenKeys.add(normTitle);
          candidates.push({
            title: it.title,
            url: it.link,
            summary: it.description || it.title,
            sourceName: feedName,
            publishedDate: new Date(it.pubDate),
            defaultScope: "lokal",
            crawlerOrigin: "direct_rss"
          });
        }

        if (matchedBpnTangsel) {
          domainsWithDirectRss.add(feedName.toLowerCase());
        }
        return itemsArray.length > 0 ? "ok" : "miss";
      } catch {
        return "miss";
      } finally {
        clearTimeout(timer);
      }
    };

    const fetchWpJsonPosts = async (originUrl: string, domainName: string): Promise<"ok" | "blocked" | "miss"> => {
      let foundRelevant = false;
      for (const wpTerm of ["bpn", "kantah"]) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
          const res = await safeCrawlFetch(
            `${originUrl}/wp-json/wp/v2/posts?search=${encodeURIComponent(wpTerm)}&per_page=10&_fields=date,link,title,excerpt`,
            { signal: controller.signal, headers: BROWSER_HEADERS }
          );
          if (res.status === 403 || res.status === 429) return "blocked";
          if (!res.ok) continue;
          const ct = (res.headers.get("content-type") || "").toLowerCase();
          if (!ct.includes("json")) break;

          const posts = JSON.parse(await readBoundedText(res, MAX_RSS_BYTES)) as Array<{
            date?: string;
            link?: string;
            title?: { rendered?: string };
            excerpt?: { rendered?: string };
          }>;
          if (!Array.isArray(posts)) continue;

          for (const post of posts) {
            const rawTitle = post.title?.rendered ? decodeHtmlEntities(post.title.rendered).trim() : "";
            const rawLink = post.link || "";
            const rawDate = post.date || "";
            const rawExcerpt = post.excerpt?.rendered
              ? decodeHtmlEntities(post.excerpt.rendered.replace(/<[^>]+>/g, " ")).trim()
              : rawTitle;
            if (!rawTitle || !rawLink || !rawDate) continue;

            const combinedText = `${rawTitle} ${rawExcerpt}`.toLowerCase();
            if (hasWordMatch(combinedText, LAND_KEYWORDS) && hasWordMatch(combinedText, TANGSEL_KEYWORDS)) {
              foundRelevant = true;
            }
            const normTitle = rawTitle.toLowerCase();
            if (seenKeys.has(normTitle)) continue;

            seenKeys.add(normTitle);
            candidates.push({
              title: rawTitle,
              url: rawLink,
              summary: rawExcerpt || rawTitle,
              sourceName: domainName,
              publishedDate: new Date(rawDate),
              defaultScope: "lokal",
              crawlerOrigin: "direct_rss"
            });
          }
          if (foundRelevant) break;
        } catch {
          // WP JSON unavailable or non-WP CMS
        } finally {
          clearTimeout(timer);
        }
      }
      if (foundRelevant) {
        domainsWithDirectRss.add(domainName.toLowerCase());
        return "ok";
      }
      return "miss";
    };

    // Jalankan sekuensial per domain (antar domain tetap paralel) supaya hosting kecil/shared tidak memicu 403/rate-limit
    const fixedDirectFeeds = [
      { url: "https://kabar6.com/feed/", name: "Kabar6.com" },
      { url: "https://www.satelitnews.com/feed/", name: "Satelit News" },
      { url: "https://tangseloke.com/feed/", name: "TangselOke" },
      { url: "https://ekbisbanten.com/feed/", name: "Ekbisbanten" },
      { url: "https://tangerangnews.com/feed", name: "TangerangNews" }
    ];

    const directRssTask = withTimeout(
      Promise.allSettled([
        runWithConcurrency(
          orderedDomains,
          10,
          async (d) => {
            const isUserAdded = userAddedDomains.some((u) => u.toLowerCase() === d.toLowerCase());
            const urlsToTry = isUserAdded
              ? [`https://${d}/?s=bpn+tangsel&feed=rss2`, `https://${d}/?s=bpn&feed=rss2`, `https://${d}/feed/`]
              : [`https://${d}/?s=bpn+tangsel&feed=rss2`, `https://${d}/feed/`];

            let isHtmlCms = false;
            for (const u of urlsToTry) {
              const status = await fetchFeedRss(u, d);
              if (status === "blocked") {
                blockedDomains.add(d.toLowerCase());
                return;
              }
              if (status === "html") {
                isHtmlCms = true;
                break;
              }
            }

            if (!isHtmlCms && (isUserAdded || !domainsWithDirectRss.has(d.toLowerCase()))) {
              const wpStatus = await fetchWpJsonPosts(`https://${d}`, d);
              if (wpStatus === "blocked") {
                blockedDomains.add(d.toLowerCase());
              }
            }
          },
          13_000
        ),
        runWithConcurrency(
          fixedDirectFeeds,
          5,
          async (feed) => {
            await fetchFeedRss(feed.url, feed.name);
          },
          7_000
        )
      ]),
      14_000,
      "direct_rss_deadline"
    ).catch(() => {});

    // =========================================================================
    // SUMBER 3: DUCKDUCKGO NEWS & SOSMED SEARCH (TANPA LOGIN / ZERO CHROME)
    // =========================================================================
    const ddgQueries: { query: string; type: "news" | "web"; scope: MediaScopeType }[] = [
      { query: "BPN Tangsel", type: "news", scope: "lokal" },
      { query: "Kantah Tangsel", type: "news", scope: "lokal" },
      { query: '"BPN Tangsel" site:instagram.com OR site:tiktok.com OR site:x.com', type: "web", scope: "sosmed" }
    ];

    const ddgTask = Promise.allSettled(
      ddgQueries.map(async (dq) => {
        try {
          if (dq.type === "news") {
            const newsRes = await withTimeout(
              ddgSearchNews(dq.query, { safeSearch: SafeSearchType.OFF }),
              3500,
              "ddg_news_timeout"
            );
            for (const item of (newsRes.results || []).slice(0, 10)) {
              if (!item.title || !item.url) continue;
              const normTitle = item.title.trim().toLowerCase();
              if (seenKeys.has(normTitle)) continue;
              seenKeys.add(normTitle);
              candidates.push({
                title: item.title,
                url: item.url,
                summary: item.excerpt || item.title,
                sourceName: item.syndicate || "DuckDuckGo News",
                publishedDate: item.date ? new Date(item.date * 1000) : new Date(),
                defaultScope: dq.scope,
                crawlerOrigin: "duckduckgo"
              });
            }
          } else {
            const webRes = await withTimeout(
              ddgSearch(dq.query, { safeSearch: SafeSearchType.OFF }),
              3500,
              "ddg_web_timeout"
            );
            for (const item of (webRes.results || []).slice(0, 8)) {
              if (!item.title || !item.url) continue;
              const normTitle = item.title.trim().toLowerCase();
              if (seenKeys.has(normTitle)) continue;
              seenKeys.add(normTitle);
              candidates.push({
                title: item.title.replace(/<[^>]+>/g, ""),
                url: item.url,
                summary: item.description || item.title,
                sourceName: item.hostname || "Sosmed Publik",
                publishedDate: new Date(),
                defaultScope: dq.scope,
                crawlerOrigin: "duckduckgo"
              });
            }
          }
        } catch (err) {
          // DDG may rate-limit intermittently; fail silently and keep RSS results
          console.warn(`DuckDuckGo search skipped (${dq.query}):`, (err as Error).message);
        }
      })
    );

    // =========================================================================
    // SUMBER 4: BING NEWS RSS (MENANGKAP MEDIA KECIL DI LUAR INDEKS GOOGLE NEWS)
    // =========================================================================
    const bingQueries = [
      '"BPN Tangsel"',
      '"Kantah Tangsel"',
      '"BPN" "Tangerang Selatan"',
      '"Situ Rompong" BPN',
      '"calo" "BPN Tangsel"'
    ];

    const bingTask = Promise.allSettled(
      bingQueries.map(async (bq) => {
        const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(bq)}&format=rss&mkt=id-ID`;
        try {
          const res = await safeCrawlFetch(bingUrl, {
            signal: AbortSignal.timeout(5000),
            headers: BROWSER_HEADERS
          });
          if (!res.ok) return;
          const parsed = parser.parse(await readBoundedText(res, MAX_RSS_BYTES));
          const items: RSSItem[] = parsed?.rss?.channel?.item || [];
          const itemsArray = Array.isArray(items) ? items : [items];

          for (const it of itemsArray.slice(0, 15)) {
            if (!it.title || !it.link || !it.pubDate) continue;
            const normTitle = decodeHtmlEntities(it.title).trim().toLowerCase();
            if (seenKeys.has(normTitle)) continue;

            let realUrl = it.link;
            try {
              const parsedLink = new URL(it.link);
              const embedded = parsedLink.searchParams.get("url");
              if (embedded) realUrl = embedded;
            } catch {
              // keep original
            }

            let sourceName = "Portal Berita";
            const rawNewsSource = (it as Record<string, unknown>)["news:Source"];
            if (typeof rawNewsSource === "string" && rawNewsSource.trim()) {
              sourceName = rawNewsSource.trim();
            } else {
              try {
                sourceName = new URL(realUrl).hostname.replace(/^www\./, "");
              } catch {
                // fallback
              }
            }

            seenKeys.add(normTitle);
            candidates.push({
              title: it.title,
              url: realUrl,
              summary: it.description || it.title,
              sourceName,
              publishedDate: new Date(it.pubDate),
              defaultScope: "lokal",
              crawlerOrigin: "bing_news"
            });
          }
        } catch {
          // skip failed Bing RSS query
        }
      })
    );

    // Jalankan SUMBER 1, 2, 3, 4 secara PARALEL supaya tidak menumpuk latency saat domain >30
    await Promise.allSettled([googleNewsTask, directRssTask, ddgTask, bingTask]);

    // Stage 2: Decode URL Google News (terbatas 6 paralel agar tidak memblokir DNS) + Deep Micro-Media Probe (SUMBER 5)
    const googleDecodeTask = withTimeout(
      runWithConcurrency(
        googleLinksToDecode,
        6,
        async (item) => {
          try {
            const dec = await withTimeout(decoder.decode(item.link), 2000, "google_decode_timeout");
            if (dec?.status && dec.decoded_url && candidates[item.candidateIndex]) {
              candidates[item.candidateIndex].url = dec.decoded_url;
            }
          } catch {
            // keep original if decode fails or times out
          }
        },
        7_000
      ),
      8_000,
      "google_decode_deadline"
    ).catch(() => {});

    // =========================================================================
    // SUMBER 5: DEEP MICRO-MEDIA PROBE (CHEERIO HTML + SITEMAP + BLOGSPOT)
    // =========================================================================
    const nonRssDomains = orderedDomains
      .filter((d) => !domainsWithDirectRss.has(d.toLowerCase()) && !blockedDomains.has(d.toLowerCase()))
      .slice(0, Math.max(35, orderedDomains.length));

    const ID_MONTHS: Record<string, number> = {
      januari: 0, jan: 0,
      februari: 1, feb: 1, pebruari: 1,
      maret: 2, mar: 2,
      april: 3, apr: 3,
      mei: 4, may: 4,
      juni: 5, jun: 5,
      juli: 6, jul: 6,
      agustus: 7, agu: 7, agt: 7, aug: 7,
      september: 8, sep: 8, sept: 8,
      oktober: 9, okt: 9, oct: 9,
      november: 10, nov: 10,
      desember: 11, des: 11, dec: 11
    };

    const parseArticleDate = ($: cheerio.CheerioAPI, html: string, urlStr: string): Date | null => {
      const metaCandidates = [
        $('meta[property="article:published_time"]').attr("content"),
        $('meta[name="article:published_time"]').attr("content"),
        $('meta[name="pubdate"]').attr("content"),
        $('meta[name="publishdate"]').attr("content"),
        $("time[datetime]").first().attr("datetime")
      ];
      for (const raw of metaCandidates) {
        if (raw) {
          const d = new Date(raw.trim());
          if (!isNaN(d.getTime())) return d;
        }
      }

      // Extract datePublished from JSON-LD blocks cleanly
      const jsonLdScripts = $('script[type="application/ld+json"]')
        .map((_, el) => $(el).text())
        .get()
        .join("\n");
      const jsonDateMatch = jsonLdScripts.match(/"datePublished"\s*:\s*"([^"]+)"/i) ||
        html.match(/"datePublished"\s*:\s*"([^"]+)"/i);
      if (jsonDateMatch?.[1]) {
        const d = new Date(jsonDateMatch[1].trim());
        if (!isNaN(d.getTime())) return d;
      }

      const idDateMatch = html.match(
        /\b(\d{1,2})\s+(januari|jan|februari|feb|pebruari|maret|mar|april|apr|mei|may|juni|jun|juli|jul|agustus|agu|agt|aug|september|sep|sept|oktober|okt|oct|november|nov|desember|des|dec)\s+(202\d)\b/i
      );
      if (idDateMatch) {
        const day = Number(idDateMatch[1]);
        const month = ID_MONTHS[idDateMatch[2].toLowerCase()];
        const year = Number(idDateMatch[3]);
        if (month !== undefined && day >= 1 && day <= 31) {
          return new Date(Date.UTC(year, month, day, 5, 0, 0));
        }
      }

      const urlDateMatch = urlStr.match(/\/(202\d)\/(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])\//);
      if (urlDateMatch) {
        return new Date(Date.UTC(Number(urlDateMatch[1]), Number(urlDateMatch[2]) - 1, Number(urlDateMatch[3]), 5, 0, 0));
      }
      return null;
    };

    const htmlProbeTask = withTimeout(
      runWithConcurrency(
        nonRssDomains,
        10,
        async (domain) => {
          // 5A. Blogspot indie blogs
          if (domain.endsWith(".blogspot.com")) {
            const blogFeedUrl = `https://${domain}/feeds/posts/default?alt=rss&q=bpn+tangsel`;
            try {
              const res = await safeCrawlFetch(blogFeedUrl, {
                signal: AbortSignal.timeout(4000),
                headers: BROWSER_HEADERS
              });
              if (res.ok) {
                const parsed = parser.parse(await readBoundedText(res, MAX_RSS_BYTES));
                const items: RSSItem[] = parsed?.rss?.channel?.item || [];
                const arr = Array.isArray(items) ? items : [items];
                for (const it of arr.slice(0, 10)) {
                  if (!it.title || !it.link || !it.pubDate) continue;
                  const normTitle = decodeHtmlEntities(it.title).trim().toLowerCase();
                  if (seenKeys.has(normTitle)) continue;
                  seenKeys.add(normTitle);
                  candidates.push({
                    title: it.title,
                    url: it.link,
                    summary: it.description || it.title,
                    sourceName: domain,
                    publishedDate: new Date(it.pubDate),
                    defaultScope: "lokal",
                    crawlerOrigin: "html_probe"
                  });
                }
              }
            } catch {
              // ignore
            }
            return;
          }

          // 5B. Cheerio CMS/Promedia Search + Tag + Homepage + News Sitemap Probe
          const probePaths = [
            "/search?q=bpn",
            "/?s=bpn",
            "/search?q=bpn+tangsel",
            "/?s=bpn+tangsel",
            "/cari?q=bpn",
            "/tag/bpn-tangsel",
            "/tag/bpn",
            "/"
          ];
          const discoveredLinks = new Map<string, string>();
          const bareDomain = domain.toLowerCase().replace(/^www\./, "");
          const baseOrigins = domain.toLowerCase().startsWith("www.")
            ? [`https://${domain}`]
            : [`https://${domain}`, `https://www.${domain}`];

          for (const baseOrigin of baseOrigins) {
            if (discoveredLinks.size >= 4) break;
            let hostReachable = false;
            let hostBlocked = false;
            for (const probePath of probePaths) {
              if (discoveredLinks.size >= 4 || hostBlocked) break;
              try {
                const res = await safeCrawlFetch(`${baseOrigin}${probePath}`, {
                  signal: AbortSignal.timeout(3500),
                  headers: BROWSER_HEADERS
                });
                if (res.status === 403 || res.status === 429) {
                  hostBlocked = true;
                  break;
                }
                hostReachable = true;
                if (!res.ok) continue;
                const ct = res.headers.get("content-type") || "";
                if (!ct.includes("html")) continue;

                const html = await readBoundedText(res, 512 * 1024);
                const $ = cheerio.load(html);
                $("a[href]").each((_, el) => {
                  if (discoveredLinks.size >= 4) return false;
                  const rawHref = ($(el).attr("href") || "").trim();
                  if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("javascript:") || rawHref.startsWith("mailto:")) {
                    return;
                  }

                  let resolvedUrl: URL;
                  try {
                    resolvedUrl = new URL(rawHref, baseOrigin);
                  } catch {
                    return;
                  }
                  if (!/^https?:$/.test(resolvedUrl.protocol)) return;
                  const linkHost = resolvedUrl.hostname.toLowerCase().replace(/^www\./, "");
                  if (linkHost !== bareDomain && !linkHost.endsWith(`.${bareDomain}`)) return;

                  const fullUrl = resolvedUrl.toString();
                  if (/\/(tag|category|kategori|author|penulis|search|cari|page|wp-content|wp-admin|login|register)\//i.test(resolvedUrl.pathname)) return;
                  if (resolvedUrl.pathname === "/" || resolvedUrl.pathname.length < 6) return;

                  const rawAnchor = decodeHtmlEntities(
                    $(el).text() || $(el).attr("title") || $(el).attr("aria-label") || ""
                  )
                    .replace(/\s+/g, " ")
                    .trim();
                  const slugText = resolvedUrl.pathname.replace(/[-_/]+/g, " ").toLowerCase();
                  if (rawAnchor.length < 15 && slugText.length < 15) return;
                  if (rawAnchor.length > 240) return;

                  const textToCheck = `${rawAnchor.toLowerCase()} ${slugText}`;
                  if (!hasWordMatch(textToCheck, LAND_KEYWORDS)) return;

                  if (!discoveredLinks.has(fullUrl)) {
                    discoveredLinks.set(fullUrl, rawAnchor || slugText);
                  }
                });
              } catch {
                // skip unreachable path
              }
            }

            // 5C. XML News Sitemap fallback jika HTML search/tag belum menemukan cukup artikel
            if (!hostBlocked && discoveredLinks.size < 2) {
              for (const sitemapPath of ["/news-sitemap.xml", "/post-sitemap.xml"]) {
                if (discoveredLinks.size >= 4) break;
                try {
                  const smRes = await safeCrawlFetch(`${baseOrigin}${sitemapPath}`, {
                    signal: AbortSignal.timeout(3500),
                    headers: BROWSER_HEADERS
                  });
                  if (!smRes.ok) continue;
                  const smText = await readBoundedText(smRes, MAX_RSS_BYTES);
                  if (!smText.includes("<urlset")) continue;
                  const smParsed = parser.parse(smText);
                  const urlEntries = smParsed?.urlset?.url;
                  const entries = Array.isArray(urlEntries) ? urlEntries : urlEntries ? [urlEntries] : [];
                  for (const entry of entries.slice(0, 120)) {
                    const loc = typeof entry?.loc === "string" ? entry.loc.trim() : "";
                    if (!loc) continue;
                    const newsTitle = typeof entry?.["news:news"]?.["news:title"] === "string"
                      ? decodeHtmlEntities(entry["news:news"]["news:title"]).trim()
                      : "";
                    let slugText = "";
                    try {
                      slugText = new URL(loc).pathname.replace(/[-_/]+/g, " ").toLowerCase();
                    } catch {
                      continue;
                    }
                    const matchTarget = `${newsTitle.toLowerCase()} ${slugText}`;
                    if (hasWordMatch(matchTarget, LAND_KEYWORDS)) {
                      if (!discoveredLinks.has(loc)) {
                        discoveredLinks.set(loc, newsTitle || slugText);
                      }
                      if (discoveredLinks.size >= 4) break;
                    }
                  }
                } catch {
                  // skip unavailable sitemap
                }
              }
            }

            if ((hostReachable && discoveredLinks.size > 0) || hostBlocked) break;
          }

          // Fetch metadata (real published date & summary via Cheerio) for matched article pages
          for (const [articleUrl, anchorTitle] of Array.from(discoveredLinks.entries()).slice(0, 3)) {
            const normTitle = anchorTitle.toLowerCase();
            if (seenKeys.has(normTitle)) continue;
            try {
              const artRes = await safeCrawlFetch(articleUrl, {
                signal: AbortSignal.timeout(3500),
                headers: BROWSER_HEADERS
              });
              if (!artRes.ok) continue;
              const artHtml = await readBoundedText(artRes, 512 * 1024);
              const $art = cheerio.load(artHtml);

              const parsedDate = parseArticleDate($art, artHtml, articleUrl);
              if (!parsedDate || parsedDate < MIN_DATE) continue;

              const rawTitle =
                $art('meta[property="og:title"]').attr("content") ||
                $art("h1").first().text() ||
                $art("title").first().text() ||
                anchorTitle;
              const rawDesc =
                $art('meta[property="og:description"]').attr("content") ||
                $art('meta[name="description"]').attr("content") ||
                "";

              const paragraphs = $art("article p, .entry-content p, .read__content p, .post-content p, main p, p")
                .slice(0, 5)
                .map((_, el) => decodeHtmlEntities($art(el).text()).replace(/\s+/g, " ").trim())
                .get()
                .filter((p) => p.length > 30)
                .join(" ")
                .slice(0, 450);

              const finalTitle = decodeHtmlEntities(rawTitle).replace(/\s+/g, " ").trim() || anchorTitle;
              const finalNorm = finalTitle.toLowerCase();
              if (seenKeys.has(finalNorm)) continue;

              const baseSummary = decodeHtmlEntities(rawDesc).replace(/\s+/g, " ").trim();
              const finalSummary = [baseSummary, paragraphs].filter(Boolean).join(" ").trim() || finalTitle;

              seenKeys.add(normTitle);
              seenKeys.add(finalNorm);
              candidates.push({
                title: finalTitle,
                url: articleUrl,
                summary: finalSummary,
                sourceName: domain,
                publishedDate: parsedDate,
                defaultScope: "lokal",
                crawlerOrigin: "html_probe"
              });
            } catch {
              // ignore article fetch error
            }
          }
        },
        13_000
      ),
      14_000,
      "html_probe_deadline"
    ).catch(() => {});

    await Promise.allSettled([googleDecodeTask, htmlProbeTask]);

    // =========================================================================
    // SUMBER 6: OPTIONAL GOOGLE ALERTS / EXTRA RSS FEEDS (GOOGLE_ALERTS_RSS_URLS)
    // =========================================================================
    const extraAlertUrls = (process.env.GOOGLE_ALERTS_RSS_URLS || "")
      .split(",")
      .map((u) => u.trim())
      .filter((u) => u.startsWith("https://"))
      .slice(0, 6);

    if (extraAlertUrls.length > 0) {
      await Promise.allSettled(
        extraAlertUrls.map(async (alertUrl) => {
          try {
            const parsedUrl = new URL(alertUrl);
            const res = await safeCrawlFetch(alertUrl, {
              httpsOnly: true,
              signal: AbortSignal.timeout(5000),
              headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" }
            });
            if (!res.ok) return;

            const parsed = parser.parse(await readBoundedText(res, MAX_RSS_BYTES));
            // Support both Atom (<feed><entry>) used by Google Alerts and standard RSS (<rss><channel><item>)
            const atomEntries = parsed?.feed?.entry;
            if (atomEntries) {
              const entries = Array.isArray(atomEntries) ? atomEntries : [atomEntries];
              for (const entry of entries.slice(0, 20)) {
                const rawTitle = typeof entry.title === "object" ? entry.title["#text"] : entry.title;
                const rawLink = typeof entry.link === "object" ? entry.link["@_href"] : entry.link;
                const rawDate = entry.published || entry.updated;
                const rawContent = typeof entry.content === "object" ? entry.content["#text"] : entry.content;
                if (!rawTitle || !rawLink || !rawDate) continue;

                let cleanUrl = String(rawLink);
                try {
                  const u = new URL(cleanUrl);
                  const embedded = u.searchParams.get("url");
                  if (embedded) cleanUrl = embedded;
                } catch {
                  // keep
                }
                const cleanTitle = decodeHtmlEntities(String(rawTitle).replace(/<[^>]+>/g, " ")).trim();
                const normTitle = cleanTitle.toLowerCase();
                if (seenKeys.has(normTitle)) continue;

                let sourceName = "Google Alerts";
                try {
                  sourceName = new URL(cleanUrl).hostname.replace(/^www\./, "");
                } catch {
                  // fallback
                }

                seenKeys.add(normTitle);
                candidates.push({
                  title: cleanTitle,
                  url: cleanUrl,
                  summary: rawContent ? String(rawContent) : cleanTitle,
                  sourceName,
                  publishedDate: new Date(rawDate),
                  defaultScope: "lokal",
                  crawlerOrigin: "google_news"
                });
              }
            } else {
              const rssItems: RSSItem[] = parsed?.rss?.channel?.item || [];
              const arr = Array.isArray(rssItems) ? rssItems : [rssItems];
              for (const it of arr.slice(0, 20)) {
                if (!it.title || !it.link || !it.pubDate) continue;
                const normTitle = decodeHtmlEntities(it.title).trim().toLowerCase();
                if (seenKeys.has(normTitle)) continue;
                seenKeys.add(normTitle);
                candidates.push({
                  title: it.title,
                  url: it.link,
                  summary: it.description || it.title,
                  sourceName: parsedUrl.hostname.replace(/^www\./, ""),
                  publishedDate: new Date(it.pubDate),
                  defaultScope: "lokal",
                  crawlerOrigin: "direct_rss"
                });
              }
            }
          } catch {
            // ignore failed alert feed
          }
        })
      );
    }

    // Build & classify all valid candidates
    const allArticles: NewsItem[] = [];
    for (const cand of candidates) {
      const built = buildNewsItem(cand, customLocalDomains);
      if (built) {
        originStats[cand.crawlerOrigin]++;
        allArticles.push(built);
      }
    }

    // Sort strictly newest -> oldest
    allArticles.sort((a, b) => new Date(b.publishedAt.replace(" ", "T")).getTime() - new Date(a.publishedAt.replace(" ", "T")).getTime());

    const uniqueArticles = Array.from(
      new Map(allArticles.map((item) => [item.sourceUrl.trim().toLowerCase().replace(/\/+$/, ""), item])).values()
    );

    const payload = {
      success: true as const,
      count: uniqueArticles.length,
      sources: originStats,
      data: uniqueArticles,
    };
    if (crawlCache.size >= 10) {
      const oldestKey = crawlCache.keys().next().value;
      if (oldestKey !== undefined) crawlCache.delete(oldestKey);
    }
    crawlCache.set(cacheKey, { cachedAt: Date.now(), payload });

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error("[Crawl API] Gagal melakukan crawling:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil pembaruan radar berita." },
      { status: 500 }
    );
  }
}
