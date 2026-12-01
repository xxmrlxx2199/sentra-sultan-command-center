import { classifyNewsKaswil } from "@/lib/kaswil-classification";
import { decodeHtmlEntities } from "@/lib/news-classification";
import { readBoundedText, safeFetchExternalHttp } from "@/lib/net-security";
import type { NewsItem } from "@/types/news";

const SKIP_ENRICH_HOSTS = [
  "news.google.com",
  "instagram.com",
  "youtube.com",
  "youtu.be",
  "threads.net",
  "threads.com",
  "tiktok.com",
  "facebook.com",
  "fb.com",
  "x.com",
  "twitter.com",
  "kantahtangsel.atrbpn.go.id",
];

function stripJournalistDateline(paragraph: string): string {
  return paragraph.replace(
    /^(?:[A-Z0-9.\s]{2,24}\s*,\s*)?(?:Tangerang\s+Selatan|Tangsel|Ciputat\s+Timur|Ciputat|Serpong\s+Utara|Serpong|Pamulang|Pondok\s+Aren|Setu|Tangerang|Jakarta|Banten)\s*(?:—|–|--|-|,)\s*/i,
    ""
  );
}

/**
 * Extracts clean article lead paragraphs + meta descriptions from publisher HTML
 * while discarding nav/aside/footer menus, scripts, "Baca Juga", and datelines.
 */
export function extractLeadArticleText(html: string): string {
  const sanitized = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<aside[\s\S]*?<\/aside>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<header[\s\S]*?<\/header>/gi, " ");

  const fragments: string[] = [];

  for (const metaMatch of sanitized.matchAll(
    /<meta[^>]+(?:name=["']description["']|property=["']og:description["'])[^>]+content=["']([\s\S]*?)["'][^>]*>/gi
  )) {
    const cleanMeta = decodeHtmlEntities(metaMatch[1] || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleanMeta.length > 35) {
      fragments.push(stripJournalistDateline(cleanMeta));
    }
  }

  let paragraphCount = 0;
  for (const pMatch of sanitized.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const cleanP = decodeHtmlEntities(pMatch[1] || "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (cleanP.length < 55) continue;
    if (
      /^(?:baca juga|lihat juga|artikel ini telah|tautan berhasil|traktir kopi|dapatkan update|copyright|follow )/i.test(
        cleanP
      )
    ) {
      continue;
    }
    if (/document\.getElementById|googletag\.cmd|navigator\.clipboard/i.test(cleanP)) {
      continue;
    }
    fragments.push(stripJournalistDateline(cleanP));
    paragraphCount++;
    if (paragraphCount >= 10) break;
  }

  return fragments.join(" ").slice(0, 3500);
}

export async function enrichSingleNewsItemLocation(
  item: NewsItem,
  timeoutMs = 2500
): Promise<NewsItem> {
  if (!classifyNewsKaswil(item).isGeneralCity) {
    return item;
  }

  let parsedHost = "";
  try {
    parsedHost = new URL(item.sourceUrl).hostname.toLowerCase();
  } catch {
    return item;
  }
  if (SKIP_ENRICH_HOSTS.some((h) => parsedHost === h || parsedHost.endsWith(`.${h}`))) {
    return item;
  }

  try {
    const resp = await safeFetchExternalHttp(item.sourceUrl, {
      signal: AbortSignal.timeout(timeoutMs),
      maxRedirects: 2,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });
    if (!resp.ok) {
      await resp.body?.cancel().catch(() => {});
      return item;
    }

    const ctype = resp.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml/i.test(ctype)) {
      await resp.body?.cancel().catch(() => {});
      return item;
    }

    const html = await readBoundedText(resp, 500_000);
    const bodyText = extractLeadArticleText(html);
    if (!bodyText) return item;

    const enrichedClass = classifyNewsKaswil({
      title: item.title,
      summary: `${item.summary} ${bodyText}`,
    });
    if (enrichedClass.isGeneralCity || enrichedClass.matchedLocations.length === 0) {
      return item;
    }

    const locationHint = Array.from(
      new Set(enrichedClass.matchedLocations.map((m) => m.label))
    )
      .slice(0, 2)
      .join(", ");
    const prefix = `[Lokasi: ${locationHint}] `;
    const nextSummary = item.summary.startsWith("[Lokasi:")
      ? item.summary
      : `${prefix}${item.summary}`.slice(0, 236);

    return {
      ...item,
      summary: nextSummary,
    };
  } catch {
    return item;
  }
}

export async function enrichNewsItemsLocationFromBody(
  items: NewsItem[],
  maxFetchCount = 15
): Promise<NewsItem[]> {
  let remaining = maxFetchCount;
  const targets = new Map<number, Promise<NewsItem>>();

  for (let i = 0; i < items.length && remaining > 0; i++) {
    const item = items[i];
    if (!classifyNewsKaswil(item).isGeneralCity) continue;
    remaining--;
    targets.set(i, enrichSingleNewsItemLocation(item));
  }

  if (targets.size === 0) return items;

  const entries = Array.from(targets.entries());
  const settled = await Promise.allSettled(entries.map(([, p]) => p));
  const next = [...items];
  for (let idx = 0; idx < entries.length; idx++) {
    const result = settled[idx];
    if (result.status === "fulfilled") {
      next[entries[idx][0]] = result.value;
    }
  }
  return next;
}
