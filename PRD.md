# [PRD] Web Command Center Humas Kantah Tangsel

**Dokumen Versi:** 1.0  
**Status:** Active / Implemented  
**Lead Architect:** Agent 1  
**Workspace:** Web Command Center Humas  

---

## 1. Ringkasan Eksekutif & Tujuan Proyek (Executive Summary)
* **Latar Belakang:**  
  <!-- Humas kantah tangsel masih sering kesulitan dalam menemukan berita negatif maupun positif di media massa nasional, lokal, maupun di social media. entah postingan atau pun yang muncul di kolom-kolom komentar. -->
  - Tim Humas Kantor Pertanahan (Kantah) Kota Tangerang Selatan membutuhkan sistem terpusat untuk memantau secara cepat pemberitaan negatif, netral, maupun positif di media massa nasional, media lokal Tangsel/Banten, media sosial resmi/publik, hingga kolom komentar dan ulasan layanan.

* **Tujuan Utama:**  
  <!-- buat web yang bisa menyajikan data berita negatif maupun positif untuk humas kantah tangsel yang tampilan nya mirip seperti command center, friendly user, dan mudah untuk di rekap ke pimpinan -->
  - Menyajikan dashboard pemantauan isu dan sentimen publik bergaya Command Center modern yang ramah pengguna (user-friendly), memprioritaskan isu berdampak tinggi, serta mempermudah rekapitulasi laporan cepat (format WhatsApp, CSV, dan PDF/Cetak) kepada Pimpinan.

* **Target Pengguna (User Persona):**  
  <!-- Tim Humas -->
  - Tim Humas Kantah Kota Tangerang Selatan (Admin Humas, Analis/Operator Pemantauan Media, serta Kepala Kantor/Pimpinan).

---

## 2. Sumber Data & Integrasi (Data Sources)
Tentukan kanal apa saja yang akan dimonitor oleh sistem:
- [x] **Media Sosial:** (Instagram, X-Twitter, TikTok, Facebook, YouTube, Threads)
- [x] **Portal Berita Online:** (Media Nasional, Media Lokal Tangsel/Banten)
- [x] **Kanal Aduan Resmi:** (SP4N LAPOR!, DM Instagram, WhatsApp Hotline, Google review, dll.)
- [x] **Data Internal Kantah:** (File Spreadsheet, Laporan Rutin, Database Khusus)

*Catatan teknis integrasi / metode penarikan data (API / Web Scraping / Input Manual / CSV Upload):*
- **Portal Berita Online:** Integrasi multi-sumber melalui Google News RSS (dengan dekoder URL artikel asli), Direct RSS Portal Lokal Tangsel/Banten, serta pencarian berita/web DuckDuckGo (`/api/crawl`).
- **Media Sosial Resmi & Publik:** Integrasi Meta Graph API untuk Instagram resmi `@kantahtangsel` (`/api/instagram`) dan YouTube Data API v3 untuk kanal resmi serta liputan berita publik (`/api/youtube`).
- **Ulasan & Aduan:** Modul audit ulasan Google Maps Bintang 1 per tahun beserta draf respons resmi (`/google-review`) serta fitur input berita/aduan manual.

---

## 3. Fitur Utama (Core Features)

### 3.1 Dashboard Monitoring (Command Center View)
* **Tampilan Layar Utama:**
  <!-- wajib muncul list berita negatif yang di kategorikan ke 'rendah, sedang, tinggi', berita positif, dan berita netral, berita yang masuk kategori tinggi harus muncul paling atas, setiap berita yang muncul harus disertai jumlah like, share, comment, dan sumber berita, serta ada juga kolom untuk tombol hapus/ selesai -->
  - Menampilkan daftar berita negatif yang dikategorikan ke tingkat keparahan **Rendah, Sedang, dan Tinggi**, serta berita **Positif** dan **Netral**.
  - Berita negatif berkategori **Tinggi** diprioritaskan muncul paling atas (dengan opsi pengurutan Prioritas Tinggi maupun Terbaru).
  - Setiap item berita menampilkan metrik interaksi (**Like, Share, Comment**), **Sumber Berita & Platform**, ringkasan konteks, rekomendasi tindak lanjut Humas, serta tombol aksi **Selesai** dan **Hapus** (untuk role Admin/Operator).

