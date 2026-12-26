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
import {
  buildCrawledNewsId,
  decodeFeedLink,
  dedupeAndSortNewsItems,
} from "../src/lib/crawl-helpers.ts";
import { getRepostCorsHeaders } from "../src/lib/repost-cors.ts";
import {
  classifyNewsKaswil,
  KASWIL_DEFINITIONS,
  matchesKaswilFilter,
} from "../src/lib/kaswil-classification.ts";
import { extractLeadArticleText } from "../src/lib/article-location-enrichment.ts";
import {
  buildPortalReportSummary,
  generatePortalExcelBytes,
  generateSocmedExcelBytes,
} from "../src/lib/portal-report-export.ts";
import { proxy } from "../src/proxy.ts";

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

  // New keywords: SULTANTARU, BXC, residu PTSL, tunggakan, tergugat, tidak selesai, unjuk rasa, Kepala Seksi
  const newPositiveMitigation = classifyArticleSentiment(
    "Kantah Tangsel Zero Tunggakan dan Tuntaskan Residu PTSL Lewat SULTANTARU",
    "Layanan pemohon langsung di sekitar BXC berjalan lancar."
  );
  assert.equal(newPositiveMitigation.sentiment, "positif");
  assert.equal(newPositiveMitigation.severity, "none");

  const newNegativeIssue = classifyArticleSentiment(
    "Warga Gelar Unjuk Rasa Soal Tunggakan Berkas dan Residu PTSL di Dekat BXC",
    "Kepala Seksi Pengendalian dan Penanganan Sengketa turut menjadi tergugat karena berkas tidak selesai."
  );
  assert.equal(newNegativeIssue.sentiment, "negatif");
  assert.equal(newNegativeIssue.severity, "tinggi");

  const bxcInScope = sanitizeNewsFeedItem({
    id: "crawled-bxc",
    title: "Kepala Seksi Survei dan Pemetaan Tinjau Pengukuran Lahan Dekat BXC",
    summary: "Pengukuran bidang tanah berjalan tertib.",
    sourceName: "TangselPos",
    sourceUrl: "https://tangselpos.id/berita/bxc-ukur",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "netral",
    severity: "none",
    publishedAt: "2026-11-29 09:00",
    detectedAt: "2026-11-29 09:10",
    metrics: { likes: 0, shares: 0, comments: 0 },
    status: "active",
  });
  assert.ok(bxcInScope);

  const mafiaAward = classifyArticleSentiment(
    "Ungkap Kasus Mafia Tanah, Kapolres Tangsel Diganjar Penghargaan ATR/BPN - tangselpos.id",
    "Ungkap Kasus Mafia Tanah, Kapolres Tangsel Diganjar Penghargaan ATR/BPN tangselpos.id"
  );
  assert.equal(mafiaAward.sentiment, "positif");
  assert.equal(mafiaAward.severity, "none");

  const sanitizedAward = sanitizeNewsFeedItem({
    id: "crawled-T8kCFUiSo1qs81pIpjNiAgCX",
    title: "Ungkap Kasus Mafia Tanah, Kapolres Tangsel Diganjar Penghargaan ATR/BPN - tangselpos.id",
    summary: "Ungkap Kasus Mafia Tanah, Kapolres Tangsel Diganjar Penghargaan ATR/BPN tangselpos.id",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/ungkap-mafia-tanah",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-12-01 07:33",
    detectedAt: "2026-12-01 07:33",
    metrics: { likes: 0, shares: 0, comments: 0 },
    status: "active",
    followUpNote: "Atensi Utama Pimpinan",
  });
  assert.ok(sanitizedAward);
  assert.equal(sanitizedAward.sentiment, "positif");
  assert.equal(sanitizedAward.severity, "none");
  assert.equal(sanitizedAward.followUpNote, undefined);

  const realMafiaReport = classifyArticleSentiment(
    "Dugaan Maladministrasi BPN Tangerang Selatan Hingga Mafia Tanah Dilaporkan Ketua Forum UMKM"
  );
  assert.equal(realMafiaReport.sentiment, "negatif");
  assert.equal(realMafiaReport.severity, "tinggi");

  // Minimum publishedAt date boundary (>= 2026-01-01)
  const pre2026 = sanitizeNewsFeedItem({
    id: "crawled-old-2025",
    title: "Berita Lama Akhir 2025 BPN Tangsel",
    summary: "Ringkasan berita 2025.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/old-2025",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2025-12-31 23:59",
    detectedAt: "2025-12-31 23:59",
    metrics: { likes: 0, shares: 0, comments: 0 },
    status: "active",
  });
  assert.equal(pre2026, null);

  const valid2026 = sanitizeNewsFeedItem({
    id: "crawled-new-2026",
    title: "Berita Awal Tahun 2026 Kantah Tangsel",
    summary: "Ringkasan berita 2026.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/new-2026",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-01-01 00:00",
    detectedAt: "2026-01-01 00:00",
    metrics: { likes: 0, shares: 0, comments: 0 },
    status: "active",
  });
  assert.ok(valid2026);
});

