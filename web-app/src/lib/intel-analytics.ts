import { hasDatabaseConfig, queryDb } from "@/lib/db";
import { formatWibDateKey, parseWibTimestampMs } from "@/lib/wib-time";
import type { SentimentType } from "@/types/news";

export interface IntelDocumentInput {
  id: string;
  sourceGroup: "social" | "news";
  platform: string;
  text: string;
  publishedAt: string;
  sentiment: SentimentType;
  isAlert?: boolean;
}

export interface IntelKeywordStat {
  term: string;
  count: number;
  positive: number;
  negative: number;
  neutral: number;
  dominantSentiment: SentimentType;
}

export interface IntelDailyBucket {
  date: string;
  positive: number;
  neutral: number;
  negative: number;
  alerts: number;
  total: number;
}

export interface IntelSpikeAlert {
  isSpike: boolean;
  severity: "normal" | "warning" | "critical";
  recent24hCount: number;
  baselineDailyAvg: number;
  ratio: number;
  topIssues: string[];
}

export interface CommandCenterIntelResult {
  days: number;
  totalAnalyzed: number;
  breakdown: {
    news: number;
    social: number;
    positive: number;
    neutral: number;
    negative: number;
    alerts: number;
  };
  dailySeries: IntelDailyBucket[];
  spike: IntelSpikeAlert;
  topKeywords: IntelKeywordStat[];
  topBigrams: IntelKeywordStat[];
  generatedAt: string;
}

const STOPWORDS = new Set([
  "yang", "dan", "di", "ke", "dari", "untuk", "pada", "dengan", "ini", "itu",
  "atau", "ada", "juga", "tidak", "tak", "bukan", "bisa", "dapat", "akan",
  "sudah", "telah", "sedang", "masih", "lagi", "kami", "kita", "mereka",
  "saya", "aku", "anda", "kamu", "dia", "beliau", "nya", "oleh", "dalam",
  "karena", "sebab", "agar", "supaya", "jika", "bila", "kalau", "saat",
  "ketika", "setelah", "sebelum", "selama", "antara", "seperti", "secara",
  "tersebut", "hingga", "sampai", "bahwa", "sebagai", "lebih", "paling",
  "sangat", "banget", "sekali", "hanya", "cuma", "saja", "pun", "lah",
  "jadi", "menjadi", "membuat", "dilakukan", "melalui", "terhadap",
  "tentang", "atas", "bawah", "bagi", "para", "semua", "setiap", "banyak",
  "beberapa", "satu", "dua", "tiga", "kota", "kabupaten", "selatan",
  "tangerang", "tangsel", "warga", "masyarakat", "kantor", "hari", "minggu",
  "bulan", "tahun", "wib", "min", "admin", "kak", "pak", "ibu", "bapak",
  "mas", "mbak", "bang", "halo", "selamat", "pagi", "siang", "sore",
  "malam", "info", "berita", "video", "foto", "simak", "yuk", "cek",
  "mari", "bersama", "resmi", "unggah", "unggahan", "komentar", "pos",
  "post", "via", "http", "https", "www", "com", "co", "id", "net", "org",
  "gak", "nggak", "ndak", "kalo", "kalau", "yg", "dg", "dgn", "utk",
  "tdk", "sdh", "blm", "krn", "kpd", "tsb", "dll", "dsb", "nih", "sih",
  "deh", "dong", "aja", "kok", "kan", "loh", "ya", "iya", "apa", "siapa",
  "mana", "kapan", "gimana", "bagaimana", "kenapa", "mengapa",
]);

function tokenizeText(raw: string): string[] {
  const cleaned = raw
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/@[a-z0-9._-]+/g, " ")
    .replace(/#[a-z0-9_]+/g, (m) => ` ${m.slice(1)} `)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!cleaned) return [];

  const tokens: string[] = [];
  for (const part of cleaned.split(/\s+/)) {
    if (part.length < 3 || part.length > 28) continue;
    if (/^\d+$/.test(part)) continue;
    if (STOPWORDS.has(part)) continue;
    tokens.push(part);
  }
  return tokens;
}

function dominantSentiment(pos: number, neg: number, neu: number): SentimentType {
  if (neg > pos && neg >= neu) return "negatif";
  if (pos > neg && pos >= neu) return "positif";
  if (neg > 0 && neg === pos) return "negatif";
  return "netral";
}

function buildDateWindowKeys(days: number, nowMs: number): string[] {
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    keys.push(formatWibDateKey(nowMs - offset * 24 * 60 * 60 * 1000));
  }
  return keys;
}

