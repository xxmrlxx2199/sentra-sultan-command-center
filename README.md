# SENTRA SULTAN Command Center

Dashboard monitoring media lokal/nasional, analisis sentimen publik, pemantauan kanal media sosial, antrean repost konten, serta audit ulasan Google Maps untuk **Humas Kantor Pertanahan Kota Tangerang Selatan**.

---

## Fitur Utama

- **Portal Pantauan Isu & Sentimen Media (`/portal`):**
  - Agregasi berita dari Google News RSS, DuckDuckGo News, dan daftar portal lokal Tangerang Selatan.
  - **Auto-Usulan Portal Baru** di modal *Manajemen Portal Berita*: domain baru yang muncul dari hasil crawl dicatat otomatis sebagai kandidat (`portal_domain_candidates`) untuk disetujui menjadi **+ Lokal** (`portal_domains`), **+ Nasional** (`portal_national_domains`), atau **Tolak**.
  - Klasifikasi sentimen (`negatif`, `netral`, `positif`) & tingkat keparahan (`tinggi`, `sedang`, `rendah`, ditampilkan jelas sebagai `Sedang` dan `Rendah` pada kartu KPI).
  - Input berita manual, pengelolaan daftar portal lokal (`MAX_CUSTOM_DOMAINS = 100`), tab **Pantauan Aktif** & **Arsip Selesai** dengan aksi **Buka Kembali**, ekspor CSV aman (proteksi formula injection), **Briefing WA**, **Excel (`.xlsx`)**, dan **Cetak PDF** A4.
- **Socmed & Review (`/socmed`), Jalur A (RSS Gratis + 1 API Key Serper.dev):**
  - Tab **Mention Publik**: pemindaian 6 platform publik (`Threads`, `Instagram`, `YouTube`, `Facebook`, `TikTok`, `X`) via **Serper.dev** dengan 4 query terpisah lintas platform + filter waktu `tbs: "qdr:m"`, pengecualian akun resmi Facebook (`@kantah.bpntangsel`, `@kantorpertanahankotatangerangselatan`), cooldown otomatis 12 jam (2× sehari), tombol manual **`Scan`** untuk Admin, badge status **`Aktif`**, pagination `offset` (`Muat Lebih Banyak`), serta statistik agregat SQL dari `/api/mentions`.
  - Tab **Google Review**: sinkronisasi ulasan bintang 1 langsung via Serper `/maps` + `/reviews` (`/api/google-reviews`, `sortBy: "lowestRating"`, cooldown 12 jam) dengan filter tahun, status balasan, dan kategori layanan.
  - Tab **Pantauan Manual**: pelacakan tautan manual + pratinjau oEmbed (`/api/social-other?trackedOnly=1`).
  - Ekspor **Briefing WA**, **Excel (`.xlsx`)**, dan **Cetak PDF** A4 selaras dengan `/portal`.
  - Integrasi token resmi lama (`/api/instagram`, `/api/youtube`, Mirror FB, `/api/repost`) **dinonaktifkan di UI & scheduler** agar perawatan cukup 1 kunci API eksternal (file route lama tetap disimpan di repositori sebagai fallback).
- **Analytic & Pengaturan API (`/analytic`):**
  - Ringkasan intelijen/SNA dari histori mention & berita serta menu **Pengaturan API (Serper & AI)** (Admin) untuk menyimpan kunci Serper.dev dan Gemini AI opsional secara terenkripsi.
  - **Pelacakan Pemakaian Kuota API**: estimasi sisa kredit Serper.dev (`serper_usage_tracker` dengan input kalibrasi saldo resmi) serta pencatatan token/request Gemini (`usageMetadata` di `ai_queue_state`), lengkap dengan tautan langsung ke dashboard resmi penyedia.
- **Antarmuka, Tema & Aksesibilitas:**
  - Sidebar navigasi terpadu (`SENTRA SULTAN` / `COMMAND CENTER KANTAH TANGSEL`) yang selalu tampil di desktop, jam WIB ringkas tanpa terpotong, header bersih, serta ikon & judul tab browser `Sentra Sultan Command Center` (`favicon.ico`, `icon.png`, `apple-icon.png`, `manifest`).
  - Toggle **Mode Gelap / Mode Terang** (`ThemeToggle`, tersimpan di `localStorage` `sscc_theme` dengan inisialisasi inline tanpa kedip/FOUC), rasio kontras teks WCAG AA di kedua tema, dukungan keyboard (`Escape` untuk menutup modal, fokus `:focus-visible`), `prefers-reduced-motion`, dan partikel emblem 3D `/login` yang adaptif di mode terang (`NormalBlending` tinta gelap).
