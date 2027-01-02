import { getKvJson, hasDatabaseConfig, setKvJson, withDbTransaction } from "@/lib/db";
import { DOMAIN_REGEX } from "@/lib/news-classification";
import {
  addPortalDomain,
  listPortalDomains,
  normalizePortalDomain,
} from "@/lib/news-store";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import type { NewsItem } from "@/types/news";

export type PortalCandidateScope = "lokal" | "nasional";

export interface PortalDomainCandidate {
  domain: string;
  suggestedScope: PortalCandidateScope;
  sampleTitle: string;
  sampleUrl: string;
  sourceName: string;
  hitCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

interface StoredCandidatesPayload {
  pending?: PortalDomainCandidate[];
  rejected?: string[];
}

export interface PortalDiscoveryState {
  pending: PortalDomainCandidate[];
  nationalDomains: string[];
  customNationalDomains: string[];
}

export const DEFAULT_NATIONAL_HOSTS = [
  "kompas.com",
  "detik.com",
  "tribunnews.com",
  "tempo.co",
  "cnnindonesia.com",
  "antaranews.com",
  "mediaindonesia.com",
  "sindonews.com",
  "inews.id",
  "tirto.id",
  "republika.co.id",
  "bisnis.com",
  "merdeka.com",
  "kumparan.com",
  "liputan6.com",
  "jpnn.com",
  "pantau.com",
] as const;

const NATIONAL_SOURCE_KEYWORDS = [
  "kompas",
  "detik",
  "tribun",
  "tempo",
  "cnn indonesia",
  "antara",
  "media indonesia",
  "sindonews",
  "inews",
  "tirto",
  "republika",
  "jpnn",
  "kumparan",
  "pantau",
  "bisnis.com",
  "liputan6",
  "merdeka.com",
  "cnbc indonesia",
  "viva.co.id",
  "okezone",
  "suara.com",
  "kontan",
  "katadata",
  "idn times",
];

const LOCAL_HOST_MARKERS = [
  "tangsel",
  "tangerang",
  "serpong",
  "ciputat",
  "pamulang",
  "bintaro",
  "pondokaren",
  "banten",
  "palapa",
  "kabar6",
  "detak",
  "ekbis",
  "satelit",
  "pelitanews",
  "bidik",
];

const BLOCKED_EXACT_HOSTS = new Set([
  "google.com",
  "news.google.com",
  "bing.com",
  "duckduckgo.com",
  "yahoo.com",
  "facebook.com",
  "fb.watch",
  "instagram.com",
  "threads.com",
  "threads.net",
  "tiktok.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "youtu.be",
  "linkedin.com",
  "wikipedia.org",
  "blogspot.com",
  "wordpress.com",
  "medium.com",
  "linktr.ee",
  "bit.ly",
  "tinyurl.com",
  "t.me",
  "whatsapp.com",
]);

const BLOCKED_SUFFIXES = [
  ".go.id",
  ".ac.id",
  ".sch.id",
  ".mil.id",
  ".or.id",
  ".blogspot.com",
  ".wordpress.com",
  ".google.com",
  ".bing.com",
  ".duckduckgo.com",
];

const CANDIDATES_KV_KEY = "portal_domain_candidates";
const NATIONAL_DOMAINS_KV_KEY = "portal_national_domains";
const MAX_PENDING_CANDIDATES = 100;
const MAX_REJECTED_CANDIDATES = 300;
const MAX_CUSTOM_NATIONAL_DOMAINS = 300;

function matchesHost(domain: string, root: string): boolean {
  return domain === root || domain.endsWith(`.${root}`);
}

export function extractCandidateDomain(rawUrl: string): string | null {
  const safe = sanitizeExternalHttpUrl(rawUrl);
  if (!safe) return null;
  try {
    const host = new URL(safe).hostname.toLowerCase().replace(/^www\./, "");
    if (!host || !DOMAIN_REGEX.test(host)) return null;
    if (BLOCKED_EXACT_HOSTS.has(host)) return null;
    for (const blocked of BLOCKED_EXACT_HOSTS) {
      if (host.endsWith(`.${blocked}`)) return null;
    }
    if (BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return null;
    return host;
  } catch {
    return null;
  }
}

export function guessPortalScope(domain: string, sourceName = ""): PortalCandidateScope {
  const lowerDomain = domain.toLowerCase();
  const lowerSource = sourceName.toLowerCase();

  if (
    DEFAULT_NATIONAL_HOSTS.some((h) => matchesHost(lowerDomain, h)) ||
    NATIONAL_SOURCE_KEYWORDS.some((kw) => lowerDomain.includes(kw) || lowerSource.includes(kw))
  ) {
    return "nasional";
  }
  if (LOCAL_HOST_MARKERS.some((kw) => lowerDomain.includes(kw) || lowerSource.includes(kw))) {
    return "lokal";
  }
  return "lokal";
}

function mergeNationalDomains(custom: unknown): {
  nationalDomains: string[];
  customNationalDomains: string[];
} {
  const defaultSet = new Set<string>(DEFAULT_NATIONAL_HOSTS);
  const customClean = Array.isArray(custom)
    ? Array.from(
        new Set(
          custom
            .filter((d): d is string => typeof d === "string")
            .map((d) => normalizePortalDomain(d))
            .filter((d): d is string => d !== null && !defaultSet.has(d))
        )
      ).slice(0, MAX_CUSTOM_NATIONAL_DOMAINS)
    : [];
  return {
    customNationalDomains: customClean,
    nationalDomains: [...DEFAULT_NATIONAL_HOSTS, ...customClean],
  };
}

function sanitizeCandidatesPayload(raw: unknown): {
  pending: PortalDomainCandidate[];
  rejected: string[];
} {
  const obj = raw && typeof raw === "object" ? (raw as StoredCandidatesPayload) : {};
  const pending = Array.isArray(obj.pending)
    ? obj.pending.filter(
        (c): c is PortalDomainCandidate =>
          Boolean(c) &&
          typeof c.domain === "string" &&
          DOMAIN_REGEX.test(c.domain) &&
          (c.suggestedScope === "lokal" || c.suggestedScope === "nasional")
      )
    : [];
  const rejected = Array.isArray(obj.rejected)
    ? Array.from(
        new Set(
          obj.rejected
            .filter((d): d is string => typeof d === "string")
            .map((d) => normalizePortalDomain(d))
            .filter((d): d is string => Boolean(d))
        )
      ).slice(-MAX_REJECTED_CANDIDATES)
    : [];
  return { pending, rejected };
}

export async function listNationalDomains(): Promise<string[]> {
  if (!hasDatabaseConfig()) return [...DEFAULT_NATIONAL_HOSTS];
  const raw = await getKvJson<unknown>(NATIONAL_DOMAINS_KV_KEY).catch(() => null);
  return mergeNationalDomains(raw).nationalDomains;
}

export async function listPortalDiscoveryState(): Promise<PortalDiscoveryState> {
  if (!hasDatabaseConfig()) {
    return {
      pending: [],
      nationalDomains: [...DEFAULT_NATIONAL_HOSTS],
      customNationalDomains: [],
    };
  }
  const [rawCandidates, rawNational] = await Promise.all([
    getKvJson<unknown>(CANDIDATES_KV_KEY).catch(() => null),
    getKvJson<unknown>(NATIONAL_DOMAINS_KV_KEY).catch(() => null),
  ]);
  const { pending } = sanitizeCandidatesPayload(rawCandidates);
  const { nationalDomains, customNationalDomains } = mergeNationalDomains(rawNational);
  const sorted = [...pending].sort(
    (a, b) => b.hitCount - a.hitCount || b.lastSeenAt.localeCompare(a.lastSeenAt)
  );
  return { pending: sorted, nationalDomains, customNationalDomains };
}

export async function recordPortalCandidatesFromArticles(
  articles: Array<Pick<NewsItem, "sourceUrl" | "sourceName" | "title" | "platform">>,
  approvedLocalDomains: string[]
): Promise<number> {
  if (!hasDatabaseConfig() || articles.length === 0) return 0;

  const approvedLocalSet = new Set(
    approvedLocalDomains
      .map((d) => normalizePortalDomain(d) || d.trim().toLowerCase())
      .filter(Boolean)
  );
  const nationalList = await listNationalDomains();
  const approvedNationalSet = new Set(nationalList);

  const nowIso = new Date().toISOString();
  let addedOrUpdated = 0;

  await withDbTransaction(async (client) => {
    const existingRes = await client.query<{ value: unknown }>(
      "SELECT value FROM app_kv WHERE key = $1 FOR UPDATE",
      [CANDIDATES_KV_KEY]
    );
    const { pending, rejected } = sanitizeCandidatesPayload(existingRes.rows[0]?.value);
    const rejectedSet = new Set(rejected);
    const pendingMap = new Map(pending.map((item) => [item.domain, item]));

    for (const art of articles) {
      if (art.platform && art.platform !== "Portal Berita") continue;
      const domain = extractCandidateDomain(art.sourceUrl);
      if (!domain) continue;
      if (
        approvedLocalSet.has(domain) ||
        approvedNationalSet.has(domain) ||
        rejectedSet.has(domain)
      ) {
        continue;
      }
      // Also skip subdomains matching an already approved local/national root domain.
      const coveredByApproved =
        approvedLocalDomains.some((d) => matchesHost(domain, d.toLowerCase())) ||
        nationalList.some((d) => matchesHost(domain, d.toLowerCase()));
      if (coveredByApproved) continue;

      const safeUrl = sanitizeExternalHttpUrl(art.sourceUrl) || "";
      const sampleTitle = (art.title || "").trim().slice(0, 180);
      const sourceName = (art.sourceName || domain).trim().slice(0, 80);
      const prev = pendingMap.get(domain);
      if (prev) {
        pendingMap.set(domain, {
          ...prev,
          hitCount: prev.hitCount + 1,
          sampleTitle: prev.sampleTitle || sampleTitle,
          sampleUrl: prev.sampleUrl || safeUrl,
          lastSeenAt: nowIso,
        });
      } else {
        pendingMap.set(domain, {
          domain,
          suggestedScope: guessPortalScope(domain, sourceName),
          sampleTitle,
          sampleUrl: safeUrl,
          sourceName,
          hitCount: 1,
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
        });
      }
      addedOrUpdated += 1;
    }

    if (addedOrUpdated === 0) return;

    const trimmedPending = Array.from(pendingMap.values())
      .sort((a, b) => b.hitCount - a.hitCount || b.lastSeenAt.localeCompare(a.lastSeenAt))
      .slice(0, MAX_PENDING_CANDIDATES);

    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [CANDIDATES_KV_KEY, JSON.stringify({ pending: trimmedPending, rejected })]
    );
  });

  return addedOrUpdated;
}

export async function approvePortalCandidate(
  rawDomain: string,
  scope: PortalCandidateScope
): Promise<{
  status: "approved" | "duplicate" | "invalid" | "limit";
  domains: string[];
  discovery: PortalDiscoveryState;
}> {
  const domain = normalizePortalDomain(rawDomain);
  if (!domain) {
    return {
      status: "invalid",
      domains: await listPortalDomains(),
      discovery: await listPortalDiscoveryState(),
    };
  }

  let status: "approved" | "duplicate" | "invalid" | "limit" = "approved";
  let domains: string[];

  if (scope === "lokal") {
    const res = await addPortalDomain(domain);
    status = res.status === "added" ? "approved" : res.status;
    domains = res.domains;
    if (status === "limit") {
      return { status, domains, discovery: await listPortalDiscoveryState() };
    }
  } else {
    const rawNat = await getKvJson<unknown>(NATIONAL_DOMAINS_KV_KEY).catch(() => null);
    const { customNationalDomains, nationalDomains } = mergeNationalDomains(rawNat);
    if (nationalDomains.includes(domain)) {
      status = "duplicate";
    } else if (customNationalDomains.length >= MAX_CUSTOM_NATIONAL_DOMAINS) {
      return {
        status: "limit",
        domains: await listPortalDomains(),
        discovery: await listPortalDiscoveryState(),
      };
    } else {
      await setKvJson(NATIONAL_DOMAINS_KV_KEY, [...customNationalDomains, domain]);
    }
    domains = await listPortalDomains();
  }

  // Remove from pending & rejected so the queue stays clean.
  await withDbTransaction(async (client) => {
    const res = await client.query<{ value: unknown }>(
      "SELECT value FROM app_kv WHERE key = $1 FOR UPDATE",
      [CANDIDATES_KV_KEY]
    );
    const { pending, rejected } = sanitizeCandidatesPayload(res.rows[0]?.value);
    const nextPending = pending.filter((item) => item.domain !== domain);
    const nextRejected = rejected.filter((d) => d !== domain);
    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [CANDIDATES_KV_KEY, JSON.stringify({ pending: nextPending, rejected: nextRejected })]
    );
  });

