import fs from "fs";
import path from "path";
import { resolveInsideDir, sanitizeStorageCode } from "@/lib/net-security";
import { sanitizeExternalHttpUrl } from "@/lib/url-safety";

export type InstagramDataMode =
  | "live"
  | "snapshot_fallback"
  | "archive_fallback"
  | "unconfigured"
  | "blocked";

export interface InstagramProfileData {
  id: string;
  username: string;
  name: string;
  followersCount: number;
  followsCount: number;
  mediaCount: number;
  profilePictureUrl: string;
}

export interface InstagramPostItem {
  id: string;
  caption: string;
  mediaType: string;
  thumbnail: string;
  permalink: string;
  publishedAt: string;
  likeCount: number;
  commentCount: number;
  isArchive?: boolean;
}

export interface InstagramCommentItem {
  id: string;
  postId: string;
  postCaption: string;
  postUrl: string;
  username: string;
  text: string;
  likeCount: number;
  publishedAt: string;
  isAlert: boolean;
}

export interface InstagramApiDiagnostics {
  mode: InstagramDataMode;
  healthy: boolean;
  lastSyncedAt: string | null;
  tokenConfigured: boolean;
  tokenPlatform: "facebook_graph" | "instagram_login" | "none";
  igAccountId: string;
  upstreamHttpStatus?: number;
  metaErrorCode?: number;
  metaErrorSubcode?: number;
  metaErrorType?: string;
  userMessage: string;
  hint: string;
  runtimeOverrideActive: boolean;
  serverlessEnvironment: boolean;
}

export interface SocialActivityEvent {
  id: string;
  kind: "follow" | "like";
  platform: "instagram" | "threads" | "youtube";
  title: string;
  detail: string;
  targetUrl: string;
  delta: number;
  totalCount: number;
  timestampWib: string;
  createdAtMs: number;
}

export interface InstagramResponsePayload {
  success: true;
  profile: InstagramProfileData;
  posts: InstagramPostItem[];
  comments: InstagramCommentItem[];
  activityEvents?: SocialActivityEvent[];
  alertCount: number;
  diagnostics: InstagramApiDiagnostics;
}

interface StoredInstagramConfig {
  token?: string;
  igAccountId?: string;
  updatedAt: string;
}

interface StoredInstagramSnapshot {
  syncedAt: string;
  profile: InstagramProfileData;
  posts: InstagramPostItem[];
  comments: InstagramCommentItem[];
  alertCount: number;
}

let writeQueue: Promise<void> = Promise.resolve();

function getSocialStoragePaths() {
  const baseRoot =
    process.env.VERCEL === "1"
      ? "/tmp"
      : /*turbopackIgnore: true*/ process.cwd();
  const socialDir = path.join(/*turbopackIgnore: true*/ baseRoot, ".storage_social");
  const configFile = path.join(/*turbopackIgnore: true*/ socialDir, "instagram_config.json");
  const snapshotFile = path.join(/*turbopackIgnore: true*/ socialDir, "instagram_snapshot.json");
  return { socialDir, configFile, snapshotFile };
}

function getRepostStorageRoots() {
  const cwdRoot = /*turbopackIgnore: true*/ process.cwd();
  const repostDir = path.join(/*turbopackIgnore: true*/ cwdRoot, ".storage_repost");
  const extensionDir = path.join(/*turbopackIgnore: true*/ repostDir, "extension");
  const dbFile = path.join(/*turbopackIgnore: true*/ repostDir, "metadata_db.json");
  return { repostDir, extensionDir, dbFile };
}

function ensureSocialDir(): void {
  const { socialDir } = getSocialStoragePaths();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ socialDir)) {
      fs.mkdirSync(/*turbopackIgnore: true*/ socialDir, { recursive: true, mode: 0o700 });
    }
  } catch {
    // Ignore concurrent mkdir errors
  }
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  ensureSocialDir();
  const { socialDir } = getSocialStoragePaths();
  const tmpFile = path.join(
    /*turbopackIgnore: true*/ socialDir,
    `${path.basename(filePath)}.${process.pid}.${Date.now()}.tmp`
  );
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ tmpFile, JSON.stringify(data, null, 2), {
      encoding: "utf-8",
      mode: 0o600,
    });
    fs.renameSync(/*turbopackIgnore: true*/ tmpFile, /*turbopackIgnore: true*/ filePath);
  } catch (err) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ tmpFile)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ tmpFile);
      }
    } catch {
      // Ignore temp cleanup failure
    }
    throw err;
  }
}

