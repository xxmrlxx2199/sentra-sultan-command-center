import { hasDatabaseConfig, queryDb } from "@/lib/db";
import {
  classifyNewsKaswil,
  KASWIL_DEFINITIONS,
  normalizeKaswilOverride,
} from "@/lib/kaswil-classification";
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
  kaswilOverride?: string | null;
  aiKaswil?: string | null;
}

export type IntelSnaMode = "social" | "ecosystem";
export type IntelSnaNodeKind = "target" | "actor" | "portal" | "kaswil" | "topic";

export interface IntelSnaNode {
  id: string;
  label: string;
  kind: IntelSnaNodeKind;
  weight: number;
  positive: number;
  negative: number;
  neutral: number;
  dominantSentiment: SentimentType;
  clusterId: number;
  platforms: string[];
  queryTerm: string;
  queryScope: "all" | "news" | "social";
}

export interface IntelSnaEdge {
  source: string;
  target: string;
  weight: number;
  positive: number;
  negative: number;
  neutral: number;
  dominantSentiment: SentimentType;
}

export interface IntelSnaGraph {
  nodes: IntelSnaNode[];
  edges: IntelSnaEdge[];
  clusterCount: number;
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
  network: {
    social: IntelSnaGraph;
    ecosystem: IntelSnaGraph;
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

interface SnaNodeMutable {
  id: string;
  label: string;
  kind: IntelSnaNodeKind;
  weight: number;
  positive: number;
  negative: number;
  neutral: number;
  platforms: Set<string>;
  queryTerm: string;
  queryScope: "all" | "news" | "social";
}

interface SnaEdgeMutable {
  source: string;
  target: string;
  weight: number;
  positive: number;
  negative: number;
  neutral: number;
}

const KASWIL_SEARCH_TERMS: Record<number, string> = {
  1: "Serpong",
  2: "Pondok Aren",
  3: "Pamulang",
  4: "Ciputat",
  5: "Serpong Utara",
  6: "Ciputat Timur",
};

function addSentimentCount(
  target: { weight: number; positive: number; negative: number; neutral: number },
  sentiment: SentimentType
) {
  target.weight += 1;
  if (sentiment === "positif") target.positive += 1;
  else if (sentiment === "negatif") target.negative += 1;
  else target.neutral += 1;
}

function assignCommunityClusters(
  nodes: Omit<IntelSnaNode, "clusterId">[],
  edges: IntelSnaEdge[]
): { nodes: IntelSnaNode[]; clusterCount: number } {
  if (nodes.length === 0) return { nodes: [], clusterCount: 0 };

  const adj = new Map<string, Array<{ neighbor: string; weight: number }>>();
  for (const n of nodes) adj.set(n.id, []);
  for (const e of edges) {
    adj.get(e.source)?.push({ neighbor: e.target, weight: e.weight });
    adj.get(e.target)?.push({ neighbor: e.source, weight: e.weight });
  }

  const orderedIds = nodes.map((n) => n.id).sort();
  const labels = new Map<string, string>();
  for (const id of orderedIds) labels.set(id, id);

  // Deterministic iterative label propagation to group tightly interacting actors/topics into clusters.
  for (let pass = 0; pass < 10; pass += 1) {
    let changed = false;
    for (const id of orderedIds) {
      const neighbors = adj.get(id) || [];
      if (neighbors.length === 0) continue;
      const scores = new Map<string, number>();
      for (const edge of neighbors) {
        const lbl = labels.get(edge.neighbor) || edge.neighbor;
        scores.set(lbl, (scores.get(lbl) || 0) + edge.weight);
      }
      let bestLabel = labels.get(id) || id;
      let bestScore = -1;
      for (const [lbl, score] of scores.entries()) {
        if (score > bestScore || (score === bestScore && lbl < bestLabel)) {
          bestScore = score;
          bestLabel = lbl;
        }
      }
      if (bestLabel !== labels.get(id)) {
        labels.set(id, bestLabel);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const groupCounts = new Map<string, number>();
  for (const lbl of labels.values()) {
    groupCounts.set(lbl, (groupCounts.get(lbl) || 0) + 1);
  }
  const rankedLabels = Array.from(groupCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([lbl]) => lbl);
  const labelToNumber = new Map<string, number>();
  rankedLabels.forEach((lbl, idx) => labelToNumber.set(lbl, idx + 1));

  return {
    nodes: nodes.map((n) => ({
      ...n,
      clusterId: labelToNumber.get(labels.get(n.id) || n.id) || 1,
    })),
    clusterCount: rankedLabels.length,
  };
}

function createSnaBuilder() {
  const nodeMap = new Map<string, SnaNodeMutable>();
  const edgeMap = new Map<string, SnaEdgeMutable>();

  function touchNode(
    id: string,
    meta: {
      label: string;
      kind: IntelSnaNodeKind;
      platform?: string;
      queryTerm: string;
      queryScope: "all" | "news" | "social";
    },
    sentiment: SentimentType
  ) {
    const existing = nodeMap.get(id) || {
      id,
      label: meta.label,
      kind: meta.kind,
      weight: 0,
      positive: 0,
      negative: 0,
      neutral: 0,
      platforms: new Set<string>(),
      queryTerm: meta.queryTerm,
      queryScope: meta.queryScope,
    };
    if (meta.kind === "target" && existing.kind !== "target") {
      existing.kind = "target";
    }
    addSentimentCount(existing, sentiment);
    if (meta.platform) existing.platforms.add(meta.platform);
    nodeMap.set(id, existing);
  }

  function link(sourceId: string, targetId: string, sentiment: SentimentType) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const key = `${sourceId}__${targetId}`;
    const existing = edgeMap.get(key) || {
      source: sourceId,
      target: targetId,
      weight: 0,
      positive: 0,
      negative: 0,
      neutral: 0,
    };
    addSentimentCount(existing, sentiment);
    edgeMap.set(key, existing);
  }

  function finalize(maxNodes = 26, maxEdges = 45): IntelSnaGraph {
    const connectedIds = new Set<string>();
    for (const e of edgeMap.values()) {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    }

    const sortedNodes = Array.from(nodeMap.values())
      .filter((n) => connectedIds.has(n.id))
      .sort(
        (a, b) =>
          (a.kind === "target" ? 1 : 0) !== (b.kind === "target" ? 1 : 0)
            ? (b.kind === "target" ? 1 : 0) - (a.kind === "target" ? 1 : 0)
            : b.weight - a.weight || a.id.localeCompare(b.id)
      )
      .slice(0, maxNodes);

    const keptIds = new Set(sortedNodes.map((n) => n.id));
    const filteredEdges: IntelSnaEdge[] = Array.from(edgeMap.values())
      .filter((e) => keptIds.has(e.source) && keptIds.has(e.target))
      .sort((a, b) => b.weight - a.weight || a.source.localeCompare(b.source))
      .slice(0, maxEdges)
      .map((e) => ({
        source: e.source,
        target: e.target,
        weight: e.weight,
        positive: e.positive,
        negative: e.negative,
        neutral: e.neutral,
        dominantSentiment: dominantSentiment(e.positive, e.negative, e.neutral),
      }));

    // Keep only nodes that remain part of at least one retained edge.
    const activeIds = new Set<string>();
    for (const e of filteredEdges) {
      activeIds.add(e.source);
      activeIds.add(e.target);
    }

    const baseNodes: Omit<IntelSnaNode, "clusterId">[] = sortedNodes
      .filter((n) => activeIds.has(n.id))
      .map((n) => ({
        id: n.id,
        label: n.label,
        kind: n.kind,
        weight: n.weight,
        positive: n.positive,
        negative: n.negative,
        neutral: n.neutral,
        dominantSentiment: dominantSentiment(n.positive, n.negative, n.neutral),
        platforms: Array.from(n.platforms),
        queryTerm: n.queryTerm,
        queryScope: n.queryScope,
      }));

    const clustered = assignCommunityClusters(baseNodes, filteredEdges);
    return {
      nodes: clustered.nodes,
      edges: filteredEdges,
      clusterCount: clustered.clusterCount,
    };
  }

  return { touchNode, link, finalize };
}

function pickPrimaryTopicTerm(tokens: Set<string>, rankedTopicTerms: string[]): string {
  for (const term of rankedTopicTerms) {
    if (tokens.has(term)) return term;
  }
  return "";
}

function buildSocialSnaGraph(
  docs: Array<{ doc: IntelDocumentInput; tokens: Set<string> }>,
  rankedTopicTerms: string[]
): IntelSnaGraph {
  const builder = createSnaBuilder();

  for (const { doc, tokens } of docs) {
    if (doc.sourceGroup !== "social") continue;
    const actor = resolveSocialActor(doc);
    const lowerActor = actor.toLowerCase();
    const isOfficial = isOfficialSocialDoc(doc, actor);
    if (isOfficial || !actor || PLACEHOLDER_SOCIAL_ACTORS.has(lowerActor)) continue;

    const sourceId = `social:${lowerActor}`;
    builder.touchNode(
      sourceId,
      {
        label: actor,
        kind: "actor",
        platform: doc.platform,
        queryTerm: actor,
        queryScope: "social",
      },
      doc.sentiment
    );

    const targetHandle = (doc.targetHandle || "").trim();
    if (targetHandle) {
      const lowerTarget = targetHandle.toLowerCase();
      const targetId = `social:${lowerTarget}`;
      builder.touchNode(
        targetId,
        {
          label: targetHandle,
          kind: OFFICIAL_SOCIAL_ACTORS.has(lowerTarget) ? "target" : "actor",
          platform: doc.platform,
          queryTerm: targetHandle,
          queryScope: "social",
        },
        doc.sentiment
      );
      builder.link(sourceId, targetId, doc.sentiment);
      continue;
    }

    const topicTerm = pickPrimaryTopicTerm(tokens, rankedTopicTerms);
    if (topicTerm) {
      const topicId = `topic:${topicTerm}`;
      builder.touchNode(
        topicId,
        {
          label: `#${topicTerm}`,
          kind: "topic",
          platform: doc.platform,
          queryTerm: topicTerm,
          queryScope: "social",
        },
        doc.sentiment
      );
      builder.link(sourceId, topicId, doc.sentiment);
      continue;
    }

    const platformId = `platform:${doc.platform}`;
    builder.touchNode(
      platformId,
      {
        label: doc.platform.toUpperCase(),
        kind: "target",
        platform: doc.platform,
        queryTerm: "",
        queryScope: "social",
      },
      doc.sentiment
    );
    builder.link(sourceId, platformId, doc.sentiment);
  }

  return builder.finalize(26, 45);
}

function buildEcosystemSnaGraph(
  docs: Array<{ doc: IntelDocumentInput; tokens: Set<string> }>,
  rankedTopicTerms: string[]
): IntelSnaGraph {
  const builder = createSnaBuilder();

  for (const { doc, tokens } of docs) {
    let sourceId = "";
    if (doc.sourceGroup === "news") {
      const portal = (doc.actorName || "").trim();
      if (!portal) continue;
      sourceId = `portal:${portal.toLowerCase()}`;
      builder.touchNode(
        sourceId,
        {
          label: portal,
          kind: "portal",
          platform: doc.platform,
          queryTerm: portal,
          queryScope: "news",
        },
        doc.sentiment
      );
    } else {
      sourceId = `channel:${doc.platform}`;
      builder.touchNode(
        sourceId,
        {
          label: doc.platform.toUpperCase(),
          kind: "actor",
          platform: doc.platform,
          queryTerm: doc.platform,
          queryScope: "social",
        },
        doc.sentiment
      );
    }

    const kaswilCls = classifyNewsKaswil({
      title: "",
      summary: doc.text || "",
      kaswilOverride: normalizeKaswilOverride(doc.kaswilOverride) ?? undefined,
      aiKaswil: normalizeKaswilOverride(doc.aiKaswil) ?? undefined,
    });

    const regionIds: string[] = [];
    if (kaswilCls.kaswils.length > 0) {
      for (const num of kaswilCls.kaswils.slice(0, 2)) {
        const def = KASWIL_DEFINITIONS.find((d) => d.id === num);
        const kaswilId = `kaswil:${num}`;
        builder.touchNode(
          kaswilId,
          {
            label: def ? `${def.code} (${def.shortLabel})` : `Kaswil ${num}`,
            kind: "kaswil",
            queryTerm: KASWIL_SEARCH_TERMS[num] || "Tangsel",
            queryScope: "all",
          },
          doc.sentiment
        );
        builder.link(sourceId, kaswilId, doc.sentiment);
        regionIds.push(kaswilId);
      }
    } else {
      const umumId = "kaswil:umum";
      builder.touchNode(
        umumId,
        {
          label: "Umum Tangsel",
          kind: "kaswil",
          queryTerm: "Tangsel",
          queryScope: "all",
        },
        doc.sentiment
      );
      builder.link(sourceId, umumId, doc.sentiment);
      regionIds.push(umumId);
    }

    const topicTerm = pickPrimaryTopicTerm(tokens, rankedTopicTerms);
    if (topicTerm) {
      const topicId = `topic:${topicTerm}`;
      builder.touchNode(
        topicId,
        {
          label: `#${topicTerm}`,
          kind: "topic",
          queryTerm: topicTerm,
          queryScope: "all",
        },
        doc.sentiment
      );
      builder.link(sourceId, topicId, doc.sentiment);
      for (const regionId of regionIds) {
        builder.link(regionId, topicId, doc.sentiment);
      }
    }
  }

  return builder.finalize(24, 48);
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
  const windowDocsForSna: Array<{ doc: IntelDocumentInput; tokens: Set<string> }> = [];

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
      windowDocsForSna.push({ doc, tokens: uniqueUnigrams });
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

  const rankedKeywords = rankTermMap(unigrams, 1, 24);
  const rankedTopicTerms = rankedKeywords.slice(0, 8).map((k) => k.term);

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
    topKeywords: rankedKeywords,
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
    network: {
      social: buildSocialSnaGraph(windowDocsForSna, rankedTopicTerms),
      ecosystem: buildEcosystemSnaGraph(windowDocsForSna, rankedTopicTerms),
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
      kaswil_override: string | null;
      ai_kaswil: string | null;
    }>(
      `SELECT id, platform, source_name, source_url, title, summary, published_at,
              sentiment, severity, kaswil_override, ai_kaswil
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
        kaswilOverride: r.kaswil_override,
        aiKaswil: r.ai_kaswil,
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
      kaswil_override: string | null;
      ai_kaswil: string | null;
    }>(
      `SELECT id, platform, item_kind, source_type, author_handle, author_name,
              reply_to_handle, url, text, published_at, sentiment, is_alert,
              kaswil_override, ai_kaswil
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
        kaswilOverride: r.kaswil_override,
        aiKaswil: r.ai_kaswil,
      });
    }
  }

  return analyzeIntelDocuments(docs, { days });
}
