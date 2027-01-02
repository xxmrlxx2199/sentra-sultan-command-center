import { NextRequest, NextResponse } from "next/server";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimitAsync, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  addManualNewsItem,
  addPortalDomain,
  deleteNewsItem,
  listNewsItems,
  listPortalDomains,
  removePortalDomain,
  resetNewsItemsToInitial,
  updateNewsKaswilOverride,
  updateNewsStatus,
} from "@/lib/news-store";
import {
  approvePortalCandidate,
  listPortalDiscoveryState,
  rejectPortalCandidate,
  removeCustomNationalDomain,
} from "@/lib/portal-discovery";
import { normalizeKaswilOverride } from "@/lib/kaswil-classification";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";
import { formatWibDateTime } from "@/lib/wib-time";
import type {
  MediaScopeType,
  NewsItem,
  PlatformType,
  SentimentType,
  SeverityType,
} from "@/types/news";

const VALID_PLATFORMS: ReadonlySet<PlatformType> = new Set([
  "Instagram",
  "Twitter/X",
  "Threads",
  "YouTube",
  "TikTok",
  "Facebook",
  "Portal Berita",
  "SP4N Lapor",
  "Google Review",
]);
const VALID_SCOPES: ReadonlySet<MediaScopeType> = new Set(["lokal", "nasional", "sosmed"]);
const VALID_SENTIMENTS: ReadonlySet<SentimentType> = new Set(["negatif", "netral", "positif"]);
const VALID_SEVERITIES: ReadonlySet<SeverityType> = new Set(["tinggi", "sedang", "rendah", "none"]);

function formatDateInputWib(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const nowTime = formatWibDateTime().slice(11, 16);
    return `${dateStr} ${nowTime}`;
  }
  return formatWibDateTime();
}