async function runSerialized<T>(fn: () => T): Promise<T> {
  const prev = writeQueue;
  let resolveNext!: () => void;
  writeQueue = new Promise<void>((res) => {
    resolveNext = res;
  });
  await prev;
  try {
    return fn();
  } finally {
    resolveNext();
  }
}

export function loadInstagramRuntimeConfig(): StoredInstagramConfig | null {
  const { configFile } = getSocialStoragePaths();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ configFile)) return null;
    const raw = JSON.parse(
      fs.readFileSync(/*turbopackIgnore: true*/ configFile, "utf-8")
    ) as Partial<StoredInstagramConfig>;
    if (!raw || typeof raw !== "object") return null;
    return {
      token: typeof raw.token === "string" && raw.token.trim() ? raw.token.trim() : undefined,
      igAccountId:
        typeof raw.igAccountId === "string" && /^\d{5,30}$/.test(raw.igAccountId.trim())
          ? raw.igAccountId.trim()
          : undefined,
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveInstagramRuntimeConfig(input: {
  token: string;
  igAccountId?: string;
}): Promise<void> {
  const { configFile } = getSocialStoragePaths();
  await runSerialized(() => {
    writeJsonAtomic(configFile, {
      token: input.token.trim(),
      ...(input.igAccountId?.trim() ? { igAccountId: input.igAccountId.trim() } : {}),
      updatedAt: new Date().toISOString(),
    } satisfies StoredInstagramConfig);
  });
}

export async function clearInstagramRuntimeConfig(): Promise<void> {
  const { configFile } = getSocialStoragePaths();
  await runSerialized(() => {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ configFile)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ configFile);
      }
    } catch {
      // Ignore cleanup errors
    }
  });
}

export function loadInstagramSnapshot(): StoredInstagramSnapshot | null {
  const { snapshotFile } = getSocialStoragePaths();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ snapshotFile)) return null;
    const parsed = JSON.parse(
      fs.readFileSync(/*turbopackIgnore: true*/ snapshotFile, "utf-8")
    ) as Partial<StoredInstagramSnapshot>;
    if (!parsed || !parsed.profile || !Array.isArray(parsed.posts)) {
      return null;
    }
    return {
      syncedAt: typeof parsed.syncedAt === "string" ? parsed.syncedAt : "",
      profile: parsed.profile,
      posts: parsed.posts,
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      alertCount: Number(parsed.alertCount || 0),
    };
  } catch {
    return null;
  }
}

export async function saveInstagramSnapshot(
  snapshot: StoredInstagramSnapshot
): Promise<void> {
  const { snapshotFile } = getSocialStoragePaths();
  await runSerialized(() => {
    writeJsonAtomic(snapshotFile, snapshot);
  });
}

export function resolveRepostThumbFile(rawCode: string): string | null {
  const code = sanitizeStorageCode(rawCode);
  if (!code) return null;
  const { repostDir, extensionDir } = getRepostStorageRoots();
  const candidates = [
    resolveInsideDir(repostDir, `${code}_thumb.jpg`),
    resolveInsideDir(repostDir, `${code}.jpg`),
    resolveInsideDir(repostDir, `${code}.png`),
    resolveInsideDir(extensionDir, `${code}_thumb.jpg`),
    resolveInsideDir(extensionDir, `${code}.jpg`),
  ].filter((p): p is string => Boolean(p));

  for (const filePath of candidates) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ filePath) && fs.statSync(/*turbopackIgnore: true*/ filePath).size > 100) {
        return filePath;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

function formatWibDateTime(isoStr: string): string {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16).replace("T", " ");
}

