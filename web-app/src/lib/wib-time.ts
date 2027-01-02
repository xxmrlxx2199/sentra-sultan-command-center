const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const WIB_DATETIME_PREFIX_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/;
const NAIVE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const NAIVE_DATETIME_RE = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(?::\d{2})?$/;

function toValidDate(input?: Date | string | number): Date | null {
  if (input === undefined) return new Date();
  const date = input instanceof Date ? input : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Formats a timestamp into canonical WIB (`YYYY-MM-DD HH:MM`, UTC+7). */
export function formatWibDateTime(input?: Date | string | number): string {
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return "";
    if (WIB_DATETIME_PREFIX_RE.test(trimmed)) return trimmed;
  }
  const date = toValidDate(input);
  if (!date) return typeof input === "string" ? input : "";
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 16).replace("T", " ");
}

/** Returns `YYYY-MM-DD` in Asia/Jakarta (`UTC+7`). */
export function formatWibDateKey(input: Date | number = Date.now()): string {
  const date = toValidDate(input) ?? new Date();
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Returns `YYYY-MM` in Asia/Jakarta (`UTC+7`). */
export function formatWibMonthKey(input: Date | number = Date.now()): string {
  const date = toValidDate(input) ?? new Date();
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 7);
}

/** Parses stored WIB date/datetime strings deterministically in `UTC+7`. */
export function parseWibTimestampMs(dateStr: string): number {
  const trimmed = dateStr.trim();
  if (!trimmed) return 0;
  let candidate = trimmed.replace(" ", "T");
  if (NAIVE_DATE_RE.test(trimmed)) {
    candidate = `${trimmed}T00:00:00+07:00`;
  } else if (NAIVE_DATETIME_RE.test(trimmed)) {
    candidate = `${candidate}+07:00`;
  }
  const parsed = Date.parse(candidate);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function formatWibLongDate(date: Date = new Date()): string {
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function formatWibClockLabel(date: Date = new Date()): string {
  // Seconds & trailing "WIB" are omitted because the sidebar refreshes every 15s and already renders a "WIB" badge.
  return date.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