test("crawler helpers prevent same-domain ID collisions, unwrap Bing links, and sort after dedupe", () => {
  // Same domain >18 chars prefix must yield distinct IDs
  const idA = buildCrawledNewsId(
    "https://kabartangsel.com/perkuat-transparansi-dan-pencegahan-korupsi-kpk/",
    "Perkuat Transparansi KPK Dorong Replikasi SISGITA"
  );
  const idB = buildCrawledNewsId(
    "https://kabartangsel.com/benyamin-davnie-lepas-ribuan-peserta-jawara-run-2024/",
    "Benyamin Davnie Lepas Ribuan Peserta Jawara Run 2024"
  );
  assert.ok(idA.startsWith("crawled-"));
  assert.ok(idB.startsWith("crawled-"));
  assert.notEqual(idA, idB);

  // Trailing slash normalization should stay deterministic
  assert.equal(
    idA,
    buildCrawledNewsId(
      "https://kabartangsel.com/perkuat-transparansi-dan-pencegahan-korupsi-kpk",
      "Perkuat Transparansi KPK Dorong Replikasi SISGITA"
    )
  );

  // Bing News link containing &amp; must be HTML-decoded before extracting embedded url=
  const rawBingLink =
    "http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;aid=&amp;tid=6b0bac8e1c5443769abc95f624886049&amp;url=https%3a%2f%2fwww.msn.com%2fid-id%2fberita%2fother%2fmenanti-kepastian-di-loket%2far-AA2hHSUx&amp;c=993317&amp;mkt=en-id";
  assert.equal(
    decodeFeedLink(rawBingLink),
    "https://www.msn.com/id-id/berita/other/menanti-kepastian-di-loket/ar-AA2hHSUx"
  );

  // Non-aggregator URLs keep their ?url= param intact while still decoding HTML entities
  assert.equal(
    decodeFeedLink("https://tangselpos.id/detail?a=1&amp;url=https%3A%2F%2Ffoo.bar"),
    "https://tangselpos.id/detail?a=1&url=https%3A%2F%2Ffoo.bar"
  );

  // Dedupe before sort keeps strict descending publishedAt order
  const makeItem = (id, sourceUrl, publishedAt) => ({
    id,
    title: id,
    summary: id,
    sourceName: "Media",
    sourceUrl,
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt,
    detectedAt: publishedAt,
    metrics: { likes: 0, shares: 0, comments: 0 },
    status: "active",
  });
  const sorted = dedupeAndSortNewsItems([
    makeItem("old-1", "https://tangselpos.id/a", "2026-11-26 17:16"),
    makeItem("dup-early", "https://bantendaily.id/sisgita", "2026-11-26 08:00"),
    makeItem("new-1", "https://kabartangsel.com/b", "2026-11-28 12:29"),
    makeItem("dup-newer", "https://bantendaily.id/sisgita/", "2026-11-27 01:45"),
  ]);
  assert.deepEqual(
    sorted.map((x) => [x.id, x.publishedAt]),
    [
      ["new-1", "2026-11-28 12:29"],
      ["dup-newer", "2026-11-27 01:45"],
      ["old-1", "2026-11-26 17:16"],
    ]
  );
});