export function loadLocalInstagramArchive(limit = 12): InstagramPostItem[] {
  const { dbFile } = getRepostStorageRoots();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ dbFile)) return [];
    const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ dbFile, "utf-8")) as Record<
      string,
      {
        shortcode?: string;
        caption?: string;
        title?: string;
        isVideo?: boolean;
        type?: string;
        updatedAt?: string;
      }
    >;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];

    const items: Array<{ sortTs: number; post: InstagramPostItem }> = [];
    for (const [key, entry] of Object.entries(parsed)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      const code = sanitizeStorageCode(entry?.shortcode || key);
      if (!code || !entry) continue;
      const isRealIgShortcode =
        /^[A-Za-z0-9_-]{8,20}$/.test(code) &&
        !code.startsWith("test_") &&
        !code.startsWith("kabtang_") &&
        !code.startsWith("kemen_");
      if (!isRealIgShortcode) continue;

      const isVideo = Boolean(entry.isVideo || entry.type === "video");
      const thumbExists = Boolean(resolveRepostThumbFile(code));
      const permalink =
        sanitizeExternalHttpUrl(
          `https://www.instagram.com/${isVideo ? "reel" : "p"}/${code}/`
        ) || "https://www.instagram.com/kantahtangsel/";
      const updatedIso = typeof entry.updatedAt === "string" ? entry.updatedAt : "";
      const sortTs = Date.parse(updatedIso) || 0;

      items.push({
        sortTs,
        post: {
          id: `archive_${code}`,
          caption: (entry.caption || entry.title || "(Arsip konten @kantahtangsel)").trim(),
          mediaType: isVideo ? "REEL" : "IMAGE",
          thumbnail: thumbExists ? `/api/instagram?thumb=${encodeURIComponent(code)}` : "",
          permalink,
          publishedAt: formatWibDateTime(updatedIso),
          likeCount: 0,
          commentCount: 0,
          isArchive: true,
        },
      });
    }

    items.sort((a, b) => b.sortTs - a.sortTs);
    return items.slice(0, limit).map((it) => it.post);
  } catch {
    return [];
  }
}

// =============================================================================
// MULTI-KANAL LAINNYA (Facebook Page, Threads, TikTok, X/Twitter)
// =============================================================================

export type OtherSocialPlatform = "facebook" | "tiktok" | "twitter" | "threads";
export type TrackedSentiment = "Positif" | "Netral" | "Negatif";

export interface TrackedSocialPost {
  id: string;
  platform: OtherSocialPlatform;
  url: string;
  authorName: string;
  authorHandle: string;
  title: string;
  caption: string;
  thumbnail: string;
  publishedAt: string;
  views: number;
  likes: number;
  comments: number;
  sentiment: TrackedSentiment;
  isAlert: boolean;
  note: string;
  source: "oembed" | "manual";
  createdAt: string;
}

export interface OtherChannelsConfig {
  threadsToken?: string;
  threadsRefreshedAt?: string;
  threadsExpiresIn?: number;
  fbPageToken?: string;
  fbPageId?: string;
  fbProfileUrl?: string;
  updatedAt: string;
}

