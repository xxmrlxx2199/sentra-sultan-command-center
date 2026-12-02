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
  actorName?: string;
  targetHandle?: string;
  itemKind?: string;
  sourceType?: string;
  url?: string;
}

export interface IntelActorStat {
  actor: string;
  count: number;
  positive: number;
  negative: number;
  neutral: number;
  alerts: number;
  dominantSentiment: SentimentType;
  negativeShare: number;
  platforms: string[];
}

export interface IntelTargetStat {
  target: string;
  count: number;
  positive: number;
  negative: number;
  neutral: number;
  dominantSentiment: SentimentType;
}

export interface IntelDuplicateCluster {
  id: string;
  sampleText: string;
  count: number;
  distinctActors: number;
  actors: string[];
  platforms: string[];
  similarityPct: number;
  sentiment: SentimentType;
  lastSeen: string;
}

export interface IntelFrequencyAnomaly {
  actor: string;
  count: number;
  burst2hMax: number;
  negative: number;
  dominantSentiment: SentimentType;
  reason: string;
  platforms: string[];
  sampleText: string;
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
  contributors: {
    topPortals: IntelActorStat[];
    topVoices: IntelActorStat[];
    topTargets: IntelTargetStat[];
  };
  anomalies: {
    duplicateClusters: IntelDuplicateCluster[];
    frequencySpikes: IntelFrequencyAnomaly[];
  };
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
  "baru", "langsung",
]);

const OFFICIAL_SOCIAL_ACTORS = new Set([
  "@kantahtangsel",
  "@bpntangsel",
  "@atrbpntangsel",
  "kantah tangerang selatan",
  "kantor pertanahan kota tangerang selatan",
  "kantah bpn tangsel",
]);

const PLACEHOLDER_SOCIAL_ACTORS = new Set([
  "",
  "warga",
  "warganet",
  "@warga",
  "@warganet",
  "@warga_instagram",
  "@warga_threads",
  "@warga_twitter",
  "@warga_tiktok",
  "@popular",
  "anonymous",
]);

interface ActorAccumulator {
  displayActor: string;
  count: number;
  positive: number;
  negative: number;
  neutral: number;
  alerts: number;
  platforms: Set<string>;
}

interface SocialPatternItem {
  doc: IntelDocumentInput;
  actor: string;
  ts: number;
  normalizedText: string;
  tokenSet: Set<string>;
}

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

function normalizePatternText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/@[a-z0-9._-]+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resolveSocialActor(doc: IntelDocumentInput): string {
  return (doc.actorName || "").trim();
}

function isOfficialSocialDoc(doc: IntelDocumentInput, actor: string): boolean {
  const lowerActor = actor.toLowerCase();
  if (OFFICIAL_SOCIAL_ACTORS.has(lowerActor)) return true;
  return doc.sourceType === "official" && doc.itemKind === "post";
}

function recordActorStats(
  map: Map<string, ActorAccumulator>,
  rawActor: string,
  sentiment: SentimentType,
  isAlert: boolean,
  platform: string
) {
  const clean = rawActor.trim();
  const key = clean.toLowerCase();
  if (!key) return;
  const entry = map.get(key) || {
    displayActor: clean,
    count: 0,
    positive: 0,
    negative: 0,
    neutral: 0,
    alerts: 0,
    platforms: new Set<string>(),
  };
  entry.count += 1;
  if (sentiment === "positif") entry.positive += 1;
  else if (sentiment === "negatif") entry.negative += 1;
  else entry.neutral += 1;
  if (isAlert) entry.alerts += 1;
  if (platform) entry.platforms.add(platform);
  map.set(key, entry);
}

function rankActorStats(map: Map<string, ActorAccumulator>, limit: number): IntelActorStat[] {
  return Array.from(map.values())
    .sort((a, b) => b.count - a.count || b.negative - a.negative || a.displayActor.localeCompare(b.displayActor))
    .slice(0, limit)
    .map((entry) => ({
      actor: entry.displayActor,
      count: entry.count,
      positive: entry.positive,
      negative: entry.negative,
      neutral: entry.neutral,
      alerts: entry.alerts,
      dominantSentiment: dominantSentiment(entry.positive, entry.negative, entry.neutral),
      negativeShare: entry.count > 0 ? Math.round((entry.negative / entry.count) * 100) : 0,
      platforms: Array.from(entry.platforms),
    }));
}

function computeTokenJaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  let overlap = 0;
  for (const token of small) {
    if (large.has(token)) overlap += 1;
  }
  return overlap === 0 ? 0 : overlap / (a.size + b.size - overlap);
}

