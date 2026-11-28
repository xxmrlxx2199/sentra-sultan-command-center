export function sanitizeExternalHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeDataImageUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed.length > 12_000_000) return null;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export function sanitizeCsvCell(value: unknown): string {
  const str = String(value ?? "").replace(/\0/g, "");
  const neutralized = /^[\s]*[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function sanitizeSocialMediaAssetUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (
    /^\/api\/instagram\?thumb=[a-zA-Z0-9_-]{1,64}$/.test(trimmed) ||
    /^\/api\/repost\?action=(get_thumb|get_file)&code=[a-zA-Z0-9_-]{1,64}(&download=1)?$/.test(trimmed)
  ) {
    return trimmed;
  }
  return sanitizeExternalHttpUrl(trimmed);
}

export function sanitizeInternalRedirect(nextPath: string | null | undefined): string {
  if (!nextPath || typeof nextPath !== "string") return "/";
  const trimmed = nextPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    /[\r\n\0]/.test(trimmed)
  ) {
    return "/";
  }
  return trimmed;
}
