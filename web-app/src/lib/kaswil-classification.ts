import type { KaswilOverrideValue, NewsItem } from "@/types/news";

export type KaswilNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type KaswilFilterValue = "all" | "1" | "2" | "3" | "4" | "5" | "6" | "umum";

const VALID_KASWIL_OVERRIDES: ReadonlySet<KaswilOverrideValue> = new Set([
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "umum",
]);

export function normalizeKaswilOverride(raw: unknown): KaswilOverrideValue | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  return VALID_KASWIL_OVERRIDES.has(trimmed as KaswilOverrideValue)
    ? (trimmed as KaswilOverrideValue)
    : null;
}

export interface KaswilDefinition {
  id: KaswilNumber;
  code: string;
  shortLabel: string;
  kecamatans: string[];
  kelurahans: string[];
}

export const KASWIL_DEFINITIONS: readonly KaswilDefinition[] = [
  {
    id: 1,
    code: "Kaswil 1",
    shortLabel: "Serpong & Setu",
    kecamatans: ["Serpong", "Setu (sebagian)"],
    kelurahans: [
      "Buaran",
      "Ciater",
      "Cilenggang",
      "Lengkong Gudang",
      "Lengkong Gudang Timur",
      "Lengkong Wetan",
      "Rawa Mekar Jaya",
      "Rawa Buntu",
      "Serpong",
      "Bakti Jaya",
    ],
  },
  {
    id: 2,
    code: "Kaswil 2",
    shortLabel: "Pondok Aren & Setu",
    kecamatans: ["Pondok Aren (sebagian)", "Setu (sebagian)"],
    kelurahans: [
      "Jurangmangu Barat",
      "Jurangmangu Timur",
      "Parigi",
      "Parigi Baru",
      "Pondok Aren",
      "Pondok Betung",
      "Pondok Jaya",
      "Pondok Kacang Barat",
      "Pondok Kacang Timur",
      "Muncul",
    ],
  },
  {
    id: 3,
    code: "Kaswil 3",
    shortLabel: "Pamulang & Setu",
    kecamatans: ["Pamulang (sebagian)", "Setu (sebagian)"],
    kelurahans: [
      "Bambu Apus",
      "Benda Baru",
      "Kedaung",
      "Pamulang Barat",
      "Pamulang Timur",
      "Pondok Benda",
      "Babakan",
    ],
  },
  {
    id: 4,
    code: "Kaswil 4",
    shortLabel: "Ciputat & Setu",
    kecamatans: ["Ciputat", "Setu (sebagian)"],
    kelurahans: [
      "Cipayung",
      "Ciputat",
      "Jombang",
      "Sarua",
      "Sarua Indah",
      "Sawah",
      "Sawah Baru",
      "Kademangan",
    ],
  },
  {
    id: 5,
    code: "Kaswil 5",
    shortLabel: "Pamulang, Serpong Utara & Setu",
    kecamatans: ["Pamulang (sebagian)", "Serpong Utara", "Setu (sebagian)"],
    kelurahans: [
      "Pondok Cabe Udik",
      "Pondok Cabe Ilir",
      "Jalupang",
      "Lengkong Karya",
      "Pakualam",
      "Pakujaya",
      "Pondok Jagung",
      "Pondok Jagung Timur",
      "Pakulonan",
      "Kranggan",
    ],
  },
  {
    id: 6,
    code: "Kaswil 6",
    shortLabel: "Ciputat Timur, Pondok Aren & Setu",
    kecamatans: ["Ciputat Timur", "Pondok Aren (sebagian)", "Setu (sebagian)"],
    kelurahans: [
      "Cempaka Putih",
      "Cireundeu",
      "Pisangan",
      "Pondok Ranji",
      "Rengas",
      "Rempoa",
      "Pondok Pucung",
      "Pondok Karya",
      "Setu",
    ],
  },
] as const;

export interface KaswilMatch {
  kaswil: KaswilNumber;
  label: string;
  level: "kelurahan" | "kecamatan" | "landmark";
}

export interface KaswilClassificationResult {
  kaswils: KaswilNumber[];
  isGeneralCity: boolean;
  badgeLabel: string;
  matchedLocations: KaswilMatch[];
  ambiguousNote?: string;
  isManualOverride?: boolean;
  isAiAssigned?: boolean;
}

interface LocationRule {
  kaswil: KaswilNumber;
  label: string;
  level: "kelurahan" | "kecamatan" | "landmark";
  parentGroup?: "pondok_aren" | "pamulang" | "setu" | "ciputat" | "serpong";
  patterns: RegExp[];
}