function measureCopySimilarity(a: SocialPatternItem, b: SocialPatternItem): number {
  if (
    a.normalizedText.length >= 20 &&
    a.normalizedText === b.normalizedText &&
    a.normalizedText.split(" ").length >= 4
  ) {
    return 1;
  }
  if (a.tokenSet.size < 4 || b.tokenSet.size < 4) return 0;
  return computeTokenJaccard(a.tokenSet, b.tokenSet);
}

function detectDuplicateClusters(items: SocialPatternItem[]): IntelDuplicateCluster[] {
  const candidates = items
    .filter((item) => item.tokenSet.size >= 4 || (item.normalizedText.length >= 20 && item.normalizedText.split(" ").length >= 4))
    .slice(0, 250);
  const used = new Set<number>();
  const clusters: IntelDuplicateCluster[] = [];

  for (let i = 0; i < candidates.length; i += 1) {
    if (used.has(i)) continue;
    const seed = candidates[i];
    const members: SocialPatternItem[] = [seed];
    let minSimilarity = 1;

    for (let j = i + 1; j < candidates.length; j += 1) {
      if (used.has(j)) continue;
      const sim = measureCopySimilarity(seed, candidates[j]);
      if (sim >= 0.68) {
        used.add(j);
        members.push(candidates[j]);
        if (sim < minSimilarity) minSimilarity = sim;
      }
    }

    if (members.length < 2) continue;
    used.add(i);

    const actors = new Set<string>();
    const platforms = new Set<string>();
    let pos = 0;
    let neg = 0;
    let neu = 0;
    let lastSeen = "";

    for (const m of members) {
      const cleanActor = m.actor && !PLACEHOLDER_SOCIAL_ACTORS.has(m.actor.toLowerCase()) ? m.actor : "";
      if (cleanActor) actors.add(cleanActor);
      if (m.doc.platform) platforms.add(m.doc.platform);
      if (m.doc.sentiment === "positif") pos += 1;
      else if (m.doc.sentiment === "negatif") neg += 1;
      else neu += 1;
      if (m.doc.publishedAt > lastSeen) lastSeen = m.doc.publishedAt;
    }

    clusters.push({
      id: `dup-${seed.doc.id}`,
      sampleText: seed.doc.text.replace(/\s+/g, " ").trim().slice(0, 160),
      count: members.length,
      distinctActors: Math.max(1, actors.size),
      actors: Array.from(actors).slice(0, 4),
      platforms: Array.from(platforms),
      similarityPct: Math.round(minSimilarity * 100),
      sentiment: dominantSentiment(pos, neg, neu),
      lastSeen,
    });
  }

  return clusters
    .sort((a, b) => b.count - a.count || b.distinctActors - a.distinctActors || b.similarityPct - a.similarityPct)
    .slice(0, 6);
}

function detectFrequencyAnomalies(items: SocialPatternItem[]): IntelFrequencyAnomaly[] {
  const byActor = new Map<string, SocialPatternItem[]>();
  for (const item of items) {
    const key = item.actor.toLowerCase();
    if (!key || PLACEHOLDER_SOCIAL_ACTORS.has(key) || OFFICIAL_SOCIAL_ACTORS.has(key)) continue;
    const list = byActor.get(key) || [];
    list.push(item);
    byActor.set(key, list);
  }

  const anomalies: IntelFrequencyAnomaly[] = [];
  const twoHoursMs = 2 * 60 * 60 * 1000;

  for (const list of byActor.values()) {
    if (list.length < 3) continue;
    const validTs = list
      .map((entry) => entry.ts)
      .filter((ts) => ts > 0)
      .sort((a, b) => a - b);

    let burst2hMax = 1;
    let left = 0;
    for (let right = 0; right < validTs.length; right += 1) {
      while (validTs[right] - validTs[left] > twoHoursMs) {
        left += 1;
      }
      burst2hMax = Math.max(burst2hMax, right - left + 1);
    }

    let pos = 0;
    let neg = 0;
    let neu = 0;
    const platforms = new Set<string>();
    for (const entry of list) {
      if (entry.doc.sentiment === "positif") pos += 1;
      else if (entry.doc.sentiment === "negatif") neg += 1;
      else neu += 1;
      if (entry.doc.platform) platforms.add(entry.doc.platform);
    }

    const isBurst = burst2hMax >= 3;
    const isHighNegativeFreq = list.length >= 4 && neg >= 3;
    if (!isBurst && !isHighNegativeFreq) continue;

    anomalies.push({
      actor: list[0].actor,
      count: list.length,
      burst2hMax,
      negative: neg,
      dominantSentiment: dominantSentiment(pos, neg, neu),
      reason: isBurst
        ? `Lonjakan ${burst2hMax} pesan dalam 2 jam`
        : `${list.length} aktivitas (${neg} negatif) dalam periode`,
      platforms: Array.from(platforms),
      sampleText: list[0].doc.text.replace(/\s+/g, " ").trim().slice(0, 140),
    });
  }

  return anomalies
    .sort((a, b) => b.burst2hMax - a.burst2hMax || b.count - a.count || b.negative - a.negative)
    .slice(0, 6);
}

