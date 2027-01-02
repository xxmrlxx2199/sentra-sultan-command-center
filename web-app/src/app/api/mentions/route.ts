import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { classifyNewsKaswil, normalizeKaswilOverride } from "@/lib/kaswil-classification";
import { searchNewsItems } from "@/lib/news-store";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  getSocialMentionsStats,
  listSocialMentions,
  type SocialMentionKind,
  type SocialMentionPlatform,
  type SocialMentionSourceType,
  type StoredSocialMention,
} from "@/lib/social-mentions-store";
import type { NewsItem, SentimentSourceType, SentimentType, SeverityType } from "@/types/news";

export interface ArchiveSearchItem {
  id: string;
  sourceGroup: "social" | "news";
  platform: string;
  itemKind: string;
  author: string;
  replyToHandle: string;
  title: string;
  text: string;
  url: string;
  publishedAt: string;
  sentiment: SentimentType;
  severity: SeverityType;
  isAlert: boolean;
  sentimentSource?: SentimentSourceType;
  aiReason?: string;
  kaswilBadge?: string;
  likes: number;
  comments: number;
}

const VALID_SCOPES = new Set(["social", "news", "all"]);
const VALID_SENTIMENTS = new Set<SentimentType>(["positif", "netral", "negatif"]);
const VALID_PLATFORMS = new Set<SocialMentionPlatform>([
  "youtube",
  "instagram",
  "threads",
  "facebook",
  "tiktok",
  "twitter",
]);
const VALID_KINDS = new Set<SocialMentionKind>([
  "post",
  "comment",
  "reply",
  "mention",
  "search_hit",
]);
const VALID_SOURCE_TYPES = new Set<SocialMentionSourceType>(["official", "public", "manual"]);

function socialToArchiveItem(m: StoredSocialMention): ArchiveSearchItem {
  return {
    id: m.id,
    sourceGroup: "social",
    platform: m.platform,
    itemKind: m.itemKind,
    author: m.authorHandle || m.authorName || "Warganet",
    replyToHandle: m.replyToHandle,
    title: "",
    text: m.text,
    url: m.url,
    publishedAt: m.publishedAt,
    sentiment: m.sentiment,
    severity: m.severity,
    isAlert: m.isAlert,
    ...(m.sentimentSource ? { sentimentSource: m.sentimentSource } : {}),
    ...(m.aiReason ? { aiReason: m.aiReason } : {}),
    kaswilBadge: classifyNewsKaswil({
      title: "",
      summary: m.text,
      kaswilOverride: normalizeKaswilOverride(m.kaswilOverride) ?? undefined,
      aiKaswil: normalizeKaswilOverride(m.aiKaswil) ?? undefined,
    }).badgeLabel,
    likes: m.likes,
    comments: m.comments,
  };
}

function newsToArchiveItem(n: NewsItem): ArchiveSearchItem {
  return {
    id: n.id,
    sourceGroup: "news",
    platform: n.platform,
    itemKind: "article",
    author: n.sourceName,
    replyToHandle: "",
    title: n.title,
    text: n.summary && n.summary !== n.title ? `${n.title} — ${n.summary}` : n.title,
    url: n.sourceUrl,
    publishedAt: n.publishedAt,
    sentiment: n.sentiment,
    severity: n.severity,
    isAlert: n.severity === "tinggi",
    ...(n.sentimentSource ? { sentimentSource: n.sentimentSource } : {}),
    ...(n.aiReason ? { aiReason: n.aiReason } : {}),
    kaswilBadge: classifyNewsKaswil(n).badgeLabel,
    likes: n.metrics.likes,
    comments: n.metrics.comments,
  };
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("mentions-get", getClientIp(req), 60, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  if (!auth.ok) return auth.response;

  const scopeParam = (req.nextUrl.searchParams.get("scope") || "social").trim().toLowerCase();
  if (!VALID_SCOPES.has(scopeParam)) {
    return NextResponse.json(
      { success: false, error: "Parameter scope tidak valid." },
      { status: 400 }
    );
  }

  const platformParam = req.nextUrl.searchParams.get("platform")?.trim().toLowerCase() || "";
  if (platformParam && !VALID_PLATFORMS.has(platformParam as SocialMentionPlatform)) {
    return NextResponse.json(
      { success: false, error: "Parameter platform tidak valid." },
      { status: 400 }
    );
  }

  const kindParam = req.nextUrl.searchParams.get("kind")?.trim().toLowerCase() || "";
  if (kindParam && !VALID_KINDS.has(kindParam as SocialMentionKind)) {
    return NextResponse.json(
      { success: false, error: "Parameter kind tidak valid." },
      { status: 400 }
    );
  }

  const sentimentParam = req.nextUrl.searchParams.get("sentiment")?.trim().toLowerCase() || "";
  if (sentimentParam && !VALID_SENTIMENTS.has(sentimentParam as SentimentType)) {
    return NextResponse.json(
      { success: false, error: "Parameter sentiment tidak valid." },
      { status: 400 }
    );
  }

  const sourceTypeParam = req.nextUrl.searchParams.get("sourceType")?.trim().toLowerCase() || "";
  const sourceTypes = sourceTypeParam
    ? sourceTypeParam.split(",").map((s) => s.trim()).filter(Boolean)
    : [];
  if (sourceTypes.some((s) => !VALID_SOURCE_TYPES.has(s as SocialMentionSourceType))) {
    return NextResponse.json(
      { success: false, error: "Parameter sourceType tidak valid." },
      { status: 400 }
    );
  }

  const query = req.nextUrl.searchParams.get("q")?.trim().slice(0, 200) || undefined;
  const limitRaw = Number(req.nextUrl.searchParams.get("limit") || 50);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(200, Math.round(limitRaw))) : 50;
  const offsetRaw = Number(req.nextUrl.searchParams.get("offset") || 0);
  const offset = Number.isFinite(offsetRaw)
    ? Math.max(0, Math.min(50_000, Math.round(offsetRaw)))
    : 0;

  try {
    const includeSocial = scopeParam === "social" || scopeParam === "all";
    const includeNews =
      (scopeParam === "news" || scopeParam === "all") && !platformParam && !kindParam;

    const [socialItems, newsItems, stats] = await Promise.all([
      includeSocial
        ? listSocialMentions({
            platform: (platformParam || undefined) as SocialMentionPlatform | undefined,
            itemKind: (kindParam || undefined) as SocialMentionKind | undefined,
            sourceTypes:
              sourceTypes.length > 0 ? (sourceTypes as SocialMentionSourceType[]) : undefined,
            sentiment: (sentimentParam || undefined) as SentimentType | undefined,
            query,
            limit,
            offset,
          })
        : Promise.resolve([]),
      includeNews
        ? searchNewsItems({
            sentiment: (sentimentParam || undefined) as SentimentType | undefined,
            query,
            limit,
          }).catch(() => [])
        : Promise.resolve([]),
      getSocialMentionsStats(),
    ]);

    const archive = [
      ...socialItems.map(socialToArchiveItem),
      ...newsItems.map(newsToArchiveItem),
    ]
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      .slice(0, limit);

    return NextResponse.json(
      {
        success: true,
        scope: scopeParam,
        count: scopeParam === "social" ? socialItems.length : archive.length,
        offset,
        limit,
        hasMore: scopeParam === "social" ? socialItems.length === limit : archive.length === limit,
        items: socialItems,
        archive,
        stats,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("[Mentions API] Gagal memuat mentions:", error instanceof Error ? error.message : error);
    return NextResponse.json(
      { success: false, error: "Gagal mengambil histori mention media sosial." },
      { status: 500 }
    );
  }
}