test("repost CORS allows pinned extensions, token-gated unpinned extensions without credentials, and rejects web origins", () => {
  const prevOrigins = process.env.REPOST_ALLOWED_ORIGINS;
  const prevToken = process.env.REPOST_API_TOKEN;
  const extOrigin = "chrome-extension://fgfemfhplgjbenmfcpeolcmmkofpefhp";
  const otherExtOrigin = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

  try {
    process.env.REPOST_API_TOKEN = "repost-bearer-secret-token-2026";
    delete process.env.REPOST_ALLOWED_ORIGINS;

    // 1. Unpinned valid extension WITH X-Repost-Token is allowed without credentials
    const extWithToken = getRepostCorsHeaders(
      new NextRequest("https://sscc.pantaukantahtangsel.web.id/api/repost", {
        method: "POST",
        headers: {
          origin: extOrigin,
          "x-repost-token": "repost-bearer-secret-token-2026",
        },
      })
    );
    assert.equal(extWithToken.originAllowed, true);
    assert.equal(extWithToken.headers["Access-Control-Allow-Origin"], extOrigin);
    assert.equal(extWithToken.headers["Access-Control-Allow-Credentials"], undefined);

    // 2. Unpinned extension OPTIONS preflight requesting X-Repost-Token is allowed
    const extPreflight = getRepostCorsHeaders(
      new NextRequest("https://sscc.pantaukantahtangsel.web.id/api/repost", {
        method: "OPTIONS",
        headers: {
          origin: extOrigin,
          "access-control-request-headers": "content-type, x-repost-token",
        },
      })
    );
    assert.equal(extPreflight.originAllowed, true);
    assert.equal(extPreflight.headers["Access-Control-Allow-Origin"], extOrigin);

    // 3. Unpinned extension WITHOUT token headers is rejected
    const extWithoutToken = getRepostCorsHeaders(
      new NextRequest("https://sscc.pantaukantahtangsel.web.id/api/repost", {
        method: "POST",
        headers: { origin: extOrigin },
      })
    );
    assert.equal(extWithoutToken.originAllowed, false);

    // 4. Web origins are always rejected even with token headers
    const evilWeb = getRepostCorsHeaders(
      new NextRequest("https://sscc.pantaukantahtangsel.web.id/api/repost", {
        method: "POST",
        headers: {
          origin: "https://evil.example",
          "x-repost-token": "repost-bearer-secret-token-2026",
        },
      })
    );
    assert.equal(evilWeb.originAllowed, false);

    // 5. When REPOST_ALLOWED_ORIGINS pins an extension ID, only that extension is allowed
    process.env.REPOST_ALLOWED_ORIGINS = extOrigin;
    const pinnedMatch = getRepostCorsHeaders(
      new NextRequest("https://sscc.pantaukantahtangsel.web.id/api/repost", {
        method: "POST",
        headers: { origin: extOrigin },
      })
    );
    assert.equal(pinnedMatch.originAllowed, true);
    assert.equal(pinnedMatch.headers["Access-Control-Allow-Credentials"], "true");

    const unpinnedOther = getRepostCorsHeaders(
      new NextRequest("https://sscc.pantaukantahtangsel.web.id/api/repost", {
        method: "POST",
        headers: {
          origin: otherExtOrigin,
          "x-repost-token": "repost-bearer-secret-token-2026",
        },
      })
    );
    assert.equal(unpinnedOther.originAllowed, false);
  } finally {
    if (prevOrigins === undefined) delete process.env.REPOST_ALLOWED_ORIGINS;
    else process.env.REPOST_ALLOWED_ORIGINS = prevOrigins;
    if (prevToken === undefined) delete process.env.REPOST_API_TOKEN;
    else process.env.REPOST_API_TOKEN = prevToken;
  }
});