function normalizeFbProfileUrl(rawUrl: unknown): string | undefined {
  if (typeof rawUrl !== "string") return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isFb =
      host === "facebook.com" ||
      host.endsWith(".facebook.com") ||
      host === "fb.com" ||
      host.endsWith(".fb.com");
    if ((parsed.protocol === "https:" || parsed.protocol === "http:") && isFb) {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function getOtherChannelsPaths() {
  const { socialDir } = getSocialStoragePaths();
  return {
    configFile: path.join(/*turbopackIgnore: true*/ socialDir, "other_channels_config.json"),
    trackedFile: path.join(/*turbopackIgnore: true*/ socialDir, "tracked_social_posts.json"),
  };
}

export function loadOtherChannelsConfig(): OtherChannelsConfig | null {
  const { configFile } = getOtherChannelsPaths();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ configFile)) return null;
    const raw = JSON.parse(
      fs.readFileSync(/*turbopackIgnore: true*/ configFile, "utf-8")
    ) as Partial<OtherChannelsConfig>;
    if (!raw || typeof raw !== "object") return null;
    return {
      threadsToken:
        typeof raw.threadsToken === "string" && raw.threadsToken.trim()
          ? raw.threadsToken.trim()
          : undefined,
      threadsRefreshedAt:
        typeof raw.threadsRefreshedAt === "string" ? raw.threadsRefreshedAt : undefined,
      threadsExpiresIn:
        typeof raw.threadsExpiresIn === "number" ? raw.threadsExpiresIn : undefined,
      fbPageToken:
        typeof raw.fbPageToken === "string" && raw.fbPageToken.trim()
          ? raw.fbPageToken.trim()
          : undefined,
      fbPageId:
        typeof raw.fbPageId === "string" && /^\d{5,30}$/.test(raw.fbPageId.trim())
          ? raw.fbPageId.trim()
          : undefined,
      fbProfileUrl: normalizeFbProfileUrl(raw.fbProfileUrl),
      updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function updateOtherChannelsConfig(
  patch: Partial<Omit<OtherChannelsConfig, "updatedAt">> & {
    clearThreads?: boolean;
    clearFb?: boolean;
    clearFbProfileUrl?: boolean;
  }
): Promise<void> {
  const { configFile } = getOtherChannelsPaths();
  await runSerialized(() => {
    const prev = loadOtherChannelsConfig() || { updatedAt: new Date().toISOString() };
    const next: OtherChannelsConfig = {
      threadsToken: patch.clearThreads
        ? undefined
        : patch.threadsToken !== undefined
          ? patch.threadsToken
          : prev.threadsToken,
      threadsRefreshedAt: patch.clearThreads
        ? undefined
        : patch.threadsRefreshedAt !== undefined
          ? patch.threadsRefreshedAt
          : prev.threadsRefreshedAt,
      threadsExpiresIn: patch.clearThreads
        ? undefined
        : patch.threadsExpiresIn !== undefined
          ? patch.threadsExpiresIn
          : prev.threadsExpiresIn,
      fbPageToken: patch.clearFb
        ? undefined
        : patch.fbPageToken !== undefined
          ? patch.fbPageToken
          : prev.fbPageToken,
      fbPageId: patch.clearFb
        ? undefined
        : patch.fbPageId !== undefined
          ? patch.fbPageId
          : prev.fbPageId,
      fbProfileUrl: patch.clearFbProfileUrl
        ? undefined
        : patch.fbProfileUrl !== undefined
          ? normalizeFbProfileUrl(patch.fbProfileUrl)
          : prev.fbProfileUrl,
      updatedAt: new Date().toISOString(),
    };
    writeJsonAtomic(configFile, next);
  });
}

export function loadTrackedSocialPosts(seedItems: TrackedSocialPost[] = []): TrackedSocialPost[] {
  const { trackedFile } = getOtherChannelsPaths();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ trackedFile)) {
      return seedItems;
    }
    const parsed = JSON.parse(
      fs.readFileSync(/*turbopackIgnore: true*/ trackedFile, "utf-8")
    ) as { items?: TrackedSocialPost[] };
    if (parsed && Array.isArray(parsed.items)) {
      return parsed.items;
    }
    return seedItems;
  } catch {
    return seedItems;
  }
}

export async function addTrackedSocialPost(
  entry: TrackedSocialPost,
  seedItems: TrackedSocialPost[] = []
): Promise<TrackedSocialPost[]> {
  const { trackedFile } = getOtherChannelsPaths();
  let updated: TrackedSocialPost[] = [];
  await runSerialized(() => {
    const existing = loadTrackedSocialPosts(seedItems);
    const deduped = existing.filter((p) => p.id !== entry.id && p.url !== entry.url);
    updated = [entry, ...deduped].slice(0, 120);
    writeJsonAtomic(trackedFile, { items: updated });
  });
  return updated;
}

export async function deleteTrackedSocialPost(
  id: string,
  seedItems: TrackedSocialPost[] = []
): Promise<{ deleted: boolean; items: TrackedSocialPost[] }> {
  const { trackedFile } = getOtherChannelsPaths();
  let deleted = false;
  let updated: TrackedSocialPost[] = [];
  await runSerialized(() => {
    const existing = loadTrackedSocialPosts(seedItems);
    updated = existing.filter((p) => p.id !== id);
    deleted = updated.length !== existing.length;
    if (deleted || !fs.existsSync(/*turbopackIgnore: true*/ trackedFile)) {
      writeJsonAtomic(trackedFile, { items: updated });
    }
  });
  return { deleted, items: updated };
}

interface StoredActivityBaseline {
  followers: Partial<Record<"instagram" | "threads" | "youtube", number>>;
  postLikes: Record<string, number>;
  events: SocialActivityEvent[];
  updatedAt: string;
}