// Ordered longest/most-specific first so compound names consume shorter tokens.
const SPECIFIC_LOCATION_RULES: LocationRule[] = [
  // Multi-word / prefixed kelurahan first
  {
    kaswil: 1,
    label: "Lengkong Gudang Timur (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\blengkong\s+gudang\s+timur\b/gi],
  },
  {
    kaswil: 1,
    label: "Lengkong Gudang (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\blengkong\s+gudang\b/gi],
  },
  {
    kaswil: 1,
    label: "Lengkong Wetan (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\blengkong\s+wetan\b/gi],
  },
  {
    kaswil: 1,
    label: "Rawa Mekar Jaya (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\brawa\s+mekar\s+jaya\b/gi],
  },
  {
    kaswil: 1,
    label: "Rawa Buntu (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\brawa\s+buntu\b/gi],
  },
  {
    kaswil: 1,
    label: "Bakti Jaya (Setu)",
    level: "kelurahan",
    parentGroup: "setu",
    patterns: [/\bbakti\s+jaya\b/gi],
  },
  {
    kaswil: 2,
    label: "Jurangmangu Barat (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bjurang\s*mangu\s+barat\b/gi],
  },
  {
    kaswil: 2,
    label: "Jurangmangu Timur (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bjurang\s*mangu\s+timur\b/gi],
  },
  {
    kaswil: 2,
    label: "Jurangmangu (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bjurang\s*mangu\b/gi],
  },
  {
    kaswil: 2,
    label: "Parigi Baru (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bparigi\s+baru\b/gi],
  },
  {
    kaswil: 2,
    label: "Pondok Betung (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bpondok\s+betung\b/gi],
  },
  {
    kaswil: 2,
    label: "Pondok Jaya (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bpondok\s+jaya\b/gi],
  },
  {
    kaswil: 2,
    label: "Pondok Kacang Barat (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bpondok\s+kacang\s+barat\b/gi],
  },
  {
    kaswil: 2,
    label: "Pondok Kacang Timur (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bpondok\s+kacang\s+timur\b/gi],
  },
  {
    kaswil: 2,
    label: "Pondok Kacang (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bpondok\s+kacang\b/gi],
  },
  {
    kaswil: 2,
    label: "Kel. Pondok Aren (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\b(?:kelurahan|kel\.?)\s+pondok\s+aren\b/gi],
  },
  {
    kaswil: 2,
    label: "Muncul (Setu)",
    level: "kelurahan",
    parentGroup: "setu",
    patterns: [
      /\b(?:kelurahan|kel\.?|desa|warga|di|kawasan|wilayah|daerah|sekitar)\s+muncul\b/gi,
      /\bmuncul\s*,?\s*(?:kecamatan|kec\.?|setu|tangsel|tangerang\s+selatan)\b/gi,
    ],
  },
  {
    kaswil: 3,
    label: "Bambu Apus (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bbambu\s+apus\b/gi],
  },
  {
    kaswil: 3,
    label: "Benda Baru (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bbenda\s+baru\b/gi],
  },
  {
    kaswil: 3,
    label: "Pamulang Barat (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bpamulang\s+barat\b/gi],
  },
  {
    kaswil: 3,
    label: "Pamulang Timur (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bpamulang\s+timur\b/gi],
  },
  {
    kaswil: 3,
    label: "Pondok Benda (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bpondok\s+benda\b/gi],
  },
  {
    kaswil: 4,
    label: "Sarua Indah (Ciputat)",
    level: "kelurahan",
    parentGroup: "ciputat",
    patterns: [/\bs[ae]rua\s+indah\b/gi],
  },
  {
    kaswil: 4,
    label: "Sawah Baru (Ciputat)",
    level: "kelurahan",
    parentGroup: "ciputat",
    patterns: [/\bsawah\s+baru\b/gi],
  },
  {
    kaswil: 4,
    label: "Sawah (Ciputat)",
    level: "kelurahan",
    parentGroup: "ciputat",
    patterns: [/\b(?:kelurahan|kel\.?)\s+sawah\b/gi, /\bsawah\s*,?\s*ciputat\b/gi],
  },
  {
    kaswil: 5,
    label: "Pondok Cabe Udik (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bpondok\s+cabe\s+udik\b/gi],
  },
  {
    kaswil: 5,
    label: "Pondok Cabe Ilir (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bpondok\s+cabe\s+ilir\b/gi],
  },
  {
    kaswil: 5,
    label: "Pondok Cabe (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bpondok\s+cabe\b/gi],
  },
  {
    kaswil: 5,
    label: "Pondok Jagung Timur (Serpong Utara)",
    level: "kelurahan",
    patterns: [/\bpondok\s+jagung\s+timur\b/gi],
  },
  {
    kaswil: 5,
    label: "Pondok Jagung (Serpong Utara)",
    level: "kelurahan",
    patterns: [/\bpondok\s+jagung\b/gi],
  },
  {
    kaswil: 5,
    label: "Lengkong Karya (Serpong Utara)",
    level: "kelurahan",
    patterns: [/\blengkong\s+karya\b/gi],
  },
  {
    kaswil: 5,
    label: "Pakualam (Serpong Utara)",
    level: "kelurahan",
    patterns: [/\bpaku\s*alam\b/gi],
  },
  {
    kaswil: 5,
    label: "Pakujaya (Serpong Utara)",
    level: "kelurahan",
    patterns: [/\bpaku\s*jaya\b/gi],
  },
  {
    kaswil: 6,
    label: "Cempaka Putih (Ciputat Timur)",
    level: "kelurahan",
    patterns: [/\bcempaka\s+putih\b/gi],
  },
  {
    kaswil: 6,
    label: "Pondok Ranji (Ciputat Timur)",
    level: "kelurahan",
    patterns: [/\bpondok\s+ranji\b/gi],
  },
  {
    kaswil: 6,
    label: "Pondok Pucung (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bpondok\s+pucung\b/gi],
  },
  {
    kaswil: 6,
    label: "Pondok Karya (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bpondok\s+karya\b/gi],
  },
  {
    kaswil: 6,
    label: "Kel. Setu (Setu)",
    level: "kelurahan",
    parentGroup: "setu",
    patterns: [/\b(?:kelurahan|kel\.?)\s+setu\b/gi],
  },
  // Specific multi-word kecamatans MUST run before Serpong / Ciputat
  {
    kaswil: 5,
    label: "Kec. Serpong Utara",
    level: "kecamatan",
    patterns: [/\bserpong\s+utara\b/gi],
  },
  {
    kaswil: 6,
    label: "Kec. Ciputat Timur",
    level: "kecamatan",
    patterns: [/\bciputat\s+timur\b/gi],
  },
  // Single-word kelurahan
  {
    kaswil: 1,
    label: "Buaran (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\bbuaran\b/gi],
  },
  {
    kaswil: 1,
    label: "Ciater (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\bciater\b/gi],
  },
  {
    kaswil: 1,
    label: "Cilenggang (Serpong)",
    level: "kelurahan",
    parentGroup: "serpong",
    patterns: [/\bcilenggang\b/gi],
  },
  {
    kaswil: 2,
    label: "Parigi (Pondok Aren)",
    level: "kelurahan",
    parentGroup: "pondok_aren",
    patterns: [/\bparigi\b/gi],
  },
  {
    kaswil: 3,
    label: "Kedaung (Pamulang)",
    level: "kelurahan",
    parentGroup: "pamulang",
    patterns: [/\bkedaung\b/gi],
  },
  {
    kaswil: 3,
    label: "Babakan (Setu)",
    level: "kelurahan",
    parentGroup: "setu",
    patterns: [/\bbabakan\b/gi],
  },
  {
    kaswil: 4,
    label: "Cipayung (Ciputat)",
    level: "kelurahan",
    parentGroup: "ciputat",
    patterns: [/\bcipayung\b/gi],
  },
  {
    kaswil: 4,
    label: "Jombang (Ciputat)",
    level: "kelurahan",
    parentGroup: "ciputat",
    patterns: [/\bjombang\b/gi],
  },
  {
    kaswil: 4,
    label: "Sarua (Ciputat)",
    level: "kelurahan",
    parentGroup: "ciputat",
    patterns: [/\bs[ae]rua\b/gi],
  },
  {
    kaswil: 4,
    label: "Kademangan (Setu)",
    level: "kelurahan",
    parentGroup: "setu",
    patterns: [/\bkademangan\b/gi],
  },
  {
    kaswil: 5,
    label: "Jalupang / Jelupang (Serpong Utara)",
    level: "kelurahan",
    patterns: [/\bj[ae]lupang\b/gi],
  },
  {
    kaswil: 5,
    label: "Pakulonan (Serpong Utara)",
    level: "kelurahan",
    patterns: [/\bpakulonan\b/gi],
  },
  {
    kaswil: 5,
    label: "Kranggan (Setu)",
    level: "kelurahan",
    parentGroup: "setu",
    patterns: [/\bkranggan\b/gi],
  },
  {
    kaswil: 6,
    label: "Cireundeu (Ciputat Timur)",
    level: "kelurahan",
    patterns: [/\bcireu?ndeu\b/gi],
  },
  {
    kaswil: 6,
    label: "Pisangan (Ciputat Timur)",
    level: "kelurahan",
    patterns: [/\bpisangan\b/gi],
  },
  {
    kaswil: 6,
    label: "Rengas (Ciputat Timur)",
    level: "kelurahan",
    patterns: [/\brengas\b/gi],
  },
  {
    kaswil: 6,
    label: "Rempoa (Ciputat Timur)",
    level: "kelurahan",
    patterns: [/\brempoa\b/gi],
  },
  // Verified Tangsel landmarks
  {
    kaswil: 6,
    label: "Situ Rompong (Cempaka Putih / Ciputat Timur)",
    level: "landmark",
    patterns: [/\bsitu\s+rompong\b/gi],
  },
  {
    kaswil: 6,
    label: "Situ Gintung (Cireundeu / Ciputat Timur)",
    level: "landmark",
    patterns: [/\bsitu\s+gintung\b/gi],
  },
  {
    kaswil: 2,
    label: "Bintaro Xchange (Pondok Jaya / Pondok Aren)",
    level: "landmark",
    patterns: [/\bbintaro(?:\s+jaya)?\s+xchange\b/gi, /\bbxc\b/gi],
  },
  {
    kaswil: 5,
    label: "Alam Sutera (Pakulonan / Serpong Utara)",
    level: "landmark",
    patterns: [/\balam\s+sutera\b/gi],
  },
  {
    kaswil: 2,
    label: "Kawasan Puspiptek (Muncul / Setu)",
    level: "landmark",
    parentGroup: "setu",
    patterns: [/\bpuspiptek\b/gi],
  },
];

