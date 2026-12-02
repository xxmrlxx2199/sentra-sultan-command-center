import test from "node:test";
import assert from "node:assert/strict";

import { resolveAdaptiveSocmedSyncPolicy } from "../src/lib/socmed-sync-policy.ts";

test("resolveAdaptiveSocmedSyncPolicy adapts browser sync interval to active API tokens", () => {
  const withYouTubeAndMeta = resolveAdaptiveSocmedSyncPolicy({
    youtubeActive: true,
    instagramActive: true,
    threadsActive: true,
    facebookActive: true,
  });
  assert.equal(withYouTubeAndMeta.intervalMs, 15 * 60_000);
  assert.equal(withYouTubeAndMeta.shortLabel, "15m");
  assert.equal(withYouTubeAndMeta.activeTokensLabel, "YouTube + Instagram + Threads + Facebook");

  const withYouTubeOnly = resolveAdaptiveSocmedSyncPolicy({
    youtubeActive: true,
    instagramActive: false,
    threadsActive: false,
    facebookActive: false,
  });
  assert.equal(withYouTubeOnly.intervalMs, 15 * 60_000);
  assert.equal(withYouTubeOnly.shortLabel, "15m");

  const withMetaOnly = resolveAdaptiveSocmedSyncPolicy({
    youtubeActive: false,
    instagramActive: true,
    threadsActive: true,
    facebookActive: false,
  });
  assert.equal(withMetaOnly.intervalMs, 10 * 60_000);
  assert.equal(withMetaOnly.shortLabel, "10m");
  assert.equal(withMetaOnly.activeTokensLabel, "Instagram + Threads");

  const cacheOnly = resolveAdaptiveSocmedSyncPolicy({
    youtubeActive: false,
    instagramActive: false,
    threadsActive: false,
    facebookActive: false,
  });
  assert.equal(cacheOnly.intervalMs, 5 * 60_000);
  assert.equal(cacheOnly.shortLabel, "5m");
  assert.equal(cacheOnly.activeTokensLabel, "Cache DB");
});
