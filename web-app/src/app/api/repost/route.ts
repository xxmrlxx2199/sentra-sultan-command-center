import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { authorizeApiRequest } from "@/lib/auth";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  resolveInsideDir,
  safeFetchMedia,
  sanitizeStorageCode,
  sanitizeStorageFilename,
} from "@/lib/net-security";

const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_THUMB_BYTES = 5 * 1024 * 1024; // 5 MB

const IMAGE_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"];
const MEDIA_EXTENSIONS = [".mp4", ".png", ".jpg", ".jpeg", ".webp"];

interface RepostMetadataEntry {
  shortcode: string;
  title: string;
  caption: string;
  twitterDraft: string;
  threadsDraft: string;
  mediaUrl: string;
  isVideo: boolean;
  type: "video" | "photo";
  localFilePath: string;
  fileName: string;
  fileSize: number;
  localThumbPath: string;
  hasThumbnail: boolean;
  updatedAt: string;
}

type RepostDb = Record<string, RepostMetadataEntry>;

let writeQueue: Promise<void> = Promise.resolve();

function getStorageDirs() {
  const baseRoot =
    process.env.VERCEL === "1"
      ? "/tmp"
      : /*turbopackIgnore: true*/ process.cwd();
  const storageDir = path.join(/*turbopackIgnore: true*/ baseRoot, ".storage_repost");
  const extensionStorageDir = path.join(/*turbopackIgnore: true*/ storageDir, "extension");
  const kementerianStorageDir = path.join(/*turbopackIgnore: true*/ extensionStorageDir, "kementerian");
  const dbFile = path.join(/*turbopackIgnore: true*/ storageDir, "metadata_db.json");
  return { storageDir, extensionStorageDir, kementerianStorageDir, dbFile };
}

function ensureStorageDirs() {
  const { storageDir, extensionStorageDir, kementerianStorageDir } = getStorageDirs();
  for (const dir of [storageDir, extensionStorageDir, kementerianStorageDir]) {
    try {
      if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
        fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
      }
    } catch {
      // Ignore concurrent mkdir race
    }
  }
}

function loadDb(): RepostDb {
  const { dbFile } = getStorageDirs();
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ dbFile)) {
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ dbFile, "utf-8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as RepostDb;
      }
    }
  } catch (err) {
    console.warn("[Omni-Publisher Server] Gagal membaca metadata_db:", err);
  }
  return Object.create(null) as RepostDb;
}

function writeDbAtomic(db: RepostDb): void {
  ensureStorageDirs();
  const { storageDir, dbFile } = getStorageDirs();
  const tmpFile = path.join(/*turbopackIgnore: true*/ storageDir, `metadata_db.${process.pid}.${Date.now()}.tmp`);
  try {
    fs.writeFileSync(/*turbopackIgnore: true*/ tmpFile, JSON.stringify(db, null, 2), "utf-8");
    fs.renameSync(/*turbopackIgnore: true*/ tmpFile, /*turbopackIgnore: true*/ dbFile);
  } catch (err) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ tmpFile)) {
        fs.unlinkSync(/*turbopackIgnore: true*/ tmpFile);
      }
    } catch {
      // Ignore cleanup failure
    }
    throw err;
  }
}

async function updateDbEntry(code: string, entry: RepostMetadataEntry): Promise<void> {
  const task = writeQueue.then(() => {
    const db = loadDb();
    db[code] = entry;
    writeDbAtomic(db);
  });
  writeQueue = task.catch(() => {});
  await task;
}

