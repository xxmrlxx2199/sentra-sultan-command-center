import dns from "dns/promises";
import net from "net";
import path from "path";

const SAFE_CODE_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]{1,120}$/;

const ALLOWED_MEDIA_HOST_SUFFIXES = [
  "instagram.com",
  "cdninstagram.com",
  "fbcdn.net",
];

export function sanitizeStorageCode(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return SAFE_CODE_RE.test(trimmed) ? trimmed : null;
}

export function sanitizeStorageFilename(
  raw: string | null | undefined,
  allowedExts: string[]
): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    trimmed.includes("\0")
  ) {
    return null;
  }
  if (path.basename(trimmed) !== trimmed) return null;
  if (!SAFE_FILENAME_RE.test(trimmed)) return null;

  const ext = path.extname(trimmed).toLowerCase();
  if (!allowedExts.includes(ext)) return null;
  return trimmed;
}

export function resolveInsideDir(baseDir: string, ...segments: string[]): string | null {
  const baseResolved = path.resolve(baseDir);
  const targetResolved = path.resolve(baseResolved, ...segments);
  const baseCmp = process.platform === "win32" ? baseResolved.toLowerCase() : baseResolved;
  const targetCmp = process.platform === "win32" ? targetResolved.toLowerCase() : targetResolved;
  const prefix = baseCmp.endsWith(path.sep) ? baseCmp : baseCmp + path.sep;
  if (!targetCmp.startsWith(prefix)) {
    return null;
  }
  return targetResolved;
}

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return 0;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.trim().toLowerCase();
  const ver = net.isIP(normalized);
  if (ver === 0) return true;

  if (ver === 6) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("::ffff:")) {
      return isPrivateOrReservedIp(normalized.slice(7));
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    const firstWord = parseInt(normalized.split(":")[0] || "0", 16);
    if ((firstWord & 0xfe00) === 0xfc00) return true;
    if ((firstWord & 0xffc0) === 0xfe80) return true;
    if ((firstWord & 0xff00) === 0xff00) return true;
    return false;
  }

  const num = ipv4ToInt(normalized);
  const inRange = (cidrBase: string, maskBits: number) => {
    const base = ipv4ToInt(cidrBase);
    const mask = maskBits === 0 ? 0 : (~0 << (32 - maskBits)) >>> 0;
    return (num & mask) === (base & mask);
  };

  return (
    inRange("0.0.0.0", 8) ||
    inRange("10.0.0.0", 8) ||
    inRange("100.64.0.0", 10) ||
    inRange("127.0.0.0", 8) ||
    inRange("169.254.0.0", 16) ||
    inRange("172.16.0.0", 12) ||
    inRange("192.0.0.0", 24) ||
    inRange("192.0.2.0", 24) ||
    inRange("192.168.0.0", 16) ||
    inRange("198.18.0.0", 15) ||
    inRange("198.51.100.0", 24) ||
    inRange("203.0.113.0", 24) ||
    inRange("224.0.0.0", 4) ||
    inRange("240.0.0.0", 4)
  );
}

function isAllowedMediaHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (net.isIP(lower) !== 0) return false;
  return ALLOWED_MEDIA_HOST_SUFFIXES.some(
    (suffix) => lower === suffix || lower.endsWith(`.${suffix}`)
  );
}

export async function validateInstagramCdnUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("URL media tidak valid.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Hanya protokol HTTPS yang diizinkan.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URL berkredensial tidak diizinkan.");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Error("Port URL tidak diizinkan.");
  }
  if (!isAllowedMediaHostname(parsed.hostname)) {
    throw new Error("Domain URL media tidak termasuk whitelist CDN resmi.");
  }

  const resolved = await dns.lookup(parsed.hostname, { all: true });
  if (!resolved.length) {
    throw new Error("Resolusi DNS URL media gagal.");
  }
  for (const entry of resolved) {
    if (isPrivateOrReservedIp(entry.address)) {
      throw new Error("Tujuan IP internal/privat diblokir (proteksi SSRF).");
    }
  }

  return parsed;
}

export async function safeFetchMedia(
  rawUrl: string,
  maxBytes: number,
  headers: Record<string, string> = {}
): Promise<Buffer> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= 3; hop++) {
    const validatedUrl = await validateInstagramCdnUrl(currentUrl);
    const resp = await fetch(validatedUrl.toString(), {
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get("location");
      if (!location) {
        throw new Error("Redirect tanpa lokasi tujuan.");
      }
      currentUrl = new URL(location, validatedUrl).toString();
      continue;
    }

    if (!resp.ok) {
      throw new Error(`Gagal mengunduh media (status ${resp.status}).`);
    }

    const contentLengthHeader = resp.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredLength = Number.parseInt(contentLengthHeader, 10);
      if (!Number.isNaN(declaredLength) && declaredLength > maxBytes) {
        throw new Error("Ukuran file melebihi batas maksimum yang diizinkan.");
      }
    }

    if (!resp.body) {
      return Buffer.alloc(0);
    }

    const reader = resp.body.getReader();
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new Error("Ukuran unduhan melebihi batas maksimum.");
        }
        chunks.push(Buffer.from(value));
      }
    }

    return Buffer.concat(chunks, totalBytes);
  }

  throw new Error("Terlalu banyak pengalihan (redirect) saat mengunduh media.");
}