function formatNowWibShort(nowMs: number): string {
  const wib = new Date(nowMs + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16).replace("T", " ");
}

function getActivityBaselinePath(): string {
  const { socialDir } = getSocialStoragePaths();
  return path.join(/*turbopackIgnore: true*/ socialDir, "social_activity_baseline.json");
}

function readActivityBaseline(): StoredActivityBaseline {
  const filePath = getActivityBaselinePath();
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      return { followers: {}, postLikes: {}, events: [], updatedAt: new Date().toISOString() };
    }
    const raw = JSON.parse(
      fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf-8")
    ) as Partial<StoredActivityBaseline>;
    return {
      followers: raw?.followers && typeof raw.followers === "object" ? raw.followers : {},
      postLikes: raw?.postLikes && typeof raw.postLikes === "object" ? raw.postLikes : {},
      events: Array.isArray(raw?.events) ? raw.events : [],
      updatedAt: typeof raw?.updatedAt === "string" ? raw.updatedAt : new Date().toISOString(),
    };
  } catch {
    return { followers: {}, postLikes: {}, events: [], updatedAt: new Date().toISOString() };
  }
}

export function loadSocialActivityEvents(
  platform?: "instagram" | "threads" | "youtube"
): SocialActivityEvent[] {
  const baseline = readActivityBaseline();
  const list = platform
    ? baseline.events.filter((e) => e.platform === platform)
    : baseline.events;
  return list.slice(0, 45);
}

export async function recordPlatformActivityDeltas(input: {
  platform: "instagram" | "threads" | "youtube";
  followersCount: number | null;
  profileUrl: string;
  items: Array<{ id: string; title: string; likes: number; targetUrl: string }>;
}): Promise<SocialActivityEvent[]> {
  const filePath = getActivityBaselinePath();
  const safeProfileUrl = sanitizeExternalHttpUrl(input.profileUrl) || "https://www.instagram.com/kantahtangsel/";
  const nowMs = Date.now();
  const nowWib = formatNowWibShort(nowMs);
  let resultForPlatform: SocialActivityEvent[] = [];

  await runSerialized(() => {
    const baseline = readActivityBaseline();
    const newEvents: SocialActivityEvent[] = [];

    if (typeof input.followersCount === "number" && input.followersCount >= 0) {
      const prevF = baseline.followers[input.platform];
      if (typeof prevF === "number" && input.followersCount > prevF) {
        const delta = input.followersCount - prevF;
        const unitLabel = input.platform === "youtube" ? "Subscriber" : "Pengikut";
        newEvents.push({
          id: `follow:${input.platform}:${nowMs}`,
          kind: "follow",
          platform: input.platform,
          title: `+${delta} ${unitLabel} Baru`,
          detail: `Total kini ${input.followersCount.toLocaleString("id-ID")} ${unitLabel.toLowerCase()}`,
          targetUrl: safeProfileUrl,
          delta,
          totalCount: input.followersCount,
          timestampWib: nowWib,
          createdAtMs: nowMs,
        });
      }
      baseline.followers[input.platform] = input.followersCount;
    }

    for (const item of input.items) {
      if (!item.id || typeof item.likes !== "number" || item.likes < 0) continue;
      const key = `${input.platform}:${item.id}`;
      const prevL = baseline.postLikes[key];
      const safeTarget = sanitizeExternalHttpUrl(item.targetUrl) || safeProfileUrl;
      if (typeof prevL === "number" && item.likes > prevL) {
        const delta = item.likes - prevL;
        newEvents.push({
          id: `like:${key}:${nowMs}`,
          kind: "like",
          platform: input.platform,
          title: `+${delta} Like Baru`,
          detail: item.title || "Postingan media sosial",
          targetUrl: safeTarget,
          delta,
          totalCount: item.likes,
          timestampWib: nowWib,
          createdAtMs: nowMs,
        });
      }
      baseline.postLikes[key] = item.likes;
    }

    const merged = [...newEvents, ...baseline.events]
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 60);

    baseline.events = merged;
    baseline.updatedAt = new Date().toISOString();
    writeJsonAtomic(filePath, baseline);
    resultForPlatform = merged.filter((e) => e.platform === input.platform);
  });

  return resultForPlatform;
}