function getAllowedCorsOrigins(req: NextRequest): string[] {
  const envOrigins = (process.env.REPOST_ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const origins = new Set<string>([req.nextUrl.origin, ...envOrigins]);
  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return Array.from(origins);
}

function getCorsHeaders(req: NextRequest): { headers: Record<string, string>; originAllowed: boolean } {
  const reqOrigin = req.headers.get("origin");
  if (!reqOrigin) {
    return {
      headers: {
        Vary: "Origin",
        "X-Content-Type-Options": "nosniff",
      },
      originAllowed: true,
    };
  }

  const allowed = getAllowedCorsOrigins(req);
  if (allowed.includes(reqOrigin)) {
    return {
      headers: {
        "Access-Control-Allow-Origin": reqOrigin,
        "Access-Control-Allow-Credentials": "true",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Repost-Token",
        Vary: "Origin",
        "X-Content-Type-Options": "nosniff",
      },
      originAllowed: true,
    };
  }

  return {
    headers: {
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
    },
    originAllowed: false,
  };
}

function isValidMp4Buffer(buf: Buffer): boolean {
  if (!buf || buf.length < 100 * 1024) return false;
  return buf.subarray(4, 8).toString("ascii") === "ftyp";
}

function decodeSafeBase64Image(dataUrl: string, maxBytes: number): { buffer: Buffer; ext: ".png" | ".jpg" | ".webp" } | null {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const maxEncodedChars = Math.ceil(maxBytes * 1.4) + 128;
  if (dataUrl.length > maxEncodedChars) return null;

  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;

  const subtype = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > maxBytes) return null;

  // Verifikasi magic bytes gambar agar tidak ada payload non-gambar tersimpan
  if (subtype === "png") {
    const isPng =
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47;
    return isPng ? { buffer, ext: ".png" } : null;
  }

  if (subtype === "jpeg" || subtype === "jpg") {
    const isJpg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    return isJpg ? { buffer, ext: ".jpg" } : null;
  }

  if (subtype === "webp") {
    const isWebp =
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP";
    return isWebp ? { buffer, ext: ".webp" } : null;
  }

  return null;
}

function getContentTypeForFile(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".mp4") return "video/mp4";
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function resolveStoredFileSafely(candidatePath: string | undefined, allowedDirs: string[]): string | null {
  if (!candidatePath || typeof candidatePath !== "string") return null;
  const resolvedCandidate = path.resolve(candidatePath);
  for (const baseDir of allowedDirs) {
    const inside = resolveInsideDir(baseDir, path.relative(baseDir, resolvedCandidate));
    if (inside && inside === resolvedCandidate) {
      const ext = path.extname(inside).toLowerCase();
      if (MEDIA_EXTENSIONS.includes(ext)) {
        return inside;
      }
    }
  }
  return null;
}

function isAudioOrChunkUrl(url: string): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  if (lower.includes("xpv_progressive")) return false;
  if (lower.includes("bytestart=") || lower.includes("byteend=") || lower.includes("sq=") || lower.includes("seg-")) return true;
  if (lower.includes("dash_ln_heaac") || lower.includes("vbr3_audio") || lower.includes("dash_audio") || lower.includes("/audio/")) return true;
  return false;
}

