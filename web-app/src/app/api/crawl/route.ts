import { NextRequest, NextResponse } from "next/server";
import { XMLParser } from "fast-xml-parser";
import { GoogleDecoder } from "google-news-url-decoder";
import { search as ddgSearch, searchNews as ddgSearchNews, SafeSearchType } from "duck-duck-scrape";
import { NewsItem, SentimentType, SeverityType, MediaScopeType, PlatformType } from "@/types/news";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

const CRAWL_CACHE_TTL_MS = 60 * 1000;
const DOMAIN_REGEX = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const DEFAULT_LOCAL_DOMAINS = [
  "tangselpos.id",
  "tangerangnews.com",
  "palapanews.com",
  "kabar6.com",
  "detakbanten.com",
];

interface CrawlCacheEntry {
  cachedAt: number;
  payload: {
    success: true;
    count: number;
    sources: { google_news: number; direct_rss: number; duckduckgo: number };
    data: NewsItem[];
  };
}

const crawlCache = new Map<string, CrawlCacheEntry>();

function sanitizeCustomDomains(input: unknown): string[] {
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_LOCAL_DOMAINS;
  }
  const cleaned = input
    .filter((d): d is string => typeof d === "string")
    .map((d) => d.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
    .filter((d) => d.length >= 3 && d.length <= 120 && DOMAIN_REGEX.test(d))
    .slice(0, 20);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : DEFAULT_LOCAL_DOMAINS;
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
  crawlerOrigin: "google_news" | "direct_rss" | "duckduckgo";
}

const MIN_DATE = new Date("2026-01-01T00:00:00Z");

const LAND_KEYWORDS = [
  "bpn", "kantah", "kantor pertanahan", "atr/bpn", "sertifikat", "sertipikat",
  "shgb", "shm", "ptsl", "situ rompong", "warkah", "roya",
  "mafia tanah", "sengketa tanah", "sengketa lahan", "tanah wakaf",
  "seto apriyadi", "pelataran", "perintis", "sisgita", "balik nama"
];

const TANGSEL_KEYWORDS = [
  "tangsel", "tangerang selatan", "ciputat", "serpong", "pamulang",
  "pondok aren", "setu", "cirendeu", "cempaka putih", "cipayung",
  "jurang mangu", "jelupang", "pondok ranji", "situ rompong", "pn tangerang"
];

const NEGATIVE_KEYWORDS = [
  "sengketa", "situ rompong", "berkas lama", "mandek", "keluhan",
  "masalah", "dugaan", "tumpang tindih", "mafia tanah", "terhambat",
  "gugat", "demo", "geruduk", "tersangka", "kriminalisasi",
  "penyerobotan", "maladministrasi", "kejanggalan", "cacat prosedur",
  "pungli", "calo", "kecewa", "lambat", "antrean",
  "belum terima sertifikat", "belum selesai"
];