- **Autentikasi & Manajemen Akun (`/login`, `/akun`):**
  - RBAC 3 peran (`admin`, `operator`, `viewer`), hashing password `scrypt`, cookie sesi bertanda tangan `HMAC-SHA256` (masa berlaku 8 jam), serta validasi sesi langsung ke PostgreSQL (`uid` + `sessionVersion`).

---

## Arsitektur & Penyimpanan

| Komponen | Teknologi | Catatan |
| --- | --- | --- |
| Aplikasi Web & API | Next.js 16 (App Router, `output: "standalone"`) | Ringan untuk container Node.js 22 Alpine |
| Scheduler Background | `sentra-sultan-scheduler` (`node scripts/scheduler.mjs`) | Memicu sinkronisasi berita & mention berkala (`48m` RAM) |
| Database Persisten | PostgreSQL 16 (`postgres:16-alpine`) | Tabel `accounts`, `news_items`, `social_mentions`, `portal_domains`, `tracked_social_posts`, `repost_drafts`, `app_kv`, dan `rate_limits` (UNLOGGED) |
| Storage Media Repost | Bind volume / `REPOST_STORAGE_DIR` | Menyimpan file foto/video/thumbnail di luar database |
| Keamanan Runtime | AES-256-GCM + Rate Limiter DB | Token API terenkripsi at-rest (`enc:v1:`); rate limit lintas-instance dengan fallback memory |

---

## Menjalankan Secara Lokal (Development)

1. Siapkan database PostgreSQL lokal atau jalankan service `db` dari Docker Compose.
2. Masuk ke folder aplikasi dan instal dependensi:

   ```bash
   cd web-app
   npm install
   ```

3. Salin [`.env.example`](./.env.example) menjadi `web-app/.env.local` (file `.env*` selain `.env.example` diabaikan Git), lalu isi nilai minimal:

   ```bash
   cp ../.env.example .env.local
   ```

   Pastikan `DATABASE_URL`, `AUTH_SESSION_SECRET`, dan `COMMAND_CENTER_ADMIN_PASSWORD` sudah terisi.