async function extractInstagramMp4(shortcode: string): Promise<string> {
  try {
    const safeCode = sanitizeStorageCode(shortcode);
    if (!safeCode) return "";

    const embedUrl = `https://www.instagram.com/p/${safeCode}/embed/`;
    const resp = await fetch(embedUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return "";
    const html = await resp.text();

    const candidates: string[] = [];
    const regex = /https:[^"'\\s<>\\]+?\.mp4[^"'\\s<>\\]*/gi;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(html)) !== null) {
      const rawUrl = match[0];
      const cleanUrl = rawUrl
        .replace(/\\+(\/)/g, "/")
        .replace(/\\+u0026/g, "&")
        .replace(/&amp;/g, "&")
        .replace(/[\\"]+$/, "");
      if (!isAudioOrChunkUrl(cleanUrl)) {
        candidates.push(cleanUrl);
      }
    }

    if (candidates.length === 0) return "";

    candidates.sort((a, b) => {
      const aProg = a.includes("xpv_progressive") ? 1 : 0;
      const bProg = b.includes("xpv_progressive") ? 1 : 0;
      return bProg - aProg;
    });

    return candidates[0];
  } catch (err) {
    console.warn(`[Omni-Publisher Server] extractInstagramMp4 error for ${shortcode}:`, err);
    return "";
  }
}

async function extractInstagramCover(shortcode: string): Promise<string> {
  try {
    const safeCode = sanitizeStorageCode(shortcode);
    if (!safeCode) return "";

    const embedUrl = `https://www.instagram.com/p/${safeCode}/embed/`;
    const resp = await fetch(embedUrl, {
      headers: { "User-Agent": "Mozilla/5.0 Chrome/131.0.0.0" },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return "";
    const html = await resp.text();
    const m =
      html.match(/class="EmbeddedMediaImage"[^>]*src="([^"]+)"/i) ||
      html.match(/<img[^>]+src="([^"]+)"/i);
    if (m && m[1]) {
      return m[1].replace(/&amp;/g, "&");
    }
  } catch (err) {
    console.warn("[Omni-Publisher Server] extractInstagramCover error:", err);
  }
  return "";
}

export async function OPTIONS(req: NextRequest) {
  const { headers, originAllowed } = getCorsHeaders(req);
  if (!originAllowed) {
    return new NextResponse(null, { status: 403, headers });
  }
  return new NextResponse(null, { status: 204, headers });
}

export async function GET(req: NextRequest) {
  const { headers: corsHeaders, originAllowed } = getCorsHeaders(req);
  if (!originAllowed) {
    return NextResponse.json({ success: false, error: "Origin tidak diizinkan." }, { status: 403, headers: corsHeaders });
  }

  const rl = checkRateLimit("repost-get", getClientIp(req), 60, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator"],
    bearerTokenEnvNames: ["REPOST_API_TOKEN"],
    extraTokenHeader: "x-repost-token",
  });
  if (!auth.ok) return auth.response;

  const { searchParams } = req.nextUrl;
  const rawCode = searchParams.get("code");
  const action = searchParams.get("action");

  if (action === "status") {
    return NextResponse.json(
      {
        status: "online",
        service: "BRP OMNI-PUBLISHER Bridge Server",
        runtime: process.env.VERCEL === "1" ? "vercel-serverless" : "local-node",
        timestamp: Date.now(),
      },
      { headers: corsHeaders }
    );
  }

  const { storageDir, extensionStorageDir, kementerianStorageDir } = getStorageDirs();
  const allowedStorageRoots = [kementerianStorageDir, extensionStorageDir, storageDir];
  const db = loadDb();

  if (action === "get_file" && rawCode) {
    const code = sanitizeStorageCode(rawCode);
    if (!code) {
      return NextResponse.json(
        { success: false, message: "Parameter code tidak valid." },
        { status: 400, headers: corsHeaders }
      );
    }

    const meta = Object.hasOwn(db, code) ? db[code] : undefined;
    let filePath = resolveStoredFileSafely(meta?.localFilePath, allowedStorageRoots);

    if (!filePath || !fs.existsSync(/*turbopackIgnore: true*/ filePath) || fs.statSync(/*turbopackIgnore: true*/ filePath).size < 1000) {
      const candidates = [
        resolveInsideDir(kementerianStorageDir, `${code}.png`),
        resolveInsideDir(kementerianStorageDir, `Repost_Tangsel_${code}.png`),
        resolveInsideDir(kementerianStorageDir, `Repost_Kabtang_${code}.png`),
        resolveInsideDir(extensionStorageDir, `${code}.mp4`),
        resolveInsideDir(extensionStorageDir, `${code}.jpg`),
        resolveInsideDir(storageDir, `${code}.mp4`),
        resolveInsideDir(storageDir, `${code}.png`),
        resolveInsideDir(storageDir, `${code}.jpg`),
      ].filter((p): p is string => Boolean(p));

      for (const cand of candidates) {
        if (fs.existsSync(/*turbopackIgnore: true*/ cand) && fs.statSync(/*turbopackIgnore: true*/ cand).size > 100) {
          filePath = cand;
          break;
        }
      }
    }

    if (filePath && fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      const fileBuffer = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
      const isVideo = filePath.toLowerCase().endsWith(".mp4");
      if (isVideo && !isValidMp4Buffer(fileBuffer)) {
        return NextResponse.json(
          { success: false, error: "Video file corrupted or incomplete" },
          { status: 404, headers: corsHeaders }
        );
      }

      const contentType = getContentTypeForFile(filePath);
      const safeDownloadName =
        sanitizeStorageFilename(path.basename(filePath), MEDIA_EXTENSIONS) || "repost-media";

      return new NextResponse(fileBuffer, {
        headers: {
          ...corsHeaders,
          "Content-Type": contentType,
          "Content-Length": fileBuffer.length.toString(),
          "Content-Disposition": `inline; filename="${safeDownloadName}"`,
        },
      });
    }

    return NextResponse.json(
      { success: false, message: "File media tidak ditemukan." },
      { status: 404, headers: corsHeaders }
    );
  }

  if (action === "get_thumb" && rawCode) {
    const code = sanitizeStorageCode(rawCode);
    if (!code) {
      return NextResponse.json(
        { success: false, message: "Parameter code tidak valid." },
        { status: 400, headers: corsHeaders }
      );
    }

    const meta = Object.hasOwn(db, code) ? db[code] : undefined;
    let thumbPath = resolveStoredFileSafely(meta?.localThumbPath, allowedStorageRoots);
    if (!thumbPath || !fs.existsSync(/*turbopackIgnore: true*/ thumbPath)) {
      thumbPath = resolveInsideDir(storageDir, `${code}_thumb.jpg`);
    }
    if (!thumbPath || !fs.existsSync(/*turbopackIgnore: true*/ thumbPath)) {
      thumbPath = resolveInsideDir(storageDir, `${code}.jpg`);
    }

    if (thumbPath && fs.existsSync(/*turbopackIgnore: true*/ thumbPath)) {
      const fileBuffer = fs.readFileSync(/*turbopackIgnore: true*/ thumbPath);
      const safeThumbName =
        sanitizeStorageFilename(path.basename(thumbPath), IMAGE_EXTENSIONS) || `${code}_thumb.jpg`;

      return new NextResponse(fileBuffer, {
        headers: {
          ...corsHeaders,
          "Content-Type": getContentTypeForFile(thumbPath),
          "Content-Length": fileBuffer.length.toString(),
          "Content-Disposition": `inline; filename="${safeThumbName}"`,
        },
      });
    }

    return NextResponse.json(
      { success: false, message: "Thumb not found" },
      { status: 404, headers: corsHeaders }
    );
  }

  if (rawCode) {
    let targetMeta: RepostMetadataEntry | undefined;
    if (rawCode === "latest") {
      targetMeta = Object.values(db).sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      )[0];
    } else {
      const code = sanitizeStorageCode(rawCode);
      if (!code) {
        return NextResponse.json(
          { success: false, message: "Parameter code tidak valid." },
          { status: 400, headers: corsHeaders }
        );
      }
      targetMeta = Object.hasOwn(db, code) ? db[code] : undefined;
    }

    if (targetMeta) {
      return NextResponse.json(
        {
          success: true,
          data: targetMeta,
        },
        { headers: corsHeaders }
      );
    }
  }

  return NextResponse.json(
    { success: false, message: "Data not found or not initialized" },
    { status: 404, headers: corsHeaders }
  );
}

export async function POST(req: NextRequest) {
  const { headers: corsHeaders, originAllowed } = getCorsHeaders(req);
  if (!originAllowed) {
    return NextResponse.json({ success: false, error: "Origin tidak diizinkan." }, { status: 403, headers: corsHeaders });
  }

  const rl = checkRateLimit("repost-post", getClientIp(req), 20, 60_000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSeconds);
  }

  const auth = await authorizeApiRequest(req, {
    allowedRoles: ["admin", "operator"],
    bearerTokenEnvNames: ["REPOST_API_TOKEN"],
    extraTokenHeader: "x-repost-token",
    requireSameOriginForCookieMutation: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const rawBody: unknown = await req.json();
    if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
      return NextResponse.json({ success: false, message: "Payload JSON tidak valid." }, { status: 400, headers: corsHeaders });
    }

    const body = rawBody as Record<string, unknown>;
    const action = typeof body.action === "string" ? body.action.trim() : "";

    ensureStorageDirs();
    const { storageDir, extensionStorageDir, kementerianStorageDir } = getStorageDirs();

    if (action === "save_ministry_image") {
      const rawShortcode = typeof body.shortcode === "string" ? body.shortcode : "";
      const code = rawShortcode ? sanitizeStorageCode(rawShortcode) : `kemen_${Date.now()}`;
      if (!code) {
        return NextResponse.json({ success: false, message: "Shortcode tidak valid." }, { status: 400, headers: corsHeaders });
      }

      const satker = body.satker === "kabtang" ? "kabtang" : "tangsel";
      const satkerPrefix = satker === "kabtang" ? "Kabtang" : "Tangsel";
      const requestedName = typeof body.fileName === "string" ? body.fileName.trim() : "";
      const fileName = requestedName
        ? sanitizeStorageFilename(requestedName, IMAGE_EXTENSIONS)
        : `Repost_${satkerPrefix}_${code}.png`;

      if (!fileName) {
        return NextResponse.json({ success: false, message: "Nama file tidak valid." }, { status: 400, headers: corsHeaders });
      }

      const targetExtFile = resolveInsideDir(kementerianStorageDir, fileName);
      const targetLocalFile = resolveInsideDir(storageDir, fileName);
      if (!targetExtFile || !targetLocalFile) {
        return NextResponse.json({ success: false, message: "Path file ditolak." }, { status: 400, headers: corsHeaders });
      }

      let savedSize = 0;
      if (typeof body.imageDataUrl === "string" && body.imageDataUrl.startsWith("data:")) {
        const decoded = decodeSafeBase64Image(body.imageDataUrl, MAX_IMAGE_BYTES);
        if (!decoded) {
          return NextResponse.json(
            { success: false, message: "Data gambar tidak valid atau melebihi batas 15 MB." },
            { status: 400, headers: corsHeaders }
          );
        }
        fs.writeFileSync(/*turbopackIgnore: true*/ targetExtFile, decoded.buffer);
        try {
          fs.writeFileSync(/*turbopackIgnore: true*/ targetLocalFile, decoded.buffer);
        } catch {
          // Non-fatal mirror write
        }
        savedSize = decoded.buffer.length;
      }

      return NextResponse.json(
        {
          success: true,
          filePath: fileName,
          fileName,
          size: savedSize,
        },
        { headers: corsHeaders }
      );
    }

    if (action === "prepare_repost") {
      const rawShortcode = typeof body.shortcode === "string" ? body.shortcode : "";
      const code = rawShortcode ? sanitizeStorageCode(rawShortcode) : `post_${Date.now()}`;
      if (!code) {
        return NextResponse.json({ success: false, message: "Shortcode tidak valid." }, { status: 400, headers: corsHeaders });
      }

      const finalIsVideo = Boolean(body.isVideo);
      const rawMediaUrl = typeof body.mediaUrl === "string" ? body.mediaUrl.trim() : "";
      let targetDownloadUrl = rawMediaUrl;
      const isMinistry = code.startsWith("kemen_");

      if (finalIsVideo) {
        const realMp4Url = await extractInstagramMp4(code);
        if (realMp4Url && realMp4Url.startsWith("https://")) {
          targetDownloadUrl = realMp4Url;
        }
      }

      const ext = finalIsVideo ? "mp4" : isMinistry ? "png" : "jpg";
      const satker = body.satker === "kabtang" ? "kabtang" : "tangsel";
      const satkerPrefix = satker === "kabtang" ? "Kabtang" : "Tangsel";
      const requestedName = typeof body.fileName === "string" ? body.fileName.trim() : "";
      const fileName = requestedName
        ? sanitizeStorageFilename(requestedName, finalIsVideo ? [".mp4"] : IMAGE_EXTENSIONS)
        : isMinistry
          ? `Repost_${satkerPrefix}_${code}.${ext}`
          : `${code}.${ext}`;

      if (!fileName) {
        return NextResponse.json({ success: false, message: "Nama file tidak valid." }, { status: 400, headers: corsHeaders });
      }

      const localFilePath = isMinistry
        ? resolveInsideDir(kementerianStorageDir, fileName)
        : resolveInsideDir(storageDir, fileName);

      if (!localFilePath) {
        return NextResponse.json({ success: false, message: "Path file ditolak." }, { status: 400, headers: corsHeaders });
      }

      let fileSize = 0;

      if (targetDownloadUrl && targetDownloadUrl.startsWith("data:")) {
        if (finalIsVideo) {
          return NextResponse.json(
            { success: false, message: "Upload video via data URL tidak didukung." },
            { status: 400, headers: corsHeaders }
          );
        }
        const decoded = decodeSafeBase64Image(targetDownloadUrl, MAX_IMAGE_BYTES);
        if (!decoded) {
          return NextResponse.json(
            { success: false, message: "Data gambar Base64 tidak valid atau melebihi batas 15 MB." },
            { status: 400, headers: corsHeaders }
          );
        }
        fs.writeFileSync(/*turbopackIgnore: true*/ localFilePath, decoded.buffer);
        if (isMinistry) {
          const mirrorPath = resolveInsideDir(storageDir, fileName);
          if (mirrorPath) {
            try {
              fs.writeFileSync(/*turbopackIgnore: true*/ mirrorPath, decoded.buffer);
            } catch {
              // Ignore mirror error
            }
          }
        }
        fileSize = decoded.buffer.length;
      } else if (targetDownloadUrl && /^https?:\/\//i.test(targetDownloadUrl)) {
        try {
          const buf = await safeFetchMedia(
            targetDownloadUrl,
            finalIsVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES,
            {
              "User-Agent": "Mozilla/5.0 Chrome/131.0.0.0",
              Referer: "https://www.instagram.com/",
            }
          );

          if (finalIsVideo && !isValidMp4Buffer(buf)) {
            console.warn(`[Omni-Publisher Server] Buffer MP4 ${fileName} tidak valid.`);
          } else if (buf.length > 0) {
            fs.writeFileSync(/*turbopackIgnore: true*/ localFilePath, buf);
            const extTarget = resolveInsideDir(extensionStorageDir, fileName);
            if (extTarget) {
              try {
                fs.writeFileSync(/*turbopackIgnore: true*/ extTarget, buf);
              } catch {
                // Ignore mirror error
              }
            }
            fileSize = buf.length;
          }
        } catch (downloadErr) {
          return NextResponse.json(
            {
              success: false,
              message:
                downloadErr instanceof Error
                  ? downloadErr.message
                  : "Gagal mengunduh media dari URL target.",
            },
            { status: 400, headers: corsHeaders }
          );
        }
      }

      let localThumbPath = "";
      if (finalIsVideo) {
        let coverUrl = typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : "";
        if (!coverUrl) {
          coverUrl = await extractInstagramCover(code);
        }
        if (coverUrl && /^https?:\/\//i.test(coverUrl)) {
          try {
            const tBuf = await safeFetchMedia(coverUrl, MAX_THUMB_BYTES, {
              "User-Agent": "Mozilla/5.0 Chrome/131.0.0.0",
            });
            const tPath = resolveInsideDir(storageDir, `${code}_thumb.jpg`);
            if (tPath && tBuf.length > 0) {
              fs.writeFileSync(/*turbopackIgnore: true*/ tPath, tBuf);
              localThumbPath = tPath;
            }
          } catch (tErr) {
            console.warn("[Omni-Publisher Server] Cover thumb warning:", tErr);
          }
        }
      }

      const fallbackThumbPath = resolveInsideDir(storageDir, `${code}_thumb.jpg`);
      const hasThumbOnDisk =
        Boolean(localThumbPath) ||
        Boolean(fallbackThumbPath && fs.existsSync(/*turbopackIgnore: true*/ fallbackThumbPath));

      const title = typeof body.title === "string" ? body.title.slice(0, 500) : "";
      const caption = typeof body.caption === "string" ? body.caption.slice(0, 10_000) : "";
      const twitterDraft = typeof body.twitterDraft === "string" ? body.twitterDraft.slice(0, 2_000) : "";
      const threadsDraft = typeof body.threadsDraft === "string" ? body.threadsDraft.slice(0, 2_000) : "";

      const storedMediaUrl = targetDownloadUrl.startsWith("data:")
        ? "[inline-base64-saved]"
        : targetDownloadUrl.slice(0, 2048);

      const entry: RepostMetadataEntry = {
        shortcode: code,
        title,
        caption,
        twitterDraft,
        threadsDraft,
        mediaUrl: storedMediaUrl,
        isVideo: finalIsVideo,
        type: finalIsVideo ? "video" : "photo",
        localFilePath,
        fileName,
        fileSize,
        localThumbPath: localThumbPath || (hasThumbOnDisk && fallbackThumbPath ? fallbackThumbPath : ""),
        hasThumbnail: hasThumbOnDisk,
        updatedAt: new Date().toISOString(),
      };

      await updateDbEntry(code, entry);

      return NextResponse.json(
        {
          success: true,
          message: "Draft prepared successfully",
          data: {
            ...entry,
            localFilePath: fileName,
            localThumbPath: entry.localThumbPath ? path.basename(entry.localThumbPath) : "",
          },
        },
        { headers: corsHeaders }
      );
    }

    return NextResponse.json({ success: false, message: "Invalid action" }, { status: 400, headers: corsHeaders });
  } catch (err) {
    console.error("[Omni-Publisher Server] POST error:", err);
    return NextResponse.json(
      { success: false, error: "Terjadi kesalahan saat memproses permintaan repost." },
      { status: 500, headers: corsHeaders }
    );
  }
}
