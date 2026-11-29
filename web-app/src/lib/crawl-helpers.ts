import { createHash } from "crypto";
import { decodeHtmlEntities } from "@/lib/news-classification";
import type { NewsItem } from "@/types/news";

/**
 * Men-decode entitas HTML pada URL feed XML dan mengekstrak URL tujuan asli
 * bila berasal dari link redirect Bing News atau Google Alerts.
 */
export function decodeFeedLink(rawLink: string): string {
  const decoded = decodeHtmlEntities(rawLink).trim();
  try {
    const parsed = new URL(decoded);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "bing.com" ||
      host.endsWith(".bing.com") ||
      host === "google.com" ||
      host.endsWith(".google.com") ||
      host === "google.co.id"
    ) {
      const embedded = parsed.searchParams.get("url");
      if (embedded && /^https?:\/\//i.test(embedded)) {
        return decodeHtmlEntities(embedded).trim();
      }
    }
  } catch {
    // Biarkan URL apa adanya bila gagal diparse
  }
  return decoded;
}

/** Membuat ID artikel crawl berbasis hash SHA-256 penuh agar tidak tabrakan antar artikel satu domain. */
export function buildCrawledNewsId(url: string, title: string): string {
  const cleanUrl = url.trim().toLowerCase().replace(/\/+$/, "");
  const cleanTitle = title.trim().toLowerCase();
  const digest = createHash("sha256")
    .update(`${cleanUrl}|${cleanTitle}`)
    .digest("base64url")
    .slice(0, 24);
  return `crawled-${digest}`;
}

/** Menghapus duplikat URL lebih dulu lalu mengurutkan artikel terbaru ke terlama. */
export function dedupeAndSortNewsItems(items: NewsItem[]): NewsItem[] {
  const dedupedByUrl = new Map<string, NewsItem>();
  for (const item of items) {
    const urlKey = item.sourceUrl.trim().toLowerCase().replace(/\/+$/, "");
    const existing = dedupedByUrl.get(urlKey);
    if (!existing || item.publishedAt > existing.publishedAt) {
      dedupedByUrl.set(urlKey, item);
    }
  }

  return Array.from(dedupedByUrl.values()).sort((a, b) => {
    const ta = Date.parse(`${a.publishedAt.replace(" ", "T")}+07:00`) || 0;
    const tb = Date.parse(`${b.publishedAt.replace(" ", "T")}+07:00`) || 0;
    return tb - ta;
  });
}