test("Kaswil 1-6 territory classification handles split kecamatans, landmarks, and false-positive guards", () => {
  // All 6 Kaswil cover 54 total kelurahan
  const totalKelurahan = KASWIL_DEFINITIONS.reduce((sum, d) => sum + d.kelurahans.length, 0);
  assert.equal(totalKelurahan, 54);

  // Split Setu: Bakti Jaya -> Kaswil 1 ONLY (not Setu ambiguous / not Kaswil 6)
  const baktiJaya = classifyNewsKaswil({
    title: "Dugaan Pungli PBT di Kelurahan Bakti Jaya, BPN Tangsel",
    summary: "Kasus di kelurahan Bakti Jaya, Kecamatan Setu, Kota Tangerang Selatan.",
  });
  assert.deepEqual(baktiJaya.kaswils, [1]);

  // Split Pondok Aren: Pondok Pucung -> Kaswil 6 ONLY (even if Kec. Pondok Aren is written)
  const pondokPucung = classifyNewsKaswil({
    title: "Penyerahan Sertifikat PTSL Kelurahan Pondok Pucung, Kecamatan Pondok Aren",
    summary: "Warga Pondok Pucung menyambut baik pelayanan Kantah Tangsel.",
  });
  assert.deepEqual(pondokPucung.kaswils, [6]);

  // Split Pamulang: Pondok Cabe Udik -> Kaswil 5 ONLY (even if Kec. Pamulang is written)
  const pondokCabe = classifyNewsKaswil({
    title: "Sosialisasi Sengketa Batas di Pondok Cabe Udik, Kec. Pamulang",
    summary: "Warga Pondok Cabe Udik hadir di kantor kelurahan.",
  });
  assert.deepEqual(pondokCabe.kaswils, [5]);

  // Serpong Utara != Serpong -> Kaswil 5 ONLY
  const serpongUtara = classifyNewsKaswil({
    title: "Kemenag Tangsel Terima Sertifikat Tanah Hibah Pemkot untuk Pembangunan KUA Serpong Utara",
    summary: "Hibah lahan di wilayah Serpong Utara.",
  });
  assert.deepEqual(serpongUtara.kaswils, [5]);

  // Situ Rompong + Jl. Letnan Sutopo Serpong + "di Ciputat" shorthand -> Kaswil 6 ONLY
  const situRompongDemo = classifyNewsKaswil({
    title: "Ratusan Warga Situ Rompong Geruduk Kejari dan BPN Tangsel di Ciputat",
    summary: "Massa memadati Jalan Letnan Sutopo Serpong mendesak pembatalan SHGB Situ Rompong Ciputat Timur.",
  });
  assert.deepEqual(situRompongDemo.kaswils, [6]);

  // Verb "muncul" and noun "sawah" must NOT false-match Muncul (Kaswil 2) or Sawah (Kaswil 4)
  const falsePositiveGuard = classifyNewsKaswil({
    title: "Baru Muncul Keluhan Sengketa Lahan Sawah di Tingkat Nasional",
    summary: "Lahan sawah produktif terus dipantau oleh Kantah Tangsel.",
  });
  assert.deepEqual(falsePositiveGuard.kaswils, []);
  assert.equal(falsePositiveGuard.isGeneralCity, true);
  assert.equal(matchesKaswilFilter(falsePositiveGuard, "umum"), true);
  assert.equal(matchesKaswilFilter(falsePositiveGuard, "2"), false);

  // Manual Kaswil override takes precedence over auto detection
  const overridden = classifyNewsKaswil({
    title: "BPN Tangsel Digugat Terkait Sengketa Sertifikat Tanah",
    summary: "Tanpa nama kelurahan di judul.",
    kaswilOverride: "4",
  });
  assert.deepEqual(overridden.kaswils, [4]);
  assert.equal(overridden.badgeLabel, "Kaswil 4");
  assert.equal(overridden.isManualOverride, true);

  // Lead paragraph extractor strips datelines, nav/footer, and "Baca Juga" noise
  const sampleHtml = `
    <html><body>
      <nav><p>Menu Serpong Pamulang Ciputat Pondok Aren</p></nav>
      <p>Ciputat &mdash; Ketua Forum UMKM melaporkan dugaan maladministrasi di Kantor Pertanahan Kota Tangerang Selatan atas berkas di kantor pusat.</p>
      <p>Gugatan diajukan terkait lahan seluas 500 meter persegi di Kelurahan Cipayung, Kecamatan Ciputat, Kota Tangsel.</p>
      <p>Baca Juga: Demo warga Pondok Betung di depan kantor BPN</p>
      <footer><p>Redaksi berkantor di Serpong Tangerang Selatan</p></footer>
    </body></html>
  `;
  const extracted = extractLeadArticleText(sampleHtml);
  assert.equal(extracted.includes("Kelurahan Cipayung, Kecamatan Ciputat"), true);
  assert.equal(extracted.includes("Pondok Betung"), false);
  assert.equal(extracted.includes("Menu Serpong"), false);
});