function extractWibDateKey(publishedAt: string): string {
  const trimmed = (publishedAt || "").trim();
  const direct = trimmed.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(direct)) return direct;
  const parsed = parseWibTimestampMs(trimmed);
  return parsed > 0 ? formatWibDateKey(parsed) : "";
}

function accumulateTerms(
  target: Map<string, { count: number; positive: number; negative: number; neutral: number; weight: number }>,
  terms: Iterable<string>,
  sentiment: SentimentType,
  isAlert: boolean
) {
  const weight = isAlert || sentiment === "negatif" ? 1.25 : 1;
  for (const term of terms) {
    const entry = target.get(term) || {
      count: 0,
      positive: 0,
      negative: 0,
      neutral: 0,
      weight: 0,
    };
    entry.count += 1;
    entry.weight += weight;
    if (sentiment === "positif") entry.positive += 1;
    else if (sentiment === "negatif") entry.negative += 1;
    else entry.neutral += 1;
    target.set(term, entry);
  }
}

function rankTermMap(
  map: Map<string, { count: number; positive: number; negative: number; neutral: number; weight: number }>,
  minCount: number,
  limit: number
): IntelKeywordStat[] {
  return Array.from(map.entries())
    .filter(([, v]) => v.count >= minCount)
    .sort((a, b) => b[1].count - a[1].count || b[1].weight - a[1].weight || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([term, v]) => ({
      term,
      count: v.count,
      positive: v.positive,
      negative: v.negative,
      neutral: v.neutral,
      dominantSentiment: dominantSentiment(v.positive, v.negative, v.neutral),
    }));
}

/** Analisis topik, frasa, tren harian WIB, dan deteksi lonjakan isu lokal (tanpa AI berbayar). */
export function analyzeIntelDocuments(
  docs: IntelDocumentInput[],
  options: { days?: number; nowMs?: number } = {}
): CommandCenterIntelResult {
  const days = Math.max(1, Math.min(90, Math.round(options.days || 14)));
  const nowMs = options.nowMs ?? Date.now();
  const windowKeys = buildDateWindowKeys(days, nowMs);
  const minWindowDate = windowKeys[0];
  const todayKey = formatWibDateKey(nowMs);
  const bucketMap = new Map<string, IntelDailyBucket>();
  for (const date of windowKeys) {
    bucketMap.set(date, { date, positive: 0, neutral: 0, negative: 0, alerts: 0, total: 0 });
  }

  const unigrams = new Map<
    string,
    { count: number; positive: number; negative: number; neutral: number; weight: number }
  >();
  const bigrams = new Map<
    string,
    { count: number; positive: number; negative: number; neutral: number; weight: number }
  >();
  const recentNegativeIssueCounts = new Map<string, number>();

  const cutoff24h = nowMs - 24 * 60 * 60 * 1000;
  const cutoff8d = nowMs - 8 * 24 * 60 * 60 * 1000;

  let analyzedCount = 0;
  let newsCount = 0;
  let socialCount = 0;
  let positiveTotal = 0;
  let neutralTotal = 0;
  let negativeTotal = 0;
  let alertTotal = 0;
  let recent24hNegOrAlert = 0;
  let baseline7dNegOrAlert = 0;

  for (const doc of docs) {
    const dateKey = extractWibDateKey(doc.publishedAt);
    const ts = parseWibTimestampMs(doc.publishedAt);
    const isAlert = Boolean(doc.isAlert);
    const isRecent24h =
      ts > 0 ? ts >= cutoff24h && ts <= nowMs + 60 * 60 * 1000 : dateKey === todayKey;
    const inSelectedWindow =
      days === 1
        ? isRecent24h
        : Boolean(dateKey && dateKey >= minWindowDate && dateKey <= todayKey);

    const tokens = tokenizeText(doc.text || "");
    const uniqueUnigrams = new Set(tokens);

    if (inSelectedWindow) {
      analyzedCount += 1;
      if (doc.sourceGroup === "news") newsCount += 1;
      else socialCount += 1;

      if (doc.sentiment === "positif") positiveTotal += 1;
      else if (doc.sentiment === "negatif") negativeTotal += 1;
      else neutralTotal += 1;

      if (isAlert) alertTotal += 1;

      const uniqueBigrams = new Set<string>();
      for (let i = 0; i < tokens.length - 1; i += 1) {
        if (tokens[i] === tokens[i + 1]) continue;
        uniqueBigrams.add(`${tokens[i]} ${tokens[i + 1]}`);
      }

      accumulateTerms(unigrams, uniqueUnigrams, doc.sentiment, isAlert);
      accumulateTerms(bigrams, uniqueBigrams, doc.sentiment, isAlert);

      const bucket = dateKey ? bucketMap.get(dateKey) : undefined;
      if (bucket) {
        bucket.total += 1;
        if (doc.sentiment === "positif") bucket.positive += 1;
        else if (doc.sentiment === "negatif") bucket.negative += 1;
        else bucket.neutral += 1;
        if (isAlert) bucket.alerts += 1;
      }
    }

    if (doc.sentiment === "negatif" || isAlert) {
      const isBaseline7d =
        ts > 0
          ? ts >= cutoff8d && ts < cutoff24h
          : Boolean(dateKey && dateKey < todayKey && dateKey >= formatWibDateKey(cutoff8d));

      if (isRecent24h) {
        recent24hNegOrAlert += 1;
        for (const term of uniqueUnigrams) {
          recentNegativeIssueCounts.set(term, (recentNegativeIssueCounts.get(term) || 0) + 1);
        }
      } else if (isBaseline7d) {
        baseline7dNegOrAlert += 1;
      }
    }
  }

  const baselineDailyAvg = Number((baseline7dNegOrAlert / 7).toFixed(2));
  const ratio =
    baselineDailyAvg > 0
      ? Number((recent24hNegOrAlert / baselineDailyAvg).toFixed(2))
      : recent24hNegOrAlert > 0
        ? recent24hNegOrAlert
        : 0;

  let isSpike = false;
  let severity: IntelSpikeAlert["severity"] = "normal";
  if (baselineDailyAvg > 0 && recent24hNegOrAlert >= 2 && ratio >= 1.5) {
    isSpike = true;
    severity = ratio >= 2.5 || recent24hNegOrAlert >= 5 ? "critical" : "warning";
  } else if (baselineDailyAvg === 0 && recent24hNegOrAlert >= 3) {
    isSpike = true;
    severity = recent24hNegOrAlert >= 5 ? "critical" : "warning";
  }

  const topIssues = Array.from(recentNegativeIssueCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4)
    .map(([term]) => term);

  return {
    days,
    totalAnalyzed: analyzedCount,
    breakdown: {
      news: newsCount,
      social: socialCount,
      positive: positiveTotal,
      neutral: neutralTotal,
      negative: negativeTotal,
      alerts: alertTotal,
    },
    dailySeries: windowKeys.map((d) => bucketMap.get(d)!),
    spike: {
      isSpike,
      severity,
      recent24hCount: recent24hNegOrAlert,
      baselineDailyAvg,
      ratio,
      topIssues,
    },
    topKeywords: rankTermMap(unigrams, 1, 24),
    topBigrams: rankTermMap(bigrams, analyzedCount >= 6 ? 2 : 1, 10),
    generatedAt: new Date(nowMs).toISOString(),
  };
}

