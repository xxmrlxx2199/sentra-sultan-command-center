import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";

import { authorizeApiRequest } from "../src/lib/auth.ts";
import { ensureDbSchema } from "../src/lib/db.ts";
import {
  buildSocialMentionId,
  deleteSocialMentionByExternalId,
  extractMentionTargetHandle,
  getSocialMentionsStats,
  listSocialMentions,
  upsertSocialMentions,
} from "../src/lib/social-mentions-store.ts";

function createMentionsFakePool() {
  const rows = new Map();
  const recordedQueries = [];

  async function runQuery(sql, params = []) {
    const text = String(sql).trim();
    recordedQueries.push({ text, params });

    if (text === "BEGIN" || text === "COMMIT" || text === "ROLLBACK") {
      return { rows: [], rowCount: 0 };
    }
    if (text.includes("CREATE TABLE IF NOT EXISTS")) {
      return { rows: [], rowCount: 0 };
    }
    if (text.startsWith("INSERT INTO social_mentions")) {
      const [
        id,
        platform,
        item_kind,
        external_id,
        parent_external_id,
        author_name,
        author_handle,
        reply_to_handle,
        mentionText,
        url,
        published_at,
        source_type,
        sentiment,
        severity,
        is_alert,
        likes,
        comments,
        shares,
        views,
      ] = params;

      const existing = rows.get(id);
      const now = new Date();
      if (!existing) {
        rows.set(id, {
          id,
          platform,
          item_kind,
          external_id,
          parent_external_id,
          author_name,
          author_handle,
          reply_to_handle,
          text: mentionText,
          url,
          published_at,
          source_type,
          sentiment,
          severity,
          is_alert,
          likes,
          comments,
          shares,
          views,
          kaswil_override: null,
          first_seen_at: now,
          last_synced_at: now,
        });
      } else {
        rows.set(id, {
          ...existing,
          author_name: author_name || existing.author_name,
          author_handle: author_handle || existing.author_handle,
          reply_to_handle: reply_to_handle || existing.reply_to_handle,
          text: mentionText,
          url,
          likes: Math.max(existing.likes, likes),
          comments: Math.max(existing.comments, comments),
          shares: Math.max(existing.shares, shares),
          views: Math.max(existing.views, views),
          last_synced_at: now,
        });
      }
      return { rows: [], rowCount: 1 };
    }
    if (text.startsWith("DELETE FROM social_mentions WHERE id = $1")) {
      const existed = rows.delete(params[0]);
      return { rows: [], rowCount: existed ? 1 : 0 };
    }
    if (text.includes("FROM social_mentions") && text.includes("ORDER BY published_at DESC")) {
      let filtered = Array.from(rows.values());
      const limitMatch = text.match(/LIMIT \$(\d+)/);
      const limit = limitMatch ? Number(params[Number(limitMatch[1]) - 1] || 50) : Number(params[params.length - 1] || 50);
      const offsetMatch = text.match(/OFFSET \$(\d+)/);
      const offset = offsetMatch ? Number(params[Number(offsetMatch[1]) - 1] || 0) : 0;
      if (text.includes("platform = $")) {
        const pIdx = Number(text.match(/platform = \$(\d+)/)[1]) - 1;
        filtered = filtered.filter((r) => r.platform === params[pIdx]);
      }
      if (text.includes("item_kind = $")) {
        const kIdx = Number(text.match(/item_kind = \$(\d+)/)[1]) - 1;
        filtered = filtered.filter((r) => r.item_kind === params[kIdx]);
      }
      if (text.includes("source_type = ANY($")) {
        const sIdx = Number(text.match(/source_type = ANY\(\$(\d+)::text\[\]\)/)[1]) - 1;
        const allowed = new Set(params[sIdx] || []);
        filtered = filtered.filter((r) => allowed.has(r.source_type));
      }
      if (text.includes("plainto_tsquery('indonesian'")) {
        const qIdx = Number(text.match(/plainto_tsquery\('indonesian', \$(\d+)\)/)[1]) - 1;
        const needle = String(params[qIdx] || "").toLowerCase();
        filtered = filtered.filter((r) =>
          `${r.author_handle} ${r.text}`.toLowerCase().includes(needle)
        );
      }
      filtered.sort((a, b) => b.published_at.localeCompare(a.published_at));
      return {
        rows: filtered.slice(offset, offset + limit),
        rowCount: Math.min(limit, Math.max(0, filtered.length - offset)),
      };
    }
    if (text.startsWith("SELECT platform, COUNT(*)::text AS cnt FROM social_mentions")) {
      const counts = new Map();
      for (const r of rows.values()) {
        counts.set(r.platform, (counts.get(r.platform) || 0) + 1);
      }
      return {
        rows: Array.from(counts.entries()).map(([platform, cnt]) => ({
          platform,
          cnt: String(cnt),
        })),
        rowCount: counts.size,
      };
    }
    if (text.startsWith("SELECT item_kind, COUNT(*)::text AS cnt FROM social_mentions")) {
      const counts = new Map();
      for (const r of rows.values()) {
        counts.set(r.item_kind, (counts.get(r.item_kind) || 0) + 1);
      }
      return {
        rows: Array.from(counts.entries()).map(([item_kind, cnt]) => ({
          item_kind,
          cnt: String(cnt),
        })),
        rowCount: counts.size,
      };
    }
    if (text.startsWith("SELECT platform, source_type, is_alert, COUNT(*)::text AS cnt FROM social_mentions")) {
      const grouped = new Map();
      for (const r of rows.values()) {
        const key = `${r.platform}|${r.source_type}|${r.is_alert ? 1 : 0}`;
        const prev = grouped.get(key) || {
          platform: r.platform,
          source_type: r.source_type,
          is_alert: Boolean(r.is_alert),
          cnt: 0,
        };
        prev.cnt += 1;
        grouped.set(key, prev);
      }
      return {
        rows: Array.from(grouped.values()).map((g) => ({ ...g, cnt: String(g.cnt) })),
        rowCount: grouped.size,
      };
    }
    throw new Error(`Unhandled SQL in mentions fake pool: ${text}`);
  }

  return {
    rows,
    recordedQueries,
    async query(sql, params) {
      return runQuery(sql, params);
    },
    async connect() {
      return {
        query: runQuery,
        release() {},
      };
    },
  };
}

