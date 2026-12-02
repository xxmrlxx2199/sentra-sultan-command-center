export interface SocmedActiveTokensInput {
  youtubeActive: boolean;
  instagramActive: boolean;
  threadsActive: boolean;
  facebookActive: boolean;
}

export interface AdaptiveSocmedSyncPolicy {
  intervalMs: number;
  shortLabel: string;
  activeTokensLabel: string;
  tooltip: string;
}

/**
 * Computes safe browser auto-sync interval from active upstream API tokens so
 * polling stays within YouTube's daily search.list/unit budgets and Meta hourly limits.
 */
export function resolveAdaptiveSocmedSyncPolicy(
  input: SocmedActiveTokensInput
): AdaptiveSocmedSyncPolicy {
  const activeNames: string[] = [];
  if (input.youtubeActive) activeNames.push("YouTube");
  if (input.instagramActive) activeNames.push("Instagram");
  if (input.threadsActive) activeNames.push("Threads");
  if (input.facebookActive) activeNames.push("Facebook");

  const activeTokensLabel = activeNames.length > 0 ? activeNames.join(" + ") : "Cache DB";

  if (input.youtubeActive) {
    return {
      intervalMs: 15 * 60_000,
      shortLabel: "15m",
      activeTokensLabel,
      tooltip: `Auto-Sync adaptif setiap 15m (${activeTokensLabel}) — hemat kuota YouTube 100 search/hari & Meta per jam; Serper tetap dijadwalkan server 4j.`,
    };
  }

  if (input.instagramActive || input.threadsActive || input.facebookActive) {
    return {
      intervalMs: 10 * 60_000,
      shortLabel: "10m",
      activeTokensLabel,
      tooltip: `Auto-Sync adaptif setiap 10m (${activeTokensLabel}) — menjaga batas Meta API per jam; Serper tetap dijadwalkan server 4j.`,
    };
  }

  return {
    intervalMs: 5 * 60_000,
    shortLabel: "5m",
    activeTokensLabel,
    tooltip: "Auto-Sync ringan setiap 5m dari cache & database lokal (0 kuota API eksternal).",
  };
}