  return { status, domains, discovery: await listPortalDiscoveryState() };
}

export async function rejectPortalCandidate(rawDomain: string): Promise<PortalDiscoveryState> {
  const domain = normalizePortalDomain(rawDomain);
  if (!domain || !hasDatabaseConfig()) return listPortalDiscoveryState();

  await withDbTransaction(async (client) => {
    const res = await client.query<{ value: unknown }>(
      "SELECT value FROM app_kv WHERE key = $1 FOR UPDATE",
      [CANDIDATES_KV_KEY]
    );
    const { pending, rejected } = sanitizeCandidatesPayload(res.rows[0]?.value);
    const nextPending = pending.filter((item) => item.domain !== domain);
    const nextRejected = Array.from(new Set([...rejected, domain])).slice(-MAX_REJECTED_CANDIDATES);
    await client.query(
      `INSERT INTO app_kv (key, value, updated_at)
       VALUES ($1, $2::jsonb, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [CANDIDATES_KV_KEY, JSON.stringify({ pending: nextPending, rejected: nextRejected })]
    );
  });

  return listPortalDiscoveryState();
}

export async function removeCustomNationalDomain(
  rawDomain: string
): Promise<PortalDiscoveryState> {
  const domain = normalizePortalDomain(rawDomain);
  if (!domain || !hasDatabaseConfig()) return listPortalDiscoveryState();
  const rawNat = await getKvJson<unknown>(NATIONAL_DOMAINS_KV_KEY).catch(() => null);
  const { customNationalDomains } = mergeNationalDomains(rawNat);
  const next = customNationalDomains.filter((d) => d !== domain);
  await setKvJson(NATIONAL_DOMAINS_KV_KEY, next);
  return listPortalDiscoveryState();
}