function consumePatternMatches(text: string, patterns: RegExp[]): { matched: boolean; remaining: string } {
  let matched = false;
  let working = text;
  for (const rawRegex of patterns) {
    const regex = new RegExp(rawRegex.source, rawRegex.flags.includes("g") ? rawRegex.flags : `${rawRegex.flags}g`);
    if (regex.test(working)) {
      matched = true;
      working = working.replace(regex, " ");
    }
  }
  return { matched, remaining: working };
}

/**
 * Classifies a news item into Tangsel Kaswil 1-6 based on the structural
 * kecamatan/kelurahan mapping. Longer multi-word names and specific kelurahan
 * take precedence over parent kecamatan names so split kecamatans (Setu,
 * Pondok Aren, Pamulang) are routed accurately without false overlap.
 */
export function classifyNewsKaswil(
  item: Pick<NewsItem, "title" | "summary" | "kaswilOverride" | "aiKaswil">
): KaswilClassificationResult {
  const override = normalizeKaswilOverride(item.kaswilOverride);
  if (override === "umum") {
    return {
      kaswils: [],
      isGeneralCity: true,
      badgeLabel: "Umum / Kota Tangsel",
      matchedLocations: [],
      isManualOverride: true,
    };
  }
  if (override) {
    const num = Number(override) as KaswilNumber;
    const def = KASWIL_DEFINITIONS.find((d) => d.id === num);
    return {
      kaswils: [num],
      isGeneralCity: false,
      badgeLabel: `Kaswil ${num}`,
      matchedLocations: [
        {
          kaswil: num,
          label: `Penetapan manual (${def?.shortLabel || `Kaswil ${num}`})`,
          level: "kecamatan",
        },
      ],
      isManualOverride: true,
    };
  }

  const combinedRaw = `${item.title || ""} ${item.summary || ""}`;
  // Strip Kantah/Kejari Tangsel office street address so demos *outside* the office
  // about another Tangsel territory (e.g. Situ Rompong) aren't misattributed to Serpong.
  let working = combinedRaw
    .replace(/\b(?:jalan|jl\.?)\s+letnan\s+sutopo(?:\s*,?\s*serpong)?\b/gi, " ")
    .replace(/\bkantor\s+(?:bpn|pertanahan|kejari)[^.,;]{0,30}\bserpong\b/gi, " ");

  const matches: KaswilMatch[] = [];
  const matchedGroups = new Set<string>();

  for (const rule of SPECIFIC_LOCATION_RULES) {
    const { matched, remaining } = consumePatternMatches(working, rule.patterns);
    if (matched) {
      working = remaining;
      matches.push({ kaswil: rule.kaswil, label: rule.label, level: rule.level });
      if (rule.parentGroup) matchedGroups.add(rule.parentGroup);
    }
  }

  let ambiguousNote: string | undefined;

  // Parent kecamatan fallback rules
  // 1. Kec. Serpong (all in Kaswil 1)
  if (!matchedGroups.has("serpong") && /\bserpong\b/i.test(working)) {
    matches.push({ kaswil: 1, label: "Kec. Serpong", level: "kecamatan" });
  }

  // 2. Kec. Ciputat (all in Kaswil 4), suppressing shorthand "di Ciputat" when Kaswil 6 Ciputat Timur/Situ Rompong already matched
  const hasCiputatTimurLandmark = matches.some((m) => m.kaswil === 6 && /ciputat timur|situ/i.test(m.label));
  if (!matchedGroups.has("ciputat") && !hasCiputatTimurLandmark && /\bciputat\b/i.test(working)) {
    matches.push({ kaswil: 4, label: "Kec. Ciputat", level: "kecamatan" });
  }

  // 3. Kec. Pondok Aren (majority Kaswil 2; Pondok Pucung & Karya are Kaswil 6)
  if (!matchedGroups.has("pondok_aren") && /\bpondok\s+aren\b/i.test(working)) {
    matches.push({
      kaswil: 2,
      label: "Kec. Pondok Aren",
      level: "kecamatan",
    });
    ambiguousNote = "Menyebut Kec. Pondok Aren umum (Kel. Pondok Pucung & Karya masuk Kaswil 6).";
  }

  // 4. Kec. Pamulang (majority Kaswil 3; Pondok Cabe Udik & Ilir are Kaswil 5)
  if (!matchedGroups.has("pamulang") && /\bpamulang\b/i.test(working)) {
    matches.push({
      kaswil: 3,
      label: "Kec. Pamulang",
      level: "kecamatan",
    });
    ambiguousNote = ambiguousNote
      ? `${ambiguousNote} Menyebut Kec. Pamulang umum.`
      : "Menyebut Kec. Pamulang umum (Kel. Pondok Cabe Udik & Ilir masuk Kaswil 5).";
  }

  // 5. Bare Setu (split across all 6 Kaswil unless a Setu kelurahan was already matched)
  if (!matchedGroups.has("setu") && /\bsetu\b/i.test(working)) {
    const setuNote = "Menyebut Kec. Setu tanpa rincian kelurahan (Kec. Setu terbagi ke Kaswil 1–6).";
    ambiguousNote = ambiguousNote ? `${ambiguousNote} ${setuNote}` : setuNote;
  }

  const hasExactRuleMatch = matches.some(
    (m) => m.level === "kelurahan" || m.level === "landmark"
  );
  const aiKaswil = normalizeKaswilOverride(item.aiKaswil);
  if (
    aiKaswil &&
    aiKaswil !== "umum" &&
    (!hasExactRuleMatch && (matches.length === 0 || Boolean(ambiguousNote)))
  ) {
    const num = Number(aiKaswil) as KaswilNumber;
    const def = KASWIL_DEFINITIONS.find((d) => d.id === num);
    return {
      kaswils: [num],
      isGeneralCity: false,
      badgeLabel: `Kaswil ${num}`,
      matchedLocations: [
        {
          kaswil: num,
          label: `Deteksi AI (${def?.shortLabel || `Kaswil ${num}`})`,
          level: "kelurahan",
        },
      ],
      isAiAssigned: true,
    };
  }

  const kaswils = Array.from(new Set(matches.map((m) => m.kaswil))).sort(
    (a, b) => a - b
  ) as KaswilNumber[];

  const isGeneralCity = kaswils.length === 0;
  const badgeLabel = isGeneralCity
    ? "Umum / Kota Tangsel"
    : kaswils.map((k) => `Kaswil ${k}`).join(", ");

  return {
    kaswils,
    isGeneralCity,
    badgeLabel,
    matchedLocations: matches,
    ambiguousNote,
  };
}

export function matchesKaswilFilter(
  classification: KaswilClassificationResult,
  filter: KaswilFilterValue
): boolean {
  if (filter === "all") return true;
  if (filter === "umum") return classification.isGeneralCity;
  const num = Number(filter) as KaswilNumber;
  return classification.kaswils.includes(num);
}

/**
 * Resolves the unified dropdown value so auto/AI-detected single Kaswil items
 * select the exact Kaswil 1-6 or "umum" option instead of a separate "(Otomatis)" option.
 */
export function resolveSelectedKaswilValue(
  item: Pick<NewsItem, "kaswilOverride">,
  classification: KaswilClassificationResult
): KaswilOverrideValue | "auto" {
  const override = normalizeKaswilOverride(item.kaswilOverride);
  if (override) return override;
  if (classification.isGeneralCity) return "umum";
  if (classification.kaswils.length === 1) {
    return String(classification.kaswils[0]) as KaswilOverrideValue;
  }
  return "auto";
}