### 3.2 Analisis Sentimen & Topik (Sentiment & Issue Tracking)
* **Klasifikasi Sentimen:** (Positif, Netral, Negatif)
* **Early Warning System:** 
  <!-- Kriteria notifikasi darurat/isu panas yang butuh klarifikasi cepat -->
  - Deteksi otomatis kata kunci isu krusial (sengketa lahan, gugatan pengadilan, aksi unjuk rasa/demo, berkas lama/mandek, pungli/calo) pada berita dan komentar warganet dengan banner peringatan dini (*Atensi Pimpinan*).

### 3.3 Manajemen Isu & Tindak Lanjut (Workflow & Clarification)
* <!-- apakah harus ada fitur untuk menambahkan berita yang tidak muncul di monitoring? -->
  - Tersedia fitur **Input Berita / Aduan Manual** lengkap dengan judul, ringkasan, sumber/akun, tautan URL, kanal platform, lingkup media, sentimen, tingkat keparahan, metrik interaksi (like, share, comment), dan rekomendasi tindak lanjut.
  - Tersedia pengelolaan daftar domain portal berita lokal Tangsel yang dipantau radar serta penandaan status isu (*Selesai* / *Hapus*).

### 3.4 Pelaporan Otomatis (Reporting & Export)
* <!-- Format laporan yang dibutuhkan (PDF Harian, Excel/CSV, Screenshot Dashboard) -->
  - **Ringkasan Laporan WA Pimpinan:** Generator otomatis draf laporan eksekutif harian siap salin ke WhatsApp Pimpinan.
  - **Ekspor CSV / Spreadsheet:** Unduh rekapitulasi seluruh data pantauan media dalam format `.csv` (UTF-8 BOM) yang aman dari injeksi formula.
  - **Cetak / PDF:** Dukungan cetak laporan langsung dari modal rekapitulasi.

---

## 4. Kebutuhan Non-Fungsional & Tampilan (UI/UX)
* **Display Target:** (Layar TV Command Center resolusi tinggi, Desktop PC, Mobile)
* **Tema Visual:** (Cyber/Modern dan juga sedikit sentuhan warna ATR/BPN)
* **Autentikasi & Hak Akses (Role):** 
  - Admin Humas (`admin` — akses penuh, manajemen akun `/akun`, dan modul kendali)
  - Analis / Operator (`operator` — pemantauan, input manual, kelola sumber, tandai selesai/hapus)
  - Pimpinan (`viewer` — *View Only* / baca dan unduh laporan)

---

## 5. Preferensi Teknologi & Infrastruktur (Opsional)
*(Kosongkan jika ingin diserahkan sepenuhnya ke Agent 1)*
* **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Three.js WebGL Particle System, Lucide Icons
* **Backend:** Next.js Route Handlers (`/api/crawl`, `/api/instagram`, `/api/youtube`, `/api/auth/*`, `/api/repost`)
* **Database:** Penyimpanan persisten lokal (`localStorage` untuk state ruang kerja & penyimpanan JSON terenkripsi `scrypt` untuk manajemen akun)
* **AI Engine:** Klasifikasi sentimen & tingkat keparahan berbasis aturan kata kunci pertanahan (siap diintegrasikan dengan Gemini API / Local LLM)
* **Hosting / Environment:** Lokal Kantor (`JALANKAN_COMMAND_CENTER.bat`) & Cloud Deployment (Vercel)

---

## 6. Rencana Pentahapan (Milestones & Agent Delegation)
* [x] **Fase 1 (MVP):** Dashboard Command Center 3 Layar (Portal Web, Socmed, Google Review), klasifikasi sentimen & keparahan (Tinggi/Sedang/Rendah), input manual, rekap WA Pimpinan, dan ekspor CSV.
* [x] **Fase 2 (Automasi & AI Insight):** Integrasi live crawler RSS/DuckDuckGo, Instagram Graph API, YouTube Data API v3, dan deteksi otomatis komentar/isu kritis (*Early Warning System*).
* [x] **Fase 3 (Integrasi Penuh):** Sistem autentikasi HMAC-SHA256 multi-role (Admin, Operator, Viewer/Pimpinan), manajemen akun tim (`/akun`), dan jembatan publikasi konten (`/api/repost`).

---

## Catatan Tambahan dari User
<!-- Tulis instruksi, referensi web pembanding, atau catatan khusus di sini -->
- aku mau tampilannya seperti web https://mdx.so/