test("portal report summary & OpenXML Excel builder aggregate sentiments, Kaswil, and clickable links safely", () => {
  const sampleItems = [
    {
      id: "n-1",
      title: "=HYPERLINK(\"http://evil\") Uji Cipayung",
      summary: "Kelurahan Cipayung, Kecamatan Ciputat",
      sourceName: "Bidik Tangsel",
      sourceUrl: "https://bidiktangsel.com/berita-1",
      platform: "Portal Berita",
      mediaScope: "lokal",
      sentiment: "negatif",
      severity: "tinggi",
      publishedAt: "2026-11-10 09:00",
      detectedAt: "2026-11-10 09:05",
      metrics: { likes: 0, shares: 0, comments: 0 },
      status: "active",
    },
    {
      id: "n-2",
      title: "Penghargaan WBBM Kantah Tangsel",
      summary: "Layanan bebas calo.",
      sourceName: "Media Indonesia",
      sourceUrl: "https://mediaindonesia.com/berita-2",
      platform: "Portal Berita",
      mediaScope: "nasional",
      sentiment: "positif",
      severity: "none",
      publishedAt: "2026-11-05 14:00",
      detectedAt: "2026-11-05 14:10",
      metrics: { likes: 10, shares: 2, comments: 1 },
      status: "active",
    },
    {
      id: "n-3",
      title: "Agenda Sosmed Pondok Aren",
      summary: "Kegiatan di Jurangmangu Barat",
      sourceName: "Instagram",
      sourceUrl: "https://instagram.com/p/abc",
      platform: "Instagram",
      mediaScope: "sosmed",
      sentiment: "netral",
      severity: "none",
      publishedAt: "2026-11-01 10:00",
      detectedAt: "2026-11-01 10:05",
      metrics: { likes: 5, shares: 0, comments: 0 },
      status: "active",
    },
  ];

  const summary = buildPortalReportSummary(sampleItems);
  assert.equal(summary.total, 3);
  assert.equal(summary.positif, 1);
  assert.equal(summary.netral, 1);
  assert.equal(summary.negatif, 1);
  assert.equal(summary.negatifTinggi, 1);
  assert.equal(summary.kaswilBreakdown.find((k) => k.key === "4")?.negatif, 1);
  assert.equal(summary.kaswilBreakdown.find((k) => k.key === "2")?.netral, 1);
  assert.equal(summary.kaswilBreakdown.find((k) => k.key === "umum")?.positif, 1);

  const xlsxBytes = generatePortalExcelBytes(sampleItems, {
    periodLabel: "November 2026",
    kaswilLabel: "Semua Wilayah",
    scopeLabel: "Semua Kanal",
    statusLabel: "Pantauan Aktif",
    generatedAtLabel: "1 Desember 2026",
  });
  // Standard ZIP PK\x03\x04 signature
  assert.equal(xlsxBytes[0], 0x50);
  assert.equal(xlsxBytes[1], 0x4b);
  assert.equal(xlsxBytes[2], 0x03);
  assert.equal(xlsxBytes[3], 0x04);

  const decodedText = new TextDecoder().decode(xlsxBytes);
  assert.equal(decodedText.includes("Rekap Sentimen"), true);
  assert.equal(decodedText.includes("https://bidiktangsel.com/berita-1"), true);
  // Leading formula neutralized with single quote (XML-escaped as &apos;)
  assert.equal(decodedText.includes("&apos;=HYPERLINK("), true);
});