4. Jalankan server pengembangan (di dalam folder `web-app/`):

   ```bash
   npm run dev
   ```

   Buka [http://localhost:3000](http://localhost:3000).

---

## Deploy Docker Compose (Intranet QNAP / Server On-Premise)

File [docker-compose.yml](./docker-compose.yml) menjalankan dua container terpisah (`sentra-sultan-db` berbatas `256m` RAM dan `sentra-sultan-app` berbatas `512m` RAM) dengan volume host persisten `./data/postgres` dan `./data/repost`.

> **Catatan untuk NAS / Server ber-RAM terbatas (mis. QNAP TS-XA73 4 GB RAM):**
> Jangan melakukan `next build` di dalam NAS. Build image Docker dari mesin pengembangan (atau CI), kirim image ke NAS, lalu jalankan dengan Compose.

### 1. Build Image (`linux/amd64`)

```bash
docker buildx build --platform linux/amd64 -t sentra-sultan-app:latest ./web-app --load
docker save sentra-sultan-app:latest | gzip > sentra-sultan-app.tar.gz
```

Salin `sentra-sultan-app.tar.gz`, `docker-compose.yml`, dan `.env` ke folder project di NAS, lalu muat image di NAS:

```bash
docker load < sentra-sultan-app.tar.gz
```

### 2. Siapkan Folder Volume & `.env` di Folder Compose

Siapkan folder data di NAS agar container non-root (`nextjs` UID `1001`) memiliki izin tulis ke folder media repost:

```bash
mkdir -p data/postgres data/repost
chown -R 1001:1001 data/repost
chmod 700 data/postgres
```

Lalu salin `.env.example` menjadi `.env` sejajar dengan `docker-compose.yml` (`cp .env.example .env`, jangan di-commit ke Git, set `chmod 600 .env`). Gunakan karakter alfanumerik/hex untuk `POSTGRES_PASSWORD` (hindari `@`, `:`, `/`, `#`) agar URI `DATABASE_URL` tetap valid:

```env
POSTGRES_DB=sentra_sultan
POSTGRES_USER=sentra
POSTGRES_PASSWORD=isi_password_postgres_kuat
APP_PORT=3000

AUTH_SESSION_SECRET=isi_secret_minimal_32_karakter
TOKEN_ENCRYPTION_KEY=isi_key_enkripsi_token_minimal_32_karakter
COMMAND_CENTER_ADMIN_PASSWORD=isi_password_admin
COMMAND_CENTER_OPERATOR_PASSWORD=
COMMAND_CENTER_VIEWER_PASSWORD=
REGISTRATION_INVITE_CODE=

# Mode 1: Intranet HTTP langsung (default QNAP LAN)
TRUST_PROXY_HEADERS=0
ENABLE_HSTS=0

# Jalur A (1 API Key Utama + RSS Gratis + AI Opsional)
SERPER_API_KEY=
GOOGLE_ALERTS_RSS_URLS=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite

# Integrasi Legacy (Dinonaktifkan di UI & Scheduler, Jalur A)
YOUTUBE_API_KEY=
META_ACCESS_TOKEN=
IG_ACCOUNT_ID=17841401972636003
THREADS_ACCESS_TOKEN=
FB_PAGE_ACCESS_TOKEN=
FB_PAGE_ID=
REPOST_API_TOKEN=
REPOST_ALLOWED_ORIGINS=
```

### 3. Jalankan Stack

```bash
docker compose up -d --no-build
```

Aplikasi dapat diakses lewat `http://<IP-NAS-ANDA>:3000`. Skema tabel database akan dibuat otomatis secara idempoten pada koneksi pertama.

### 4. Backup Harian PostgreSQL (Disarankan)

Untuk mencegah kehilangan data apabila volume utama bermasalah, jadwalkan `pg_dump` harian ke volume/disk terpisah (mis. cron `02:30` waktu server): tulis dump ke file `.sql` sementara dulu, kompres dengan `gzip -9`, verifikasi integritas via `gzip -t`, set izin `chmod 600`, dan atur retensi (mis. 14 hari).

---

## Transisi Intranet HTTP -> Domain HTTPS (Reverse Proxy)

Saat server nantinya dihubungkan ke domain publik dengan HTTPS di balik Nginx, Caddy, Traefik, atau Cloudflare Tunnel:

1. Pastikan reverse proxy mengirim header berikut ke container port `3000`:
   - `Host`
   - `X-Real-IP` / `X-Forwarded-For`
   - `X-Forwarded-Proto: https`
2. Ubah konfigurasi di `.env` tanpa perlu build ulang image:

   ```env
   TRUST_PROXY_HEADERS=1
   ENABLE_HSTS=1
   # Opsional: tutup akses LAN langsung port 3000 jika trafik penuh lewat Cloudflare Tunnel
   # APP_BIND_HOST=127.0.0.1
   ```

3. Restart container aplikasi:

   ```bash
   docker compose up -d app
   ```

Jika menggunakan **Cloudflare Tunnel bawaan** (`sentra-sultan-tunnel`), arahkan *Public Hostname* di Cloudflare Zero Trust ke `http://app:3000`, isi `CLOUDFLARE_TUNNEL_TOKEN` di `.env`, lalu jalankan:

```bash
docker compose --profile tunnel up -d --no-build
```

Saat `TRUST_PROXY_HEADERS=1` dan `ENABLE_HSTS=1` aktif di request HTTPS, cookie `cc_session` otomatis memakai atribut `Secure`, header `Strict-Transport-Security` dikirim dinamis oleh `src/proxy.ts`, dan rate limiter memakai IP klien asli dari header proxy tepercaya. Selama masih memakai HTTP intranet (`ENABLE_HSTS=0`), browser tidak akan dipaksa redirect ke HTTPS.

---

## Variabel Lingkungan (Environment Variables)

| Variabel | Wajib | Default | Fungsi |
| --- | --- | --- | --- |
| `DATABASE_URL` | Ya | - | Connection string PostgreSQL aplikasi |
| `AUTH_SESSION_SECRET` | Ya | - | Secret penandatangan cookie sesi (`>= 16` karakter) |
| `TOKEN_ENCRYPTION_KEY` | Disarankan | fallback `AUTH_SESSION_SECRET` | Key enkripsi AES-256-GCM token API at-rest (`>= 16` karakter) |
| `COMMAND_CENTER_ADMIN_PASSWORD` | Ya | — | Sandi login fallback Administrator (`>= 6` karakter) |
| `COMMAND_CENTER_OPERATOR_PASSWORD` | Tidak | `""` | Sandi login fallback Operator |
| `COMMAND_CENTER_VIEWER_PASSWORD` | Tidak | `""` | Sandi login fallback Viewer |
| `REGISTRATION_INVITE_CODE` | Tidak | `""` | Kode undangan registrasi mandiri (`>= 8` karakter untuk mengaktifkan) |
| `TRUST_PROXY_HEADERS` | Tidak | `0` | Setel `1` hanya jika berada di balik reverse proxy tepercaya |
| `ENABLE_HSTS` | Tidak | `0` | Setel `1` saat memakai HTTPS penuh agar header HSTS aktif |
| `REPOST_STORAGE_DIR` | Tidak | `.storage_repost` | Direktori persisten file media & thumbnail `/api/repost` |
| `SERPER_API_KEY` | Disarankan | `""` | API key **Serper.dev** (fallback jika belum disimpan di UI) untuk Mention Publik 6 platform (4 query, `qdr:m`) & Google Review ★1 (`/api/google-reviews`, cooldown 12 jam) |
| `YOUTUBE_API_KEY` | Legacy (nonaktif) | `""` | Nonaktif di UI & scheduler (Jalur A); file route `/api/youtube` tetap disimpan |
| `META_ACCESS_TOKEN` | Legacy (nonaktif) | `""` | Nonaktif di UI & scheduler (Jalur A); file route `/api/instagram` tetap disimpan |
| `IG_ACCOUNT_ID` | Legacy (nonaktif) | `17841401972636003` | ID akun Instagram target (legacy) |
| `THREADS_ACCESS_TOKEN` | Legacy (nonaktif) | `""` | Nonaktif di UI & scheduler (Jalur A) |
| `FB_PAGE_ACCESS_TOKEN` | Legacy (nonaktif) | `""` | Nonaktif di UI & scheduler (Jalur A) |
| `FB_PAGE_ID` | Legacy (nonaktif) | `""` | ID Facebook Page (legacy) |
| `GOOGLE_ALERTS_RSS_URLS` | Tidak | `""` | URL RSS Google Alerts tambahan (dipisah koma) |
| `REPOST_API_TOKEN` | Tidak | `""` | Bearer token untuk integrasi/ekstensi repost |
| `REPOST_ALLOWED_ORIGINS` | Tidak | `""` | Daftar origin CORS ekstensi repost (dipisah koma) |
| `SCHEDULER_API_TOKEN` | Tidak | `""` | Bearer token untuk worker `sentra-sultan-scheduler` & endpoint `/api/scheduler/sync` (`>= 16` karakter) |
| `GEMINI_API_KEY` | Tidak | `""` | API key Google AI Studio (`AIza...`) untuk antrean penilai sentimen AI |
| `GEMINI_MODEL` | Tidak | `gemini-3.5-flash-lite` | Model Gemini yang dipakai `/api/ai/sentiment` |
| `APP_BIND_HOST` | Tidak | `0.0.0.0` | IP bind host Docker untuk `APP_PORT` (setel `127.0.0.1` bila hanya lewat Tunnel) |
| `CLOUDFLARE_TUNNEL_TOKEN` | Tidak | `""` | Token Cloudflare Zero Trust untuk profil `tunnel` (`sentra-sultan-tunnel`) |
| `PG_POOL_MAX` | Tidak | `10` | Jumlah koneksi maksimum pool PostgreSQL |

---

## Pengujian & Verifikasi

```bash
cd web-app
npm test
npm run lint
npx next typegen && npx tsc --noEmit
npm run build
```