test("social-mentions-store builds safe IDs, extracts handles, persists, searches FTS, and deletes", async () => {
  const pool = createMentionsFakePool();
  globalThis.__ccPgPool = pool;
  globalThis.__ccSchemaReady = undefined;
  process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/testdb";

  await ensureDbSchema();
  const schemaQuery = pool.recordedQueries.find((q) =>
    q.text.includes("CREATE TABLE IF NOT EXISTS social_mentions")
  );
  assert.ok(schemaQuery);
  assert.ok(schemaQuery.text.includes("idx_social_mentions_fts"));
  assert.ok(schemaQuery.text.includes("idx_news_items_fts"));

  assert.equal(buildSocialMentionId("youtube", "comment", "Ugx123"), "youtube:comment:Ugx123");
  const longId = buildSocialMentionId("threads", "mention", "x".repeat(90));
  assert.ok(longId.startsWith("threads:mention:"));
  assert.ok(longId.length <= 120);

  assert.equal(extractMentionTargetHandle("@kantahtangsel mohon cek berkas"), "@kantahtangsel");
  assert.equal(extractMentionTargetHandle("Tanpa mention"), "");

  const inserted = await upsertSocialMentions([
    {
      platform: "instagram",
      itemKind: "comment",
      externalId: "c1",
      parentExternalId: "p1",
      authorHandle: "warga_serpong",
      replyToHandle: "@kantahtangsel",
      text: "Layanan PTSL lambat dan antri lama di Tangsel",
      url: "https://www.instagram.com/p/abc/",
      publishedAt: "2026-12-01 10:00 WIB",
      sourceType: "official",
      likes: 4,
    },
    {
      platform: "instagram",
      itemKind: "reply",
      externalId: "r1",
      parentExternalId: "c1",
      authorHandle: "@kantahtangsel",
      replyToHandle: "@warga_serpong",
      text: "@warga_serpong silakan kirim nomor berkas",
      url: "https://www.instagram.com/p/abc/",
      publishedAt: "2026-12-01 10:30 WIB",
      sourceType: "official",
      likes: 2,
    },
    {
      platform: "youtube",
      itemKind: "comment",
      externalId: "unsafe-url",
      text: "Harus ditolak karena URL javascript",
      url: "javascript:alert(1)",
      publishedAt: "2026-12-01 09:00 WIB",
    },
  ]);

  assert.equal(inserted, 2);

  // Re-upsert keeps GREATEST(likes) and preserves existing handle if new one is empty
  await upsertSocialMentions([
    {
      platform: "instagram",
      itemKind: "comment",
      externalId: "c1",
      authorHandle: "",
      text: "Layanan PTSL lambat dan antri lama di Tangsel",
      url: "https://www.instagram.com/p/abc/",
      publishedAt: "2026-12-01 10:00 WIB",
      likes: 1,
    },
  ]);

  const ftsHits = await listSocialMentions({ platform: "instagram", query: "antri" });
  assert.equal(ftsHits.length, 1);
  assert.equal(ftsHits[0].authorHandle, "@warga_serpong");
  assert.equal(ftsHits[0].isAlert, true);
  assert.equal(ftsHits[0].likes, 4);

  const statsBefore = await getSocialMentionsStats();
  assert.equal(statsBefore.total, 2);
  assert.equal(statsBefore.byPlatform.instagram, 2);
  assert.equal(statsBefore.byKind.reply, 1);

  assert.equal(await deleteSocialMentionByExternalId("instagram", "reply", "r1"), true);
  assert.equal((await getSocialMentionsStats()).total, 1);

  await upsertSocialMentions([
    {
      platform: "youtube",
      itemKind: "mention",
      externalId: "yt-pub-1",
      authorHandle: "@warga_pamulang",
      text: "Review layanan BPN Tangsel di YouTube",
      url: "https://www.youtube.com/watch?v=abc123",
      publishedAt: "2026-11-01 08:00 WIB",
      sourceType: "public",
    },
  ]);
  const pubOnly = await listSocialMentions({ sourceTypes: ["public", "manual"] });
  assert.equal(pubOnly.length, 1);
  assert.equal(pubOnly[0].platform, "youtube");
  const officialOnly = await listSocialMentions({ sourceTypes: ["official"] });
  assert.equal(officialOnly.length, 1);
  assert.equal(officialOnly[0].platform, "instagram");

  const page2 = await listSocialMentions({ limit: 1, offset: 1 });
  assert.equal(page2.length, 1);
  assert.equal(page2[0].platform, "youtube");

  const statsAfter = await getSocialMentionsStats();
  assert.equal(statsAfter.bySourceType.public, 1);
  assert.equal(statsAfter.bySourceType.official, 1);
  assert.equal(statsAfter.byPlatformSource.youtube.publicCount, 1);
  assert.equal(statsAfter.byPlatformSource.instagram.officialCount, 1);
  assert.equal(statsAfter.byPlatformSource.instagram.alertPublicCount, 0);
});

test("authorizeApiRequest accepts SCHEDULER_API_TOKEN Bearer and rejects invalid token", async () => {
  process.env.SCHEDULER_API_TOKEN = "sched-token-strong-0123456789abcdef";

  const okReq = new NextRequest("http://127.0.0.1:3000/api/scheduler/sync", {
    method: "POST",
    headers: { authorization: `Bearer ${process.env.SCHEDULER_API_TOKEN}` },
  });
  const okAuth = await authorizeApiRequest(okReq, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  assert.equal(okAuth.ok, true);
  if (okAuth.ok) {
    assert.equal(okAuth.authType, "token");
    assert.equal(okAuth.role, "admin");
  }

  const badReq = new NextRequest("http://127.0.0.1:3000/api/scheduler/sync", {
    method: "POST",
    headers: { authorization: "Bearer wrong-token-0123456789abcdef" },
  });
  const badAuth = await authorizeApiRequest(badReq, {
    allowedRoles: ["admin"],
    requireSameOriginForCookieMutation: true,
    bearerTokenEnvNames: ["SCHEDULER_API_TOKEN"],
  });
  assert.equal(badAuth.ok, false);

  delete process.env.SCHEDULER_API_TOKEN;
});