export async function computeCommandCenterIntel(options: {
  days?: number;
  source?: "all" | "news" | "social";
} = {}): Promise<CommandCenterIntelResult> {
  const days = Math.max(1, Math.min(90, Math.round(options.days || 14)));
  const source = options.source || "all";
  if (!hasDatabaseConfig()) {
    return analyzeIntelDocuments([], { days });
  }

  const docs: IntelDocumentInput[] = [];

  if (source === "all" || source === "news") {
    const newsRes = await queryDb<{
      id: string;
      platform: string;
      title: string;
      summary: string;
      published_at: string;
      sentiment: SentimentType;
      severity: string;
    }>(
      `SELECT id, platform, title, summary, published_at, sentiment, severity
       FROM news_items
       WHERE published_at >= '2026-01-01'
       ORDER BY published_at DESC, created_at DESC
       LIMIT 600`
    );
    for (const r of newsRes.rows) {
      docs.push({
        id: r.id,
        sourceGroup: "news",
        platform: r.platform,
        text: `${r.title} ${r.summary}`.trim(),
        publishedAt: r.published_at,
        sentiment: r.sentiment,
        isAlert: r.severity === "tinggi",
      });
    }
  }

  if (source === "all" || source === "social") {
    const socialRes = await queryDb<{
      id: string;
      platform: string;
      text: string;
      published_at: string;
      sentiment: SentimentType;
      is_alert: boolean;
    }>(
      `SELECT id, platform, text, published_at, sentiment, is_alert
       FROM social_mentions
       ORDER BY published_at DESC, last_synced_at DESC
       LIMIT 600`
    );
    for (const r of socialRes.rows) {
      docs.push({
        id: r.id,
        sourceGroup: "social",
        platform: r.platform,
        text: r.text,
        publishedAt: r.published_at,
        sentiment: r.sentiment,
        isAlert: r.is_alert,
      });
    }
  }

  return analyzeIntelDocuments(docs, { days });
}