test("socmed 3-sheet OpenXML Excel builder includes all sheets, safe URLs, and formula neutralization", () => {
  const xlsxBytes = generateSocmedExcelBytes({
    generatedAtLabel: "26 Desember 2026",
    filterLabel: "Semua Kanal",
    channelRows: [
      {
        channel: "Instagram",
        account: "@kantahtangsel",
        status: "TERHUBUNG",
        audienceOrTotal: 12000,
        commentOrTrackedCount: 5,
        alertCount: 1,
        note: "Live Meta Graph API",
      },
    ],
    feedRows: [
      {
        timestamp: "2026-12-26 10:00",
        platform: "Instagram",
        kind: "Komentar",
        actor: "@warga_tangsel",
        isAlert: true,
        text: '=CMD("calc") Mohon info berkas',
        context: "Post layanan",
        url: "https://www.instagram.com/p/ABC123/",
      },
    ],
    googleReviews: [
      {
        id: "gr-1",
        author: "Pengulas Uji",
        year: 2026,
        rating: 1,
        dateStr: "Desember 2026",
        category: "Antrean & Loket",
        reviewText: "Antrean panjang pagi ini",
        officialReply: "Mohon maaf atas ketidaknyamanan.",
        status: "perlu_tindak_lanjut",
        recommendedAction: "Koordinasi loket",
        reviewUrl: "https://maps.google.com/?q=Kantah+Tangsel",
      },
    ],
  });

  // Standard ZIP PK\x03\x04 signature
  assert.equal(xlsxBytes[0], 0x50);
  assert.equal(xlsxBytes[1], 0x4b);
  assert.equal(xlsxBytes[2], 0x03);
  assert.equal(xlsxBytes[3], 0x04);

  const decodedText = new TextDecoder().decode(xlsxBytes);
  assert.equal(decodedText.includes("Rekap Kanal &amp; Review"), true);
  assert.equal(decodedText.includes("Komentar &amp; Pantauan"), true);
  assert.equal(decodedText.includes("Google Review"), true);
  assert.equal(decodedText.includes("https://www.instagram.com/p/ABC123/"), true);
  assert.equal(decodedText.includes("https://maps.google.com/?q=Kantah+Tangsel"), true);
  assert.equal(decodedText.includes("&apos;=CMD("), true);
});

test("Indonesian social slang and negation rules classify praise, complaints, and negated positives accurately", () => {
  const slangComplaint = classifyArticleSentiment(
    "Lama bet proses balik nama, antri pagi masih lemot min"
  );
  assert.equal(slangComplaint.sentiment, "negatif");

  const praiseSlang = classifyArticleSentiment(
    "Alhamdulillah selesai berkas PTSL, admin gercep dan ramah!"
  );
  assert.equal(praiseSlang.sentiment, "positif");
  assert.equal(praiseSlang.severity, "none");

  const negatedPositive = classifyArticleSentiment(
    "Pelayanan loket tidak cepat dan kurang ramah ke pemohon"
  );
  assert.equal(negatedPositive.sentiment, "negatif");

  const mitigatedSlang = classifyArticleSentiment(
    "Urus sertipikat mandiri ternyata gak ribet dan tanpa antri, sangat membantu"
  );
  assert.equal(mitigatedSlang.sentiment, "positif");
  assert.equal(mitigatedSlang.severity, "none");
});

test("proxy allows public compliance pages without login while guarding protected routes", async () => {
  process.env.AUTH_SESSION_SECRET = "test-session-secret-minimum-32-chars!!";
  process.env.COMMAND_CENTER_ADMIN_PASSWORD = "AdminPassword123";

  for (const publicPath of ["/privacy", "/privacy/", "/data-deletion", "/terms"]) {
    const req = new NextRequest(`https://sscc.pantaukantahtangsel.web.id${publicPath}`);
    const res = await proxy(req);
    assert.equal(res.headers.get("x-middleware-next"), "1", `Expected ${publicPath} to bypass auth`);
    assert.equal(res.headers.get("location"), null);
  }

  const protectedReq = new NextRequest("https://sscc.pantaukantahtangsel.web.id/socmed");
  const protectedRes = await proxy(protectedReq);
  assert.equal(protectedRes.status, 307);
  assert.match(protectedRes.headers.get("location") || "", /\/login\?next=%2Fsocmed$/);
});
