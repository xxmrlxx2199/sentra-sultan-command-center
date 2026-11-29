import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { NextRequest } from "next/server";

import {
  authorizeApiRequest,
  signSessionToken,
  verifySameOrigin,
  verifySessionToken,
} from "../src/lib/auth.ts";
import {
  isPrivateOrReservedIp,
  resolveInsideDir,
  sanitizeStorageCode,
  sanitizeStorageFilename,
  validateExternalPublicUrl,
} from "../src/lib/net-security.ts";
import {
  sanitizeCsvCell,
  sanitizeExternalHttpUrl,
  sanitizeInternalRedirect,
  sanitizeSocialMediaAssetUrl,
} from "../src/lib/url-safety.ts";
import {
  classifyArticleSentiment,
  sanitizeNewsFeedItem,
} from "../src/lib/news-classification.ts";

test("auth session signing, verification, and RBAC authorization", async () => {
  const secret = "test-session-secret-minimum-32-chars!!";
  process.env.AUTH_SESSION_SECRET = secret;
  process.env.COMMAND_CENTER_ADMIN_PASSWORD = "AdminPassword123";
  process.env.REPOST_API_TOKEN = "repost-bearer-secret-token-2026";
  delete process.env.TRUST_PROXY_HEADERS;
  delete process.env.VERCEL;

  const token = await signSessionToken("operator", secret, {
    name: "Budi",
    email: "budi@kantah.go.id",
  });
  const verified = await verifySessionToken(token, secret);
  assert.equal(verified?.role, "operator");
  assert.equal(verified?.name, "Budi");

  assert.equal(await verifySessionToken(`${token}x`, secret), null);
  assert.equal(await verifySessionToken(token, "wrong-secret-minimum-16-chars"), null);

  // RBAC: operator rejected on admin-only mutation; accepted on operator mutation
  const reqAdminOnly = new NextRequest("http://localhost:3000/api/auth/accounts", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      cookie: `cc_session=${token}`,
    },
  });
  const deniedAdmin = await authorizeApiRequest(reqAdminOnly, {
    allowedRoles: ["admin"],
  });
  assert.equal(deniedAdmin.ok, false);
  if (!deniedAdmin.ok) assert.equal(deniedAdmin.response.status, 403);

  const allowedOp = await authorizeApiRequest(reqAdminOnly, {
    allowedRoles: ["admin", "operator"],
  });
  assert.equal(allowedOp.ok, true);
  if (allowedOp.ok) assert.equal(allowedOp.role, "operator");

  // CSRF / Origin mismatch rejected on cookie mutation
  const crossOriginReq = new NextRequest("http://localhost:3000/api/news", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: "https://evil.example",
      cookie: `cc_session=${token}`,
    },
  });
  assert.equal(verifySameOrigin(crossOriginReq), false);
  const deniedCsrf = await authorizeApiRequest(crossOriginReq, {
    allowedRoles: ["admin", "operator"],
  });
  assert.equal(deniedCsrf.ok, false);
  if (!deniedCsrf.ok) assert.equal(deniedCsrf.response.status, 403);

  // Bearer API token grants token-authenticated admin access
  const bearerReq = new NextRequest("http://localhost:3000/api/repost", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.REPOST_API_TOKEN}`,
    },
  });
  const tokenAuth = await authorizeApiRequest(bearerReq, {
    allowedRoles: ["admin"],
    bearerTokenEnvNames: ["REPOST_API_TOKEN"],
  });
  assert.equal(tokenAuth.ok, true);
  if (tokenAuth.ok) assert.equal(tokenAuth.authType, "token");

  delete process.env.REPOST_API_TOKEN;
});

test("SSRF and URL guards block internal IPs, traversal, and unsafe protocols", async () => {
  assert.equal(isPrivateOrReservedIp("127.0.0.1"), true);
  assert.equal(isPrivateOrReservedIp("10.10.1.5"), true);
  assert.equal(isPrivateOrReservedIp("172.16.0.1"), true);
  assert.equal(isPrivateOrReservedIp("192.168.1.25"), true);
  assert.equal(isPrivateOrReservedIp("169.254.169.254"), true);
  assert.equal(isPrivateOrReservedIp("100.64.0.5"), true);
  assert.equal(isPrivateOrReservedIp("::1"), true);
  assert.equal(isPrivateOrReservedIp("::ffff:127.0.0.1"), true);
  assert.equal(isPrivateOrReservedIp("8.8.8.8"), false);

  await assert.rejects(() => validateExternalPublicUrl("http://localhost/admin"), /SSRF/);
  await assert.rejects(() => validateExternalPublicUrl("http://169.254.169.254/latest"), /SSRF/);
  await assert.rejects(() => validateExternalPublicUrl("https://nas.local/api"), /SSRF/);
  await assert.rejects(() => validateExternalPublicUrl("https://example.com:8443/feed"), /Port URL/);
  await assert.rejects(() => validateExternalPublicUrl("https://user:pass@example.com/"), /berkredensial/);
  await assert.rejects(() => validateExternalPublicUrl("ftp://example.com/file"), /HTTP\/HTTPS/);

  assert.equal(sanitizeExternalHttpUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeExternalHttpUrl("https://user:pass@tangselpos.id/berita"), null);
  assert.equal(sanitizeExternalHttpUrl("https://tangselpos.id/berita-1"), "https://tangselpos.id/berita-1");

  assert.equal(sanitizeInternalRedirect("//evil.com"), "/");
  assert.equal(sanitizeInternalRedirect("/\\evil.com"), "/");
  assert.equal(sanitizeInternalRedirect("/portal?tab=active"), "/portal?tab=active");

  assert.equal(sanitizeSocialMediaAssetUrl("/api/instagram?thumb=ABC_123"), "/api/instagram?thumb=ABC_123");
  assert.equal(sanitizeSocialMediaAssetUrl("/api/instagram?thumb=../etc/passwd"), null);

  assert.equal(sanitizeStorageCode("../bad"), null);
  assert.equal(sanitizeStorageCode("__proto__"), null);
  assert.equal(sanitizeStorageCode("DR123_abc"), "DR123_abc");
  assert.equal(sanitizeStorageFilename("../../secret.jpg", [".jpg"]), null);
  assert.equal(sanitizeStorageFilename("thumb_01.jpg", [".jpg", ".png"]), "thumb_01.jpg");

  const base = path.resolve("/tmp/repost-root");
  assert.equal(resolveInsideDir(base, "..", "etc", "passwd"), null);
  assert.equal(resolveInsideDir(base, "sub", "item.mp4"), path.join(base, "sub", "item.mp4"));
});

test("CSV sanitizer neutralizes spreadsheet formula injection", () => {
  assert.equal(sanitizeCsvCell('=CMD("calc")'), `"'=CMD(""calc"")"`);
  assert.equal(sanitizeCsvCell("+1+1"), `"'+1+1"`);
  assert.equal(sanitizeCsvCell("-2*3"), `"'-2*3"`);
  assert.equal(sanitizeCsvCell("@SUM(A1:A2)"), `"'@SUM(A1:A2)"`);
  assert.equal(sanitizeCsvCell("  =HYPERLINK()"), `"'  =HYPERLINK()"`);
  assert.equal(sanitizeCsvCell("\t=1+1"), `"'\t=1+1"`);
  assert.equal(sanitizeCsvCell("Berita \"Tangsel\"\0"), `"Berita ""Tangsel"""`);
});

test("news classification handles Tangsel scope, positive mitigations, and title-first incidents", () => {
  const mitigation = classifyArticleSentiment(
    "Kantah Tangsel Komitmen Wujudkan Layanan Bebas Pungli dan Anti Calo",
    "Workshop integritas anti korupsi digelar bersama jajaran."
  );
  assert.equal(mitigation.sentiment, "positif");
  assert.equal(mitigation.severity, "none");

  const crisis = classifyArticleSentiment(
    "Warga Geruduk BPN Tangsel Protes Sengketa Lahan Situ Rompong",
    "Aksi unjuk rasa menuntut kepastian hak atas tanah."
  );
  assert.equal(crisis.sentiment, "negatif");
  assert.equal(crisis.severity, "tinggi");
  assert.ok(crisis.followUpNote?.includes("ATENSI KRITIS"));

  // Out-of-scope crawled news filtered out, while Tangsel article passes sanitization
  const outOfScope = sanitizeNewsFeedItem({
    id: "crawled-depok",
    title: "BPN Kota Depok Sosialisasi Sertifikat Elektronik",
    summary: "Layanan di kantor pertanahan kota depok",
    sourceName: "Media",
    sourceUrl: "https://example.com/depok",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-11-29 08:00",
    detectedAt: "2026-11-29 08:30",
    metrics: { likes: 0, shares: 0, comments: 0 },
    status: "active",
  });
  assert.equal(outOfScope, null);

  const inScope = sanitizeNewsFeedItem({
    id: "crawled-tangsel",
    title: "Kantah Tangerang Selatan Serahkan 500 Sertipikat PTSL di Ciputat",
    summary: "Warga Tangsel mengapresiasi pelayanan mandiri.",
    sourceName: "TangselPos",
    sourceUrl: "https://tangselpos.id/berita/ptsl-ciputat",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "sedang",
    publishedAt: "2026-11-29 08:00",
    detectedAt: "2026-11-29 08:30",
    metrics: { likes: 5, shares: 2, comments: 1 },
    status: "active",
  });
  assert.ok(inScope);
  assert.equal(inScope.sentiment, "positif");
  assert.equal(inScope.severity, "none");
  assert.equal(inScope.metrics.likes, 0);
});