export async function GET(req: NextRequest) {
  const rl = await checkRateLimitAsync("news-get", getClientIp(req), 60, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator", "viewer"],
  });
  if (!auth.ok) return auth.response;

  try {
    const [items, domains, discovery] = await Promise.all([
      listNewsItems(),
      listPortalDomains(),
      listPortalDiscoveryState(),
    ]);
    return NextResponse.json(
      {
        success: true,
        items,
        domains,
        pendingDomains: discovery.pending,
        nationalDomains: discovery.nationalDomains,
        customNationalDomains: discovery.customNationalDomains,
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[News API] Gagal memuat data:", err);
    return NextResponse.json(
      { success: false, error: "Gagal memuat data portal berita dari database." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const rl = await checkRateLimitAsync("news-post", getClientIp(req), 30, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator"],
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ success: false, error: "Payload tidak valid." }, { status: 400 });
    }

    const action = typeof body.action === "string" ? body.action.trim() : "";

    if (action === "add_manual") {
      const title = typeof body.title === "string" ? body.title.trim().slice(0, 300) : "";
      const sourceName =
        typeof body.sourceName === "string" ? body.sourceName.trim().slice(0, 120) : "";
      if (!title || !sourceName) {
        return NextResponse.json(
          { success: false, error: "Judul dan Sumber Berita wajib diisi." },
          { status: 400 }
        );
      }

      const rawSummary = typeof body.summary === "string" ? body.summary.trim() : "";
      const summary = (rawSummary || title).slice(0, 1000);

      let rawUrl = typeof body.sourceUrl === "string" ? body.sourceUrl.trim() : "";
      if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
        rawUrl = `https://${rawUrl}`;
      }
      const sourceUrl = rawUrl
        ? sanitizeExternalHttpUrl(rawUrl)
        : "https://kantahtangsel.atrbpn.go.id";
      if (!sourceUrl) {
        return NextResponse.json(
          { success: false, error: "Format tautan URL tidak valid." },
          { status: 400 }
        );
      }

      const platform: PlatformType =
        typeof body.platform === "string" && VALID_PLATFORMS.has(body.platform as PlatformType)
          ? (body.platform as PlatformType)
          : "Portal Berita";
      const mediaScope: MediaScopeType =
        typeof body.mediaScope === "string" && VALID_SCOPES.has(body.mediaScope as MediaScopeType)
          ? (body.mediaScope as MediaScopeType)
          : "lokal";
      const sentiment: SentimentType =
        typeof body.sentiment === "string" && VALID_SENTIMENTS.has(body.sentiment as SentimentType)
          ? (body.sentiment as SentimentType)
          : "negatif";
      const rawSeverity: SeverityType =
        typeof body.severity === "string" && VALID_SEVERITIES.has(body.severity as SeverityType)
          ? (body.severity as SeverityType)
          : "tinggi";
      const severity: SeverityType = sentiment === "negatif" ? rawSeverity : "none";

      const pubDateRaw = typeof body.publishedDate === "string" ? body.publishedDate.trim() : "";
      const publishedAt = formatDateInputWib(pubDateRaw);
      const detectedAt = formatWibDateTime();

      const item: NewsItem = {
        id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        summary,
        sourceName,
        sourceUrl,
        platform,
        mediaScope,
        sentiment,
        severity,
        publishedAt,
        detectedAt,
        metrics: {
          likes: Math.max(0, Math.min(100_000_000, Number(body.likes || 0) || 0)),
          shares: Math.max(0, Math.min(100_000_000, Number(body.shares || 0) || 0)),
          comments: Math.max(0, Math.min(10_000_000, Number(body.comments || 0) || 0)),
        },
        status: "active",
        followUpNote:
          typeof body.followUpNote === "string"
            ? body.followUpNote.trim().slice(0, 1000) || undefined
            : undefined,
        kaswilOverride: normalizeKaswilOverride(body.kaswilOverride) || undefined,
      };

      const created = await addManualNewsItem(item);
      const items = await listNewsItems();
      return NextResponse.json(
        { success: true, item: created, items },
        { status: 201, headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "set_status") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      const status = body.status;
      if (
        !id ||
        (status !== "active" && status !== "resolved" && status !== "dismissed")
      ) {
        return NextResponse.json(
          { success: false, error: "ID atau status berita tidak valid." },
          { status: 400 }
        );
      }
      const updated = await updateNewsStatus(id, status);
      if (!updated) {
        return NextResponse.json(
          { success: false, error: "Item berita tidak ditemukan." },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { success: true, items: await listNewsItems() },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "set_kaswil") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      const rawOverride = body.kaswilOverride;
      const isAutoReset = rawOverride === null || rawOverride === "" || rawOverride === "auto";
      const parsedOverride = isAutoReset ? null : normalizeKaswilOverride(rawOverride);
      if (!id || (!isAutoReset && !parsedOverride)) {
        return NextResponse.json(
          { success: false, error: "ID atau pilihan Kaswil tidak valid." },
          { status: 400 }
        );
      }
      const updated = await updateNewsKaswilOverride(id, parsedOverride);
      if (!updated) {
        return NextResponse.json(
          { success: false, error: "Item berita tidak ditemukan." },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { success: true, items: await listNewsItems() },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "delete_item") {
      const id = typeof body.id === "string" ? body.id.trim() : "";
      if (!id) {
        return NextResponse.json({ success: false, error: "ID berita tidak valid." }, { status: 400 });
      }
      const deleted = await deleteNewsItem(id);
      if (!deleted) {
        return NextResponse.json(
          { success: false, error: "Item berita tidak ditemukan." },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { success: true, items: await listNewsItems() },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "reset_seed") {
      const items = await resetNewsItemsToInitial();
      return NextResponse.json(
        { success: true, items },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "add_domain") {
      const domain = typeof body.domain === "string" ? body.domain : "";
      const res = await addPortalDomain(domain);
      if (res.status === "invalid") {
        return NextResponse.json(
          { success: false, error: "Format domain tidak valid (contoh: tangselpos.id)." },
          { status: 400 }
        );
      }
      if (res.status === "limit") {
        return NextResponse.json(
          { success: false, error: "Batas maksimal 100 portal radar tercapai." },
          { status: 400 }
        );
      }
      return NextResponse.json(
        { success: true, status: res.status, domains: res.domains },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "remove_domain") {
      const domain = typeof body.domain === "string" ? body.domain : "";
      if (!domain.trim()) {
        return NextResponse.json({ success: false, error: "Domain tidak valid." }, { status: 400 });
      }
      const domains = await removePortalDomain(domain);
      return NextResponse.json(
        { success: true, domains },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "approve_candidate") {
      const domain = typeof body.domain === "string" ? body.domain : "";
      const scope = body.scope === "nasional" ? "nasional" : body.scope === "lokal" ? "lokal" : null;
      if (!domain.trim() || !scope) {
        return NextResponse.json(
          { success: false, error: "Domain atau kategori portal tidak valid." },
          { status: 400 }
        );
      }
      const res = await approvePortalCandidate(domain, scope);
      if (res.status === "invalid") {
        return NextResponse.json(
          { success: false, error: "Format domain tidak valid." },
          { status: 400 }
        );
      }
      if (res.status === "limit") {
        return NextResponse.json(
          { success: false, error: "Batas maksimal daftar portal tercapai." },
          { status: 400 }
        );
      }
      return NextResponse.json(
        {
          success: true,
          status: res.status,
          domains: res.domains,
          pendingDomains: res.discovery.pending,
          nationalDomains: res.discovery.nationalDomains,
          customNationalDomains: res.discovery.customNationalDomains,
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "reject_candidate") {
      const domain = typeof body.domain === "string" ? body.domain : "";
      if (!domain.trim()) {
        return NextResponse.json({ success: false, error: "Domain tidak valid." }, { status: 400 });
      }
      const discovery = await rejectPortalCandidate(domain);
      return NextResponse.json(
        {
          success: true,
          pendingDomains: discovery.pending,
          nationalDomains: discovery.nationalDomains,
          customNationalDomains: discovery.customNationalDomains,
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    if (action === "remove_national_domain") {
      const domain = typeof body.domain === "string" ? body.domain : "";
      if (!domain.trim()) {
        return NextResponse.json({ success: false, error: "Domain tidak valid." }, { status: 400 });
      }
      const discovery = await removeCustomNationalDomain(domain);
      return NextResponse.json(
        {
          success: true,
          nationalDomains: discovery.nationalDomains,
          customNationalDomains: discovery.customNationalDomains,
        },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    return NextResponse.json({ success: false, error: "Action tidak dikenal." }, { status: 400 });
  } catch (err) {
    console.error("[News API] Error:", err);
    return NextResponse.json(
      { success: false, error: "Gagal memproses operasi data portal berita." },
      { status: 500 }
    );
  }
}