/** Analisis topik, frasa, tren harian WIB, kontributor & deteksi spam/copy-paste (tanpa AI berbayar). */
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
  const portalMap = new Map<string, ActorAccumulator>();
  const voiceMap = new Map<string, ActorAccumulator>();
  const targetMap = new Map<string, ActorAccumulator>();
  const socialPatternItems: SocialPatternItem[] = [];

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
      if (doc.sourceGroup === "news") {
        newsCount += 1;
        recordActorStats(portalMap, doc.actorName || "", doc.sentiment, isAlert, doc.platform);
      } else {
        socialCount += 1;
        const actor = resolveSocialActor(doc);
        const isOfficial = isOfficialSocialDoc(doc, actor);
        const lowerActor = actor.toLowerCase();
        const isDirectoryNoise =
          lowerActor === "@popular" || /instagram\.com\/popular\//i.test(doc.url || "");
        if (!isOfficial && !PLACEHOLDER_SOCIAL_ACTORS.has(lowerActor)) {
          recordActorStats(voiceMap, actor, doc.sentiment, isAlert, doc.platform);
        }
        if (!isOfficial && !isDirectoryNoise) {
          socialPatternItems.push({
            doc,
            actor,
            ts,
            normalizedText: normalizePatternText(doc.text || ""),
            tokenSet: uniqueUnigrams,
          });
        }
        const target = (doc.targetHandle || "").trim();
        if (target) {
          recordActorStats(targetMap, target, doc.sentiment, isAlert, doc.platform);
        }
      }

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

  const rankedTargets: IntelTargetStat[] = rankActorStats(targetMap, 6).map((t) => ({
    target: t.actor,
    count: t.count,
    positive: t.positive,
    negative: t.negative,
    neutral: t.neutral,
    dominantSentiment: t.dominantSentiment,
  }));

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
    contributors: {
      topPortals: rankActorStats(portalMap, 8),
      topVoices: rankActorStats(voiceMap, 8),
      topTargets: rankedTargets,
    },
    anomalies: {
      duplicateClusters: detectDuplicateClusters(socialPatternItems),
      frequencySpikes: detectFrequencyAnomalies(socialPatternItems),
    },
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
      source_name: string;
      source_url: string;
      title: string;
      summary: string;
      published_at: string;
      sentiment: SentimentType;
      severity: string;
    }>(
      `SELECT id, platform, source_name, source_url, title, summary, published_at, sentiment, severity
       FROM news_items
       WHERE published_at >= '2026-01-01' AND status <> 'dismissed'
       ORDER BY published_at DESC, created_at DESC
       LIMIT 600`
    );
    for (const r of newsRes.rows) {
      docs.push({
        id: r.id,
        sourceGroup: "news",
        platform: r.platform,
        actorName: r.source_name,
        url: r.source_url,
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
      item_kind: string;
      source_type: string;
      author_handle: string;
      author_name: string;
      reply_to_handle: string;
      url: string;
      text: string;
      published_at: string;
      sentiment: SentimentType;
      is_alert: boolean;
    }>(
      `SELECT id, platform, item_kind, source_type, author_handle, author_name,
              reply_to_handle, url, text, published_at, sentiment, is_alert
       FROM social_mentions
       ORDER BY published_at DESC, last_synced_at DESC
       LIMIT 600`
    );
    for (const r of socialRes.rows) {
      docs.push({
        id: r.id,
        sourceGroup: "social",
        platform: r.platform,
        itemKind: r.item_kind,
        sourceType: r.source_type,
        actorName: r.author_handle || r.author_name,
        targetHandle: r.reply_to_handle,
        url: r.url,
        text: r.text,
        publishedAt: r.published_at,
        sentiment: r.sentiment,
        isAlert: r.is_alert,
      });
    }
  }

  return analyzeIntelDocuments(docs, { days });
}