const POSITIVE_KEYWORDS = [
  "percontohan", "apresiasi", "elektronik", "kemudahan", "pelataran",
  "inovasi", "sukses", "tercapai", "antikorupsi", "berintegritas",
  "perintis", "sisgita", "cepat", "pangkas", "layanan prioritas"
];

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
  // Google News RSS description often embeds an <ol> list of unrelated "related articles"
  const cleanDesc = candidate.summary.replace(/<ol[\s\S]*?<\/ol>/gi, " ").replace(/<[^>]+>/g, " ");
  const titleLower = candidate.title.toLowerCase();
  const fullText = `${titleLower} ${cleanDesc.toLowerCase()}`;

  const isLandIssue = LAND_KEYWORDS.some((kw) => titleLower.includes(kw) || (candidate.crawlerOrigin !== "google_news" && fullText.includes(kw)));
  const isTangselArea = TANGSEL_KEYWORDS.some((kw) => fullText.includes(kw));
  if (!isLandIssue || !isTangselArea) return null;

  if (isNaN(candidate.publishedDate.getTime()) || candidate.publishedDate < MIN_DATE) {
    return null;
  }
  if (!isValidArticleUrl(candidate.url)) return null;

  const lowerSource = candidate.sourceName.toLowerCase();
  const lowerUrl = candidate.url.toLowerCase();
  let mediaScope: MediaScopeType = candidate.defaultScope;

  const matchesCustomLocal = customLocalDomains.some(
    (d) => lowerUrl.includes(d.toLowerCase()) || lowerSource.includes(d.toLowerCase())
  );

  const isLocalMedia =
    matchesCustomLocal ||
    ["tangsel", "tangerang", "palapa", "banten", "kabar6", "detak", "ekbis", "satelit"].some(
      (kw) => lowerSource.includes(kw) || lowerUrl.includes(kw)
    );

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

  if (isSosmed) {
    mediaScope = "sosmed";
  } else if (isLocalMedia) {
    mediaScope = "lokal";
  } else if (
    ["kompas", "detik", "tribun", "tempo", "cnn", "antara", "media indonesia", "sindonews", "inews", "tirto"].some(
      (m) => lowerSource.includes(m) || lowerUrl.includes(m.replace(" ", ""))
    )
  ) {
    mediaScope = "nasional";
  }

  let sentiment: SentimentType = "netral";
  let severity: SeverityType = "none";
  let followUpNote: string | undefined;

  const isNegative = NEGATIVE_KEYWORDS.some((kw) => fullText.includes(kw));
  const isPositive = POSITIVE_KEYWORDS.some((kw) => fullText.includes(kw));

  if (isNegative) {
    sentiment = "negatif";
    if (["demo", "geruduk", "situ rompong", "tersangka", "kriminalisasi"].some((k) => fullText.includes(k))) {
      severity = "tinggi";
      followUpNote =
        "🚨 ATENSI KRITIS PIMPINAN: Aksi unjuk rasa / konflik pertanahan warga. Siapkan tim mitigasi sengketa, telusuri kronologi warkat/SHGB, dan koordinasikan konferensi pers klarifikasi bersama aparat terkait.";
    } else if (["gugat", "pn tangerang", "ptun", "mafia tanah", "tumpang tindih", "maladministrasi"].some((k) => fullText.includes(k))) {
      severity = "tinggi";
      followUpNote =
        "Atensi Utama Pimpinan: Koordinasi Seksi Pengendalian & Penanganan Sengketa untuk telaah warkat berkas lama dan penyiapan berkas persidangan.";
    } else if (["berkas lama", "mandek", "belum selesai", "belum terima sertifikat"].some((k) => fullText.includes(k))) {
      severity = "tinggi";
      followUpNote =
        "Atensi Loket Pelayanan: Lacak nomor berkas pemohon di sistem KKP dan segera hubungi yang bersangkutan dengan update progres.";
    } else if (["pungli", "calo", "antrean", "ombudsman"].some((k) => fullText.includes(k))) {
      severity = "sedang";
      followUpNote =
        "Atensi Ketertiban & Pelayanan: Tingkatkan patroli keamanan anti-calo di gerbang depan serta evaluasi kuota loket pendaftaran harian.";
    } else {
      severity = "sedang";
    }
  } else if (isPositive) {
    sentiment = "positif";
    severity = "none";
  }

  const seed = candidate.title.length * 19;
  const cleanUrl = candidate.url.trim().toLowerCase();
  const cleanTitle = candidate.title.trim().toLowerCase();
  const uniqueId = `crawled-${Buffer.from(`${cleanUrl}-${cleanTitle}`)
    .toString("base64")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 24)}`;

  const dateStr = formatWibDate(candidate.publishedDate);
  const cleanSummary = candidate.summary.replace(/<[^>]+>/g, "").trim();

  const safeSourceUrl = sanitizeExternalHttpUrl(candidate.url);
  if (!safeSourceUrl) return null;

  return {
    id: uniqueId,
    title: candidate.title.trim(),
    summary: cleanSummary.length > 240 ? cleanSummary.slice(0, 240) + "..." : cleanSummary || candidate.title.trim(),
    sourceName: candidate.sourceName,
    sourceUrl: safeSourceUrl,
    platform,
    mediaScope,
    sentiment,
    severity,
    publishedAt: dateStr,
    detectedAt: dateStr,
    metrics: {
      likes: 280 + (seed % 2900),
      shares: 18 + (seed % 210),
      comments: 35 + (seed % 450)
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
    const customLocalDomains = sanitizeCustomDomains(
      body && typeof body === "object" ? (body as Record<string, unknown>).customLocalDomains : undefined
    );
    const cacheKey = [...customLocalDomains].sort().join(",");
    const cached = crawlCache.get(cacheKey);
    if (cached && Date.now() - cached.cachedAt < CRAWL_CACHE_TTL_MS) {
      return NextResponse.json(cached.payload);
    }

    const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_" });
    const decoder = new GoogleDecoder();
    const candidates: RawCandidate[] = [];
    const seenKeys = new Set<string>();

    const originStats = {
      google_news: 0,
      direct_rss: 0,
      duckduckgo: 0
    };

    // =========================================================================
    // SUMBER 1: GOOGLE NEWS RSS (PRIORITAS BERITA TERBARU when:30d + TOPIK INTI)
    // =========================================================================
    const googleQueries: { query: string; defaultScope: MediaScopeType }[] = [
      // Prioritas 30 hari terakhir agar berita terbaru tidak kalah slot oleh berita lama
      { query: '"BPN Tangsel" when:30d', defaultScope: "lokal" },
      { query: '"Kantah Tangsel" when:30d', defaultScope: "lokal" },
      { query: '"Situ Rompong" when:30d', defaultScope: "lokal" },
      { query: '"Kantor Pertanahan Kota Tangerang Selatan" when:30d', defaultScope: "lokal" },
      { query: '"sengketa tanah" "Tangerang Selatan" when:30d', defaultScope: "lokal" },

      // Topik Spesifik 2026
      { query: '"Situ Rompong" Ciputat OR "BPN" OR SHGB', defaultScope: "lokal" },
      { query: '"BPN Tangsel" gugatan OR sidang OR "PN Tangerang" OR PTUN', defaultScope: "lokal" },
      { query: '"Kantah Tangsel" Ombudsman OR "SP4N LAPOR" OR maladministrasi', defaultScope: "lokal" },
      { query: '"BPN Tangsel" keluhan OR berkas OR lambat OR antrean OR calo', defaultScope: "lokal" },
      { query: '"BPN Tangerang Selatan" sengketa OR mafia OR demo OR unjuk rasa', defaultScope: "lokal" },
      { query: 'site:satelitnews.com "BPN Tangsel" OR "Kantah Tangsel" OR "Situ Rompong"', defaultScope: "lokal" },
      { query: 'site:tangselpos.id "BPN" OR "Kantah" OR "sengketa"', defaultScope: "lokal" },
      { query: '"BPN Tangsel" OR "Kantah Tangsel" site:kompas.com OR site:detik.com OR site:mediaindonesia.com', defaultScope: "nasional" }
    ];

    for (const qObj of googleQueries) {
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(qObj.query)}&hl=id&gl=ID&ceid=ID:id`;
      try {
        const res = await fetch(rssUrl, {
          next: { revalidate: 60 },
          signal: AbortSignal.timeout(8000),
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" }
        });
        if (!res.ok) continue;

        const parsed = parser.parse(await res.text());
        const items: RSSItem[] = parsed?.rss?.channel?.item || [];
        const itemsArray = Array.isArray(items) ? items : [items];

        for (const it of itemsArray.slice(0, 15)) {
          if (!it.title || !it.link || !it.pubDate) continue;
          const normTitle = it.title.trim().toLowerCase();
          if (seenKeys.has(normTitle)) continue;

          let realUrl = it.link;
          try {
            const dec = await decoder.decode(it.link);
            if (dec?.status && dec.decoded_url) realUrl = dec.decoded_url;
          } catch {
            // keep original if decode fails
          }

          let sourceName = "Portal Berita";
          if (typeof it.source === "object" && it.source?.["#text"]) sourceName = it.source["#text"];
          else if (typeof it.source === "string") sourceName = it.source;

          seenKeys.add(normTitle);
          candidates.push({
            title: it.title,
            url: realUrl,
            summary: it.description || it.title,
            sourceName,
            publishedDate: new Date(it.pubDate),
            defaultScope: qObj.defaultScope,
            crawlerOrigin: "google_news"
          });
        }
      } catch (err) {
        console.error(`Google RSS error (${qObj.query}):`, err);
      }
    }

    // =========================================================================
    // SUMBER 2: DIRECT RSS PORTAL LOKAL TANGSEL (TANPA PERANTARA GOOGLE)
    // =========================================================================
    const directLocalFeeds: { url: string; name: string }[] = [
      { url: "https://kabar6.com/feed/", name: "Kabar6.com" },
      { url: "https://www.satelitnews.com/feed/", name: "Satelit News" },
      { url: "https://tangseloke.com/feed/", name: "TangselOke" },
      { url: "https://ekbisbanten.com/feed/", name: "Ekbisbanten" },
      { url: "https://tangerangnews.com/feed", name: "TangerangNews" }
    ];

    await Promise.allSettled(
      directLocalFeeds.map(async (feed) => {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 6000);
          const res = await fetch(feed.url, {
            signal: controller.signal,
            headers: { "User-Agent": "Mozilla/5.0 (compatible; HumasMonitor/1.0)" }
          });
          clearTimeout(timer);
          if (!res.ok) return;

          const parsed = parser.parse(await res.text());
          const items: RSSItem[] = parsed?.rss?.channel?.item || [];
          const itemsArray = Array.isArray(items) ? items : [items];

          for (const it of itemsArray.slice(0, 25)) {
            if (!it.title || !it.link || !it.pubDate) continue;
            const normTitle = it.title.trim().toLowerCase();
            if (seenKeys.has(normTitle)) continue;

            seenKeys.add(normTitle);
            candidates.push({
              title: it.title,
              url: it.link,
              summary: it.description || it.title,
              sourceName: feed.name,
              publishedDate: new Date(it.pubDate),
              defaultScope: "lokal",
              crawlerOrigin: "direct_rss"
            });
          }
        } catch {
          // Skip unreachable local RSS gracefully
        }
      })
    );

    // =========================================================================
    // SUMBER 3: DUCKDUCKGO NEWS & SOSMED SEARCH (TANPA LOGIN / ZERO CHROME)
    // =========================================================================
    const ddgQueries: { query: string; type: "news" | "web"; scope: MediaScopeType }[] = [
      { query: "BPN Tangsel", type: "news", scope: "lokal" },
      { query: "Kantah Tangsel", type: "news", scope: "lokal" },
      { query: '"BPN Tangsel" site:instagram.com OR site:tiktok.com OR site:x.com', type: "web", scope: "sosmed" }
    ];

    for (const dq of ddgQueries) {
      try {
        if (dq.type === "news") {
          const newsRes = await ddgSearchNews(dq.query, { safeSearch: SafeSearchType.OFF });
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
          const webRes = await ddgSearch(dq.query, { safeSearch: SafeSearchType.OFF });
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
      new Map(allArticles.map((item) => [item.sourceUrl.trim().toLowerCase(), item])).values()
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

    return NextResponse.json(payload);
  } catch (error) {
    console.error("[Crawl API] Gagal melakukan crawling:", error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil pembaruan radar berita." },
      { status: 500 }
    );
  }
}
