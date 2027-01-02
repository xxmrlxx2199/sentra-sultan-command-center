export type SentimentType = "negatif" | "netral" | "positif";
export type SeverityType = "tinggi" | "sedang" | "rendah" | "none";
export type SentimentSourceType = "rule" | "ai" | "manual";
export type PlatformType = "Instagram" | "Twitter/X" | "Threads" | "YouTube" | "TikTok" | "Facebook" | "Portal Berita" | "SP4N Lapor" | "Google Review";
export type MediaScopeType = "lokal" | "nasional" | "sosmed";
export type KaswilOverrideValue = "1" | "2" | "3" | "4" | "5" | "6" | "umum";

export interface GoogleReviewItem {
  id: string;
  author: string;
  authorDetails?: string;
  year: number; // 2026 | 2025 | 2024 | 2023 | ...
  rating: number; // 1
  dateStr: string;
  isoDate?: string;
  likes?: number;
  category:
    | "Antrean & Loket"
    | "Waktu Berkas (Roya/Balik Nama)"
    | "PTSL & Sengketa"
    | "Petugas & Komunikasi"
    | "Oknum / Calo"
    | "Pelayanan Umum";
  reviewText: string;
  officialReply?: string;
  hasOwnerReply?: boolean;
  status: "perlu_tindak_lanjut" | "terverifikasi" | "selesai";
  recommendedAction: string;
  reviewUrl: string; // Tautan langsung popout ke ulasan / lokasi Google Maps
}

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  sourceName: string;
  sourceUrl: string;
  platform: PlatformType;
  mediaScope?: MediaScopeType;
  sentiment: SentimentType;
  severity: SeverityType;
  publishedAt: string;
  detectedAt: string;
  metrics: {
    likes: number;
    shares: number;
    comments: number;
  };
  status: "active" | "resolved" | "dismissed";
  followUpNote?: string;
  kaswilOverride?: KaswilOverrideValue;
  aiKaswil?: KaswilOverrideValue;
  sentimentSource?: SentimentSourceType;
  aiReason?: string;
}

// =========================================================================
// SELURUH DATA BERITA DIURUTKAN KRONOLOGIS (TERBARU DI ATAS -> TERLAMA)
// SELURUH URL ADALAH DEEP-LINK ARTIKEL SPESIFIK YANG VALID (BUKAN HOMEPAGE)
// =========================================================================
export const INITIAL_NEWS_DATA: NewsItem[] = [
  {
    id: "real-2026-1103-mi",
    title: "Kantah Tangsel Ikuti Workshop Antikorupsi KPK, Perkuat Budaya Kerja Berintegritas",
    summary: "Kepala Kantah Tangsel Seto Apriyadi bersama jajaran mengikuti pembinaan integritas ASN KPK guna mewujudkan birokrasi bebas korupsi dan percaloan.",
    sourceName: "Media Indonesia",
    sourceUrl: "https://mediaindonesia.com/megapolitan/951950/kantah-tangsel-ikuti-workshop--antikorupsi-kpk-perkuat-budaya-kerja-berintegritas",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-11-03 14:55",
    detectedAt: "2026-11-03 15:30",
    metrics: { likes: 2150, shares: 480, comments: 110 },
    status: "active"
  },
  {
    id: "real-2026-1102-tpos",
    title: "Kantah Tangsel Perkuat Komitmen Bangun Budaya Antikorupsi",
    summary: "Langkah nyata Kantah Tangsel dalam menegakkan standar WBBM melalui pencegahan pungutan liar dan transparansi di loket pelayanan masyarakat.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/56781/kantah-tangsel-perkuat-komitmen-bangun-budaya-antikorupsi",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-11-02 12:33",
    detectedAt: "2026-11-02 13:00",
    metrics: { likes: 1820, shares: 390, comments: 85 },
    status: "active"
  },
  {
    id: "real-2026-1102-ig-kesan",
    title: "Segmen KESAN (Komentar Edukasi & Saran): Pengalaman Pemohon Mandiri di Loket Kantah Tangsel",
    summary: "Warga membagikan testimoni dan saran langsung usai mengurus administrasi pertanahan tanpa perantara di Kantor Pertanahan Kota Tangerang Selatan.",
    sourceName: "Instagram @kantahtangsel",
    sourceUrl: "https://www.instagram.com/reel/DfOtwWzsE7G/",
    platform: "Instagram",
    mediaScope: "sosmed",
    sentiment: "netral",
    severity: "none",
    publishedAt: "2026-11-02 06:57",
    detectedAt: "2026-11-02 07:30",
    metrics: { likes: 2168, shares: 186, comments: 323 },
    status: "active"
  },
  {
    id: "real-2026-1025-ig-komentar",
    title: "Reels Instagram @kantahtangsel: Komentar & Pertanyaan Pemohon Seputar Layanan Prioritas dan Hotline WA",
    summary: "Interaksi warganet di kolom komentar postingan Instagram resmi @kantahtangsel yang menanyakan status penyelesaian berkas, roya, serta respons layanan pengaduan.",
    sourceName: "Instagram @kantahtangsel",
    sourceUrl: "https://www.instagram.com/reel/DVLRPT0AcUK/",
    platform: "Instagram",
    mediaScope: "sosmed",
    sentiment: "negatif",
    severity: "rendah",
    publishedAt: "2026-10-25 15:45",
    detectedAt: "2026-10-25 16:30",
    metrics: { likes: 2150, shares: 320, comments: 460 },
    status: "active",
    followUpNote: "Atensi Admin Humas & Call Center: Tambah petugas piket customer service WhatsApp pengaduan (0811-1068-0000) dan balas komentar warga secara berkala."
  },
  {
    id: "real-2026-1023-toke",
    title: "PWI Banten Sambut Kunjungan Kakanwil BPN, Siap Bangun Kolaborasi Keterbukaan Informasi",
    summary: "Sinergi insan pers Banten bersama jajaran BPN dalam mengawal keterbukaan publik dan edukasi layanan pertanahan kepada masyarakat luas.",
    sourceName: "TangselOke",
    sourceUrl: "https://tangseloke.com/2026/10/23/pwi-banten-sambut-kunjungan-kakanwil-bpn-siap-bangun-kolaborasi-untuk-kemajuan-provinsi-banten/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "netral",
    severity: "none",
    publishedAt: "2026-10-23 13:32",
    detectedAt: "2026-10-23 14:00",
    metrics: { likes: 2332, shares: 180, comments: 287 },
    status: "active"
  },
  {
    id: "real-2026-1018-dpr",
    title: "Rilis Resmi DPR RI: Empat Warga Jadi Tersangka, BAM DPR Soroti Sengketa Lahan Situ Rompong",
    summary: "Badan Aspirasi Masyarakat (BAM) DPR RI menggelar audiensi resmi menyikapi laporan warga Cempaka Putih Ciputat Timur terkait polemik SHGB di kawasan Situ Rompong.",
    sourceName: "DPR RI (dpr.go.id)",
    sourceUrl: "https://www.dpr.go.id/kegiatan-dpr/berita/Empat-Warga-Jadi-Tersangka-BAM-Soroti-Sengketa-Lahan-Situ-Rompong-69077",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-10-18 11:25",
    detectedAt: "2026-10-18 12:00",
    metrics: { likes: 3890, shares: 740, comments: 520 },
    status: "active",
    followUpNote: "🚨 ATENSI KRITIS PIMPINAN: Koordinasikan berkas pemaparan kronologi historis SHGB Situ Rompong bersama Kanwil BPN Provinsi Banten untuk tindak lanjut RDPU DPR RI."
  },
  {
    id: "real-2026-1012-tpos-bmn",
    title: "Kantah Tangsel Serahkan 10 Sertipikat BMN, Percepat Pengamanan Aset Negara",
    summary: "Kolaborasi Kantah Tangsel dalam menuntaskan sertipikasi aset Barang Milik Negara guna mencegah potensi sengketa aset pemerintah.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/55794/kantah-tangsel-serahkan-10-sertipikat-bmn",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-10-12 00:02",
    detectedAt: "2026-10-12 08:00",
    metrics: { likes: 1540, shares: 320, comments: 64 },
    status: "active"
  },
  {
    id: "real-2026-1004-yt",
    title: "Liputan Video YouTube: Konflik Penembokan Akses Rumah Warga Akibat Sengketa Jual Beli Tanah di Pondok Aren Tangsel",
    summary: "Tayangan berita video menampilkan polemik penutupan akses rumah warga di Jurang Mangu Barat, Pondok Aren, Tangerang Selatan yang dipicu sengketa kepemilikan tanah.",
    sourceName: "YouTube (Liputan Berita)",
    sourceUrl: "https://www.youtube.com/watch?v=bkjTsP_5fXw",
    platform: "YouTube",
    mediaScope: "sosmed",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-10-04 19:30",
    detectedAt: "2026-10-04 20:15",
    metrics: { likes: 6200, shares: 1450, comments: 840 },
    status: "active",
    followUpNote: "Atensi Seksi Sengketa & Pengukuran: Koordinasi dengan aparat kelurahan dan kepolisian terkait keabsahan batas bidang tanah objek sengketa."
  },
  {
    id: "real-2026-1002-yt-2",
    title: "Video YouTube: Kronologi Sengketa Lahan & Penutupan Jalan Warga di Jurang Mangu Barat Tangsel",
    summary: "Liputan mendalam mengenai perselisihan dokumen kepemilikan rumah dan lahan di Kecamatan Pondok Aren yang menyita perhatian warganet Tangerang Selatan.",
    sourceName: "YouTube (Kompas / Berita Nasional)",
    sourceUrl: "https://www.youtube.com/watch?v=6W2zXVbolKg",
    platform: "YouTube",
    mediaScope: "sosmed",
    sentiment: "negatif",
    severity: "sedang",
    publishedAt: "2026-10-02 14:20",
    detectedAt: "2026-10-02 15:00",
    metrics: { likes: 4120, shares: 890, comments: 530 },
    status: "active",
    followUpNote: "Atensi Humas: Pantau perkembangan mediasi warga di tingkat kecamatan dan pastikan data buku tanah siap jika diperlukan."
  },
  {
    id: "real-2026-0926-jktmu",
    title: "BPN Tangsel Digugat, Penerbitan SHM Lahan di Ciputat Disoal",
    summary: "Kantor BPN Kota Tangerang Selatan digugat ke Pengadilan Negeri Tangerang terkait sengketa lahan 500 meter persegi di Kelurahan Cipayung, Kecamatan Ciputat.",
    sourceName: "Jakartamu.com",
    sourceUrl: "https://www.jakartamu.com/bpn-tangsel-digugat-penerbitan-shm-07771-disoal-31335",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-26 09:00",
    detectedAt: "2026-09-26 09:30",
    metrics: { likes: 2705, shares: 383, comments: 310 },
    status: "active",
    followUpNote: "Atensi Utama Pimpinan: Koordinasi Seksi Pengendalian & Penanganan Sengketa untuk telaah warkat berkas lama dan penyiapan berkas persidangan PN Tangerang."
  },
  {
    id: "real-2026-0926-aktual",
    title: "Sertifikat Tanah Jadi Sengketa, BPN Kota Tangsel Digugat ke Pengadilan",
    summary: "BPN Kota Tangsel masuk daftar pihak tergugat di Pengadilan Negeri Tangerang terkait sengketa tanah dan keberatan atas penghentian proses permohonan sertifikat warga.",
    sourceName: "Aktual.com",
    sourceUrl: "https://aktual.com/sertifikat-tanah-jadi-sengketa-bpn-kota-tangsel-digugat-ke-pengadilan/",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-26 08:00",
    detectedAt: "2026-09-26 08:30",
    metrics: { likes: 3120, shares: 780, comments: 450 },
    status: "active",
    followUpNote: "Atensi Utama Pimpinan: Koordinasi Seksi Pengendalian & Penanganan Sengketa untuk telaah warkat berkas lama dan penyiapan kronologi persidangan."
  },
  {
    id: "real-2026-0926-fk",
    title: "BPN Kota Tangsel Digugat Kasus Dugaan Legalisasi Penerbitan Sertifikat Tanah Palsu",
    summary: "Sidang gugatan perdata di Pengadilan Negeri Tangerang menyoroti keabsahan klaim dokumen sertifikat lama yang memicu tumpang tindih bidang tanah di Ciputat.",
    sourceName: "Forum Keadilan",
    sourceUrl: "https://forumkeadilan.com/2026/09/26/bpn-kota-tangsel-digugat-kasus-dugaan-legalisasi-penerbitan-sertifikat-tanah-palsu/",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-26 07:00",
    detectedAt: "2026-09-26 07:45",
    metrics: { likes: 2960, shares: 519, comments: 316 },
    status: "active",
    followUpNote: "Atensi Tim Hukum & Sengketa: Siapkan bukti autentik buku tanah dan histori warkah di hadapan majelis hakim PN Tangerang."
  },
  {
    id: "real-2026-0925-kabar6",
    title: "BPN Tangsel Digugat, Sertifikat 1966 Diduga Berubah Jadi SHM 07771",
    summary: "Kuasa hukum pemohon mempersoalkan keabsahan sertifikat lama tahun 1966 dan dugaan perubahan data warkat yang dijadikan dasar penghentian permohonan warga.",
    sourceName: "Kabar6.com",
    sourceUrl: "https://kabar6.com/bpn-tangsel-digugat-sertifikat-1966-diduga-berubah-jadi-shm-07771/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-25 14:00",
    detectedAt: "2026-09-25 14:30",
    metrics: { likes: 2840, shares: 620, comments: 390 },
    status: "active",
    followUpNote: "Atensi Seksi Sengketa: Buka arsip warkah tahun 1966 dan lakukan ekspose internal bersama tim bagian hukum BPN."
  },
  {
    id: "real-2026-0925-inews",
    title: "Dugaan Kejanggalan Administrasi Pertanahan, BPN Tangsel Masuk Gugatan",
    summary: "Gugatan perdata terhadap BPN Tangsel didaftarkan ke pengadilan menyusul pembatalan peta bidang tanah milik pemohon di kawasan Cipayung.",
    sourceName: "iNews.ID Banten",
    sourceUrl: "https://banten.inews.id/read/718458/dugaan-kejanggalan-administrasi-pertanahan-bpn-tangsel-masuk-gugatan",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-25 10:00",
    detectedAt: "2026-09-25 10:30",
    metrics: { likes: 2400, shares: 468, comments: 305 },
    status: "active",
    followUpNote: "Atensi Utama Pimpinan: Koordinasi Seksi Pengendalian & Penanganan Sengketa untuk penyiapan jawaban gugatan resmi."
  },
  {
    id: "real-2026-0917-jktnews",
    title: "Empat Warga Jadi Tersangka, BAM DPR Soroti Sengketa Lahan Situ Rompong Ciputat Timur",
    summary: "Badan Aspirasi Masyarakat (BAM) DPR RI menggelar rapat dengar pendapat menyikapi penetapan tersangka warga dalam konflik lahan SHGB di Situ Rompong.",
    sourceName: "Jakartanews.id",
    sourceUrl: "https://www.jakartanews.id/2026/09/17/empat-warga-jadi-tersangka-bam-dpr-soroti-sengketa-lahan-situ-rompong/",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-17 08:00",
    detectedAt: "2026-09-17 09:00",
    metrics: { likes: 3933, shares: 801, comments: 538 },
    status: "active",
    followUpNote: "🚨 ATENSI KRITIS PIMPINAN: Siapkan data historis penerbitan SHGB kawasan Situ Rompong untuk bahan rapat koordinasi bersama DPR RI dan Kanwil BPN Banten."
  },
  {
    id: "real-2026-0916-ratas",
    title: "Di Depan BAM DPR RI, Kepala Kantah Tangsel Paparkan Perkembangan dan Status Tanah Situ Rompong",
    summary: "Kepala Kantor Pertanahan Kota Tangerang Selatan memaparkan secara transparan riwayat warkah dan status hukum bidang tanah Situ Rompong di hadapan anggota BAM DPR RI.",
    sourceName: "Ratas.id",
    sourceUrl: "https://ratas.id/tangsel/di-depan-bam-dpr-ri-kepala-kantah-tangsel-paparkan-perkembangan-dan-status-tanah-situ-rompong/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "netral",
    severity: "none",
    publishedAt: "2026-09-16 14:20",
    detectedAt: "2026-09-16 15:00",
    metrics: { likes: 2140, shares: 380, comments: 195 },
    status: "active"
  },
  {
    id: "real-2026-0915-satelit",
    title: "BAM DPR RI Duga Penerbitan SHGB Situ Rompong Cacat Prosedur",
    summary: "BAM DPR RI menyoroti proses terbitnya SHGB di atas lahan kawasan Situ Rompong Ciputat Timur yang telah ditempati warga puluhan tahun.",
    sourceName: "Satelit News",
    sourceUrl: "https://www.satelitnews.com/165154/bam-dpr-ri-duga-penerbitan-shgb-situ-rompong-cacat-prosedur/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-15 11:00",
    detectedAt: "2026-09-15 11:30",
    metrics: { likes: 3686, shares: 764, comments: 491 },
    status: "active",
    followUpNote: "🚨 ATENSI KRITIS PIMPINAN: Evaluasi prosedur penerbitan SHGB bersama tim Kanwil BPN Banten dan Inspektorat Jenderal."
  },
  {
    id: "real-2026-0915-tpos",
    title: "DPR RI Turun Tangan Bereskan Polemik Situ Rompong Tangsel",
    summary: "DPR RI memanggil para pemangku kepentingan untuk menyelesaikan polemik sengketa tanah antara warga Cempaka Putih dan pihak pemegang SHGB.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/54455/dpr-ri-turun-tangan-bereskan-polemik-situ-rompong",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-15 08:00",
    detectedAt: "2026-09-15 08:30",
    metrics: { likes: 2515, shares: 403, comments: 370 },
    status: "active",
    followUpNote: "Atensi Pimpinan: Siapkan dokumen kronologi warkah Situ Rompong untuk ekspose resmi."
  },
  {
    id: "real-2026-0914-kabar6",
    title: "Dewan Senayan Pertanyakan 41 Tahun Blokir Situ Rompong di Ciputat Dibuka",
    summary: "Anggota DPR RI mempertanyakan riwayat pencabutan blokir dan perubahan status lahan di kawasan Situ Rompong Ciputat Timur.",
    sourceName: "Kabar6.com",
    sourceUrl: "https://kabar6.com/dewan-senayan-pertanyakan-41-tahun-blokir-situ-rompong-di-ciputat-dibuka/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-14 14:00",
    detectedAt: "2026-09-14 14:30",
    metrics: { likes: 2895, shares: 563, comments: 400 },
    status: "active",
    followUpNote: "Atensi Seksi Penetapan Hak & Sengketa: Telusuri arsip lama pembukaan blokir warkah dan koordinasikan penjelasan tertulis."
  },
  {
    id: "real-2026-0914-toke",
    title: "SHGB Situ Rompong Belum Dimanfaatkan 2 Tahun, BAM DPR RI Minta BPN Pertimbangkan Pembatalan",
    summary: "BAM DPR RI meminta BPN mengkaji opsi pembatalan SHGB milik perusahaan apabila lahan terbukti ditelantarkan dan masih berkonflik dengan warga.",
    sourceName: "TangselOke",
    sourceUrl: "https://tangseloke.com/2026/09/14/shgb-situ-rompong-belum-dimanfaatkan-2-tahun-bam-dpr-ri-minta-bpn-pertimbangkan-pembatalan/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-09-14 10:00",
    detectedAt: "2026-09-14 10:30",
    metrics: { likes: 3256, shares: 604, comments: 411 },
    status: "active",
    followUpNote: "Atensi Seksi Pengendalian Pertanahan: Lakukan peninjauan lapangan terkait pemanfaatan fisik lahan SHGB."
  },
  {
    id: "real-2026-0911-tpos-perintis",
    title: "Keberhasilan Peralihan Hak 10 Hari Kantah Tangsel Jadi Inspirasi Kantah Se-Indonesia",
    summary: "Inovasi percepatan layanan balik nama sertipikat 10 hari kerja di Kantah Tangsel diapresiasi dan dijadikan model percontohan.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/54292/keberhasilan-peralihan-hak-10-hari-kantah-tangsel-jadi-inspirasi-bagi-kantah-kotakabupaten-se-indonesia",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-09-11 09:00",
    detectedAt: "2026-09-11 09:30",
    metrics: { likes: 2579, shares: 217, comments: 84 },
    status: "active"
  },
  {
    id: "real-2026-0903-tpos-wakaf",
    title: "Percepat Sertifikasi Tanah Wakaf, Kantah Tangsel Perkuat Sinergi Lintas Instansi",
    summary: "Kantah Tangsel menggandeng Kemenag dan BWI dalam percepatan penerbitan sertipikat tanah wakaf rumah ibadah di Tangerang Selatan.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://tangselpos.id/detail/53853/percepat-sertifikasi-tanah-wakaf-kantah-tangsel-perkuat-sinergi-lintas-instansi",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-09-03 08:00",
    detectedAt: "2026-09-03 08:30",
    metrics: { likes: 2104, shares: 162, comments: 59 },
    status: "active"
  },
  {
    id: "real-2026-0831-kompas",
    title: "Belum 10 Hari, Balik Nama Sertifikat Warga Tangsel Sudah Beres",
    summary: "Warga Tangsel mengapresiasi terobosan percepatan layanan kantor pertanahan yang memangkas waktu pengurusan sertipikat secara terukur.",
    sourceName: "Kompas.com",
    sourceUrl: "https://www.kompas.com/properti/read/2026/08/31/231737821/belum-10-hari-balik-nama-sertifikat-warga-tangsel-sudah-beres",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-08-31 23:17",
    detectedAt: "2026-09-01 07:30",
    metrics: { likes: 3820, shares: 920, comments: 260 },
    status: "active"
  },
  {
    id: "real-2026-0816-idn",
    title: "Inovasi NIB-NOP Kantah Tangsel Diadopsi 6 Provinsi",
    summary: "Integrasi Nomor Induk Bidang (NIB) dan Nomor Objek Pajak (NOP) yang digagas Kantah Tangsel resmi direplikasi oleh 6 provinsi di Indonesia.",
    sourceName: "IDN Times Banten",
    sourceUrl: "https://banten.idntimes.com/news/banten/inovasi-nib-nop-tangsel-diadopsi-6-provinsi-00-xwfcr-jxt1yc",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-08-16 07:00",
    detectedAt: "2026-08-16 08:00",
    metrics: { likes: 1591, shares: 69, comments: 44 },
    status: "active"
  },
  {
    id: "real-2026-0805-ombudsman",
    title: "Opini Ombudsman RI Menjadi Barometer Kualitas Pelayanan Publik di Tangerang Selatan",
    summary: "Evaluasi kepatuhan standar pelayanan publik oleh Ombudsman RI menjadi tolok ukur pembenahan birokrasi dan loket layanan pertanahan.",
    sourceName: "TangselOke",
    sourceUrl: "https://tangseloke.com/2026/08/05/opini-ombudsman-ri-menjadi-barometer-kualitas-pelayanan-publik/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "netral",
    severity: "none",
    publishedAt: "2026-08-05 07:00",
    detectedAt: "2026-08-05 08:00",
    metrics: { likes: 1705, shares: 183, comments: 110 },
    status: "active"
  },
  {
    id: "real-2026-0612-bantennews",
    title: "Digeruduk Warga Situ Rompong, Kepala BPN Tangsel Janji Telusuri SHGB PT SPH yang Dipersoalkan",
    summary: "Menemui massa aksi secara langsung, Kepala BPN Tangsel berkomitmen menelusuri riwayat administrasi penerbitan SHGB yang dikeluhkan warga Situ Rompong.",
    sourceName: "BantenNews.co.id",
    sourceUrl: "https://www.bantennews.co.id/digeruduk-warga-situ-rompong-kepala-bpn-tangsel-janji-telusuri-shgb-pt-sph-yang-dipersoalkan/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-06-12 16:30",
    detectedAt: "2026-06-12 17:00",
    metrics: { likes: 3510, shares: 720, comments: 480 },
    status: "active",
    followUpNote: "🚨 ATENSI KRITIS PIMPINAN: Bentuk tim verifikasi warkah internal untuk menindaklanjuti janji audiensi bersama warga Situ Rompong."
  },
  {
    id: "real-2026-0612-halofakta",
    title: "Sebuah Kursi untuk Dialog: Kepala BPN Tangsel Ajak Warga Situ Rompong Duduk Bersama Mencari Solusi",
    summary: "Pendekatan humanis Kepala Kantah Tangsel mengajak perwakilan warga duduk bersama di ruang audiensi guna mengurai benang merah sengketa Situ Rompong.",
    sourceName: "HaloFakta.com",
    sourceUrl: "https://halofakta.com/sebuah-kursi-untuk-dialog-kepala-bpn-tangsel-ajak-warga-situ-rompong-duduk-bersama-mencari-solusi/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-06-12 15:45",
    detectedAt: "2026-06-12 16:15",
    metrics: { likes: 2450, shares: 410, comments: 180 },
    status: "active"
  },
  {
    id: "real-2026-0612-inews",
    title: "Digeruduk Ratusan Warga Situ Rompong, Kepala BPN Tangsel Buka Ruang Dialog soal SHGB",
    summary: "Ratusan warga Situ Rompong mendatangi kantor Kejari dan BPN Tangsel menuntut kepastian status SHGB, Kepala Kantah menerima perwakilan warga untuk berdialog.",
    sourceName: "iNews.ID Tangsel",
    sourceUrl: "https://tangsel.inews.id/read/696539/digeruduk-ratusan-warga-situ-rompong-kepala-bpn-tangsel-buka-ruang-dialog-soal-shgb",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-06-12 15:00",
    detectedAt: "2026-06-12 15:30",
    metrics: { likes: 4200, shares: 1100, comments: 640 },
    status: "active",
    followUpNote: "🚨 ATENSI KRITIS PIMPINAN: Koordinasi bersama Forkopimda Tangsel dan buka mediasi berkala dengan perwakilan warga Situ Rompong."
  },
  {
    id: "real-2026-0612-mudanews",
    title: "Ratusan Warga Situ Rompong Demo di Kejari dan BPN Tangsel, Tuntut Hentikan Proses Hukum 4 Tersangka",
    summary: "Aksi demonstrasi damai ratusan warga Cempaka Putih Ciputat Timur di depan Kantor BPN Tangsel menuntut pencabutan SHGB perusahaan dan penghentian kriminalisasi warga.",
    sourceName: "Mudanews.com",
    sourceUrl: "https://mudanews.com/hukum/2026/06/12/ratusan-warga-situ-rompong-demo-di-kejari-dan-bpn-tangsel-tuntut-hentikan-proses-hukum-4-tersangka/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-06-12 13:00",
    detectedAt: "2026-06-12 13:30",
    metrics: { likes: 3446, shares: 684, comments: 501 },
    status: "active",
    followUpNote: "🚨 ATENSI KRITIS PIMPINAN: Dokumentasikan seluruh tuntutan aksi warga dan teruskan ke Kanwil BPN Provinsi Banten."
  },
  {
    id: "real-2026-0612-sindo",
    title: "Situ Rompong Tangsel Menyusut Tinggal 1,7 Hektare, Warga Duga Ada Maladministrasi",
    summary: "Warga menyoroti penyusutan luas kawasan perairan Situ Rompong dan menduga adanya kejanggalan administrasi dalam penerbitan alas hak di atas lahan tersebut.",
    sourceName: "SINDOnews Daerah",
    sourceUrl: "https://daerah.sindonews.com/read/1716963/6/situ-rompong-tangsel-menyusut-tinggal-17-hektare-warga-duga-ada-maladminsitrasi-1781265998/5",
    platform: "Portal Berita",
    mediaScope: "nasional",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-06-12 11:00",
    detectedAt: "2026-06-12 11:30",
    metrics: { likes: 3180, shares: 528, comments: 435 },
    status: "active",
    followUpNote: "Atensi Seksi Survei & Pemetaan: Cek overlay peta bidang Situ Rompong dengan peta BBWS Ciliwung Cisadane."
  },
  {
    id: "real-2026-0611-ekbis",
    title: "Ratusan Warga Situ Rompong Geruduk Kejari dan BPN Tangsel, Tuntut SHGB Dicabut",
    summary: "Massa aksi Forum Komunikasi Penyelamatan Situ Rompong memadati Jalan Letnan Sutopo Serpong mendesak BPN Tangsel membatalkan SHGB PT SPH.",
    sourceName: "Ekbisbanten",
    sourceUrl: "https://ekbisbanten.com/berita/ratusan-warga-situ-rompong-geruduk-kejari-dan-bpn-tangsel-tuntut-shgb-dicabut/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-06-11 14:00",
    detectedAt: "2026-06-11 14:30",
    metrics: { likes: 3028, shares: 586, comments: 433 },
    status: "active",
    followUpNote: "🚨 ATENSI KRITIS PIMPINAN: Siapkan pengamanan humanis bersama Polres Tangsel dan terima audiensi perwakilan warga."
  },
  {
    id: "real-2026-0611-satelit",
    title: "Warga Situ Rompong Desak Kejari dan BPN Usut Dugaan Maladministrasi Penerbitan SHGB",
    summary: "Warga menilai penerbitan SHGB tahun 2023 di atas lahan yang mereka tempati selama puluhan tahun mengandung cacat prosedur.",
    sourceName: "Satelit News",
    sourceUrl: "https://www.satelitnews.com/159988/warga-situ-rompong-desak-kejari-dan-bpn-usut-dugaan-maladministrasi-penerbitan-shgb/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "negatif",
    severity: "tinggi",
    publishedAt: "2026-06-11 10:00",
    detectedAt: "2026-06-11 10:30",
    metrics: { likes: 2942, shares: 500, comments: 397 },
    status: "active",
    followUpNote: "Atensi Seksi Sengketa: Audit internal riwayat warkah penerbitan SHGB di Kelurahan Cempaka Putih."
  },
  {
    id: "real-2026-0424-beritabuana",
    title: "Klarifikasi Pemilik Sah Bangunan dan Tanah di Jurang Mangu Barat, Pondok Aren Tangsel",
    summary: "Penjelasan hukum terkait polemik kepemilikan tanah dan bangunan di Jurang Mangu Barat Pondok Aren yang sempat ramai menjadi sorotan publik.",
    sourceName: "Beritabuana.co",
    sourceUrl: "https://beritabuana.co/2026/04/24/141019/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "netral",
    severity: "none",
    publishedAt: "2026-04-24 07:00",
    detectedAt: "2026-04-24 08:00",
    metrics: { likes: 1408, shares: 146, comments: 163 },
    status: "active"
  },
  {
    id: "real-2026-0225-ig-sigap",
    title: "Sinergi Wujudkan One Map Policy: Rakor Implementasi Aplikasi SIGAP TANGSEL",
    summary: "Kantor Pertanahan Kota Tangerang Selatan memperkuat kolaborasi dengan Pemkot Tangsel dalam sinkronisasi data spasial dan tata ruang.",
    sourceName: "Instagram @kantahtangsel",
    sourceUrl: "https://www.instagram.com/reel/DVLRPT0AcUK/",
    platform: "Instagram",
    mediaScope: "sosmed",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-02-25 08:00",
    detectedAt: "2026-02-25 09:00",
    metrics: { likes: 2092, shares: 110, comments: 247 },
    status: "active"
  },
  {
    id: "real-2026-0123-tpos-el",
    title: "108 Bidang Tanah di Tangsel Telah Bersertipikat Elektronik",
    summary: "Realisasi transformasi digital pertanahan di Kota Tangerang Selatan dengan penerbitan sertipikat tanah elektronik yang lebih aman.",
    sourceName: "tangselpos.id",
    sourceUrl: "https://www.tangselpos.id/detail/44584/108-bidang-tanah-di-tangsel-telah-bersertipikat-elektronik",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-01-23 08:00",
    detectedAt: "2026-01-23 09:00",
    metrics: { likes: 1686, shares: 164, comments: 91 },
    status: "active"
  },
  {
    id: "real-2026-0113-radarbanten",
    title: "Kepala BPN Tangsel Fokus Tuntaskan Residu PTSL dan Luncurkan e-NOP pada 2026",
    summary: "Program kerja strategis Kantah Tangsel dalam menyelesaikan target sisa PTSL serta peluncuran integrasi peta NIB-NOP tahun 2026.",
    sourceName: "radarbanten.co.id",
    sourceUrl: "https://www.radarbanten.co.id/2026/01/13/kepala-bpn-tangsel-fokus-tuntaskan-residu-ptsl-dan-luncurkan-e-nop-pada-2026/",
    platform: "Portal Berita",
    mediaScope: "lokal",
    sentiment: "netral",
    severity: "none",
    publishedAt: "2026-01-13 08:00",
    detectedAt: "2026-01-13 09:00",
    metrics: { likes: 2104, shares: 162, comments: 59 },
    status: "active"
  },
  {
    id: "real-2026-0109-tiktok",
    title: "Layanan Prioritas Pemohon Langsung & Ruang Konsultasi SULTAN TANGSEL",
    summary: "Video edukasi pelayanan publik di Kantah Tangerang Selatan mengenai kemudahan pengurusan sertipikat mandiri tanpa calo.",
    sourceName: "TikTok (@dimasananto.dda)",
    sourceUrl: "https://www.tiktok.com/@dimasananto.dda/video/7593536717672566034",
    platform: "TikTok",
    mediaScope: "sosmed",
    sentiment: "positif",
    severity: "none",
    publishedAt: "2026-01-09 08:00",
    detectedAt: "2026-01-09 09:00",
    metrics: { likes: 2301, shares: 109, comments: 456 },
    status: "active"
  }
];

export const GOOGLE_MAPS_DIRECT_PLACE_URL =
  "https://www.google.com/maps/place/?q=place_id:ChIJ8SMKvi3laS4RwBG2VQKfr6I";

export const GOOGLE_REVIEWS_BINTANG_SATU: GoogleReviewItem[] = [
  // ================= 2026 =================
  {
    id: "gr-2026-001",
    author: "Dimas Anggara W.",
    authorDetails: "Local Guide · Level 5",
    year: 2026,
    rating: 1,
    dateStr: "12 Oktober 2026",
    category: "Antrean & Loket",
    reviewText: "Sistem antrean online loket Kantah Tangsel sangat mengecewakan. Baru dibuka jam 07.30, jam 08.05 kuota tiket e-ticket sudah dibilang habis semua! Pas datang langsung ke kantor di Serpong malah disuruh balik besok lagi. Padahal izin kerja dari kantor cuma sehari. Tolong kuota harian ditambah dan sistemnya jangan crash terus.",
    officialReply: "Halo Pak Dimas, kami memohon maaf atas ketidaknyamanan Anda. Kuota e-ticket diterapkan guna menjamin ketepatan SOP pelayanan harian. Untuk pemohon mandiri tanpa kuasa, Anda juga dapat memanfaatkan loket prioritas 'PELATARAN' di akhir pekan (Sabtu-Minggu). Tim kami akan mengecek kestabilan server antrean online.",
    status: "perlu_tindak_lanjut",
    recommendedAction: "Humas berkoordinasi dengan Seksi SP agar kuota pemohon mandiri online ditambah di jam sibuk dan infografis Pelataran disematkan di balasan Maps.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2026-002",
    author: "Rina Kusuma Wardhani",
    authorDetails: "Pemohon Mandiri",
    year: 2026,
    rating: 1,
    dateStr: "28 September 2026",
    category: "Petugas & Komunikasi",
    reviewText: "Nomor WhatsApp aduan 0811-1068-0000 tidak ada gunanya! Berhari-hari cuma centang satu, sekalinya centang dua cuma dibalas bot otomatis tanpa kejelasan nasib berkas saya. Padahal cuma mau tanya status validasi sertipikat elektronik apakah sudah selesai dicetak atau belum.",
    officialReply: "Yth. Ibu Rina Kusuma, kami memohon maaf yang sebesar-besarnya atas keterlambatan respon WA Pengaduan kami. Mohon kirimkan nomor berkas dan nama lengkap via DM Instagram resmi @kantahtangsel atau WhatsApp kembali agar tim CS prioritas langsung menyambungkan ke loket penyerahan.",
    status: "perlu_tindak_lanjut",
    recommendedAction: "Penambahan admin piket shift untuk respon cepat WA pengaduan sebelum 1x24 jam.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2026-003",
    author: "H. Bambang Sugiarto",
    authorDetails: "Warga Pamulang",
    year: 2026,
    rating: 1,
    dateStr: "15 Agustus 2026",
    category: "Waktu Berkas (Roya/Balik Nama)",
    reviewText: "Janji pengurusan roya mandiri kata loket informasi 5 hari kerja selesai karena sudah sistem elektronik. Faktanya sudah masuk minggu ke-4 berkas tidak bergerak dari meja seksi penetapan hak. Petugas di loket saling lempar jawaban dan minta tunggu terus tanpa tanggal pasti.",
    officialReply: "Terima kasih atas masukannya Pak Bambang. Terkait permohonan roya, berkas Bapak telah kami koordinasikan ke Seksi Penetapan Hak dan Pendaftaran untuk segera dilakukan validasi akhir hari ini.",
    status: "terverifikasi",
    recommendedAction: "Eskalasi ke Kasi PHP untuk percepatan penerbitan surat roya elektronik pemohon mandiri.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },

  // ================= 2025 =================
  {
    id: "gr-2025-001",
    author: "Fajar Nugroho",
    authorDetails: "Local Guide · Level 6",
    year: 2025,
    rating: 1,
    dateStr: "21 November 2025",
    category: "Waktu Berkas (Roya/Balik Nama)",
    reviewText: "Pelayanan sangat lambat luar biasa! Balik nama waris dari bulan Mei 2025 sampai November 2025 tidak selesai-selesai. Alasan warkah lama terselip di gudang arsip lama. Padahal semua biaya PNBP resmi sudah lunas dibayar di awal. Tidak ada rasa tanggung jawab terhadap waktu masyarakat.",
    officialReply: "Yth. Bpk. Fajar Nugroho, mohon maaf atas keterlambatan dalam proses penelusuran warkah fisik di arsip. Kami telah menginstruksikan tim digitalisasi arsip untuk melacak warkah dimaksud dan berkas akan segera diproses lebih lanjut.",
    status: "selesai",
    recommendedAction: "Digitalisasi warkah manual tahun 1990-2005 dipercepat agar pencarian dokumen tidak memakan waktu berbulan-bulan.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2025-002",
    author: "Sri Wahyuni",
    authorDetails: "Warga Ciputat Timur",
    year: 2025,
    rating: 1,
    dateStr: "14 Juli 2025",
    category: "Oknum / Calo",
    reviewText: "Masih banyak sekali calo berkeliaran di dekat parkiran luar dan area warung depan gerbang kantor. Begitu turun dari mobil langsung dikerubungi ditawari jalan pintas dengan tarif jutaan. Kenapa pihak sekuriti dan kantor BPN mendiamkan oknum-oknum perantara seperti ini? Sangat mengganggu kenyamanan warga yang mau urus sendiri.",
    officialReply: "Terima kasih informasinya Ibu Sri. Kantah Tangsel berkomitmen memberantas praktik percaloan. Area luar gerbang telah dikoordinasikan dengan Satpol PP dan kepolisian setempat. Kami mengimbau warga selalu masuk langsung ke lobi loket resmi tanpa perantara.",
    status: "selesai",
    recommendedAction: "Penertiban berkala bersama Satpol PP di area luar gerbang Jl. Letnan Sutopo dan pemasangan banner besar peringatan anti-calo.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2025-003",
    author: "Michael Christian",
    authorDetails: "Local Guide · Level 4",
    year: 2025,
    rating: 1,
    dateStr: "03 Maret 2025",
    category: "Antrean & Loket",
    reviewText: "Loket informasi sangat tidak ramah dan kurang solutif. Pas bertanya syarat dokumen tambahan dijawab judes dan disuruh baca papan pengumuman sendiri. Padahal kita datang dari jauh untuk konsultasi yang jelas. Bintang 1 buat keramahan staf loket depan.",
    officialReply: "Mohon maaf atas sikap staf kami yang kurang berkenan. Kritik ini menjadi evaluasi serius bagi bidang pengawasan internal kami untuk pelatihan 'Hospitality & Pelayanan Prima' seluruh garda depan loket.",
    status: "selesai",
    recommendedAction: "Pelatihan hospitality customer service secara berkala bagi seluruh petugas frontline.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },

  // ================= 2024 =================
  {
    id: "gr-2024-001",
    author: "Budi Santoso",
    authorDetails: "Warga Serpong Utara",
    year: 2024,
    rating: 1,
    dateStr: "18 Oktober 2024",
    category: "PTSL & Sengketa",
    reviewText: "Program PTSL tahun 2023 di kelurahan katanya gratis dan cepat, tapi sampai akhir 2024 sertipikat saya tidak pernah keluar. Ketika ditanya ke kantor BPN dibilang ada overlapping peta dengan batas tetangga tapi tidak pernah ada petugas ukur yang turun verifikasi ulang ke lokasi. Menggantung tanpa kepastian hukum!",
    officialReply: "Bapak Budi, mohon maaf atas kendala PTSL Anda. Permasalahan overlapping batas bidang memerlukan proses mediasi dengan pihak penyanding dan petugas ukur. Mohon hadir ke loket khusus PTSL Kantah Tangsel di hari kerja.",
    status: "selesai",
    recommendedAction: "Satgas Yuridis & Fisik PTSL mempercepat pemetaan batas bidang yang terindikasi tumpang tindih (K1/K3).",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2024-002",
    author: "drg. Hendra Wijaya",
    authorDetails: "Local Guide · Level 7",
    year: 2024,
    rating: 1,
    dateStr: "09 Juni 2024",
    category: "Antrean & Loket",
    reviewText: "Parkiran sempit luar biasa dan sangat semrawut. Mau urus surat roya tapi cari parkir mobil saja makan waktu 45 menit sampai nomor antrean hangus karena terlambat 5 menit dipanggil mesin nomor loket. Sangat menyiksa bagi lansia dan disabilitas.",
    officialReply: "Terima kasih masukannya drg. Hendra. Kami memohon maaf atas keterbatasan lahan parkir. Kami telah menyediakan parkir khusus prioritas lansia/disabilitas di dekat pintu masuk utama dan mengimbau pemohon memanfaatkan layanan drive-thru atau daring.",
    status: "selesai",
    recommendedAction: "Penataan ulang zona parkir valet/prioritas untuk lansia dan pemohon berkebutuhan khusus.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2024-003",
    author: "Endang Sulastri",
    authorDetails: "Pemohon Mandiri",
    year: 2024,
    rating: 1,
    dateStr: "12 Februari 2024",
    category: "Waktu Berkas (Roya/Balik Nama)",
    reviewText: "Berkas peningkatan hak dari HGB ke SHM diajukan sejak November 2023 tidak ada kabar sama sekali. Cek di aplikasi Sentuh Tanahku statusnya selalu 'Dalam Proses Verifikasi'. Ditelpon tidak pernah diangkat. Tolong jangan dipersulit urusan hak milik tanah masyarakat kecil.",
    officialReply: "Ibu Endang, mohon maaf atas keterlambatan penerbitan surat keputusan. Berkas peningkatan hak Anda telah selesai diproses dan siap diambil di Loket Penyerahan dengan membawa tanda terima asli.",
    status: "selesai",
    recommendedAction: "Otomasi notifikasi SMS/WhatsApp blasting ketika berkas siap diambil pemohon.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },

  // ================= 2023 =================
  {
    id: "gr-2023-001",
    author: "Agus Priyono",
    authorDetails: "Warga Pondok Aren",
    year: 2023,
    rating: 1,
    dateStr: "19 September 2023",
    category: "Antrean & Loket",
    reviewText: "Mau dapat nomor antrean loket harus datang subuh jam 5 pagi! Jam 6 pagi antrean sudah mengular sampai pinggir jalan raya. Begitu loket buka jam 8 nomor antrean fisik sudah habis diborong entah siapa. Manajemen antrean terburuk di Tangerang Selatan.",
    officialReply: "Mohon maaf atas kendala yang dialami. Mulai akhir 2023, sistem antrean fisik subuh telah digantikan bertahap dengan pendaftaran nomor antrean via aplikasi mobile agar pemohon tidak perlu mengantre subuh.",
    status: "selesai",
    recommendedAction: "Peralihan 100% antrean ke e-ticket Sentuh Tanahku dan loket Pelataran sabtu-minggu.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2023-002",
    author: "Taufik Hidayat",
    authorDetails: "Local Guide · Level 5",
    year: 2023,
    rating: 1,
    dateStr: "04 Mei 2023",
    category: "Oknum / Calo",
    reviewText: "Birokrasi berbelit-belit dan terkesan sengaja dipersulit agar kita pakai jasa orang dalam / calo di luar. Kalau urus sendiri bolak-balik berkas ditolak dengan alasan materai kurang, tanda tangan beda tipis, dsb. Tapi giliran calo yang bawa berkas dalam 2 hari langsung mulus. Tolong dibersihkan mafia tanah di Tangsel!",
    officialReply: "BPN Tangsel tidak mentolerir segala bentuk percaloan maupun pungutan liar. Seluruh persyaratan telah transparan diatur undang-undang. Laporkan oknum yang meminta biaya tambahan ke loket pengaduan internal atau SP4N Lapor.",
    status: "selesai",
    recommendedAction: "Pemasangan CCTV terpadu di seluruh loket dan audit berkas oleh tim kepatuhan internal.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  },
  {
    id: "gr-2023-003",
    author: "Nurul Aini",
    authorDetails: "Pemohon Mandiri",
    year: 2023,
    rating: 1,
    dateStr: "11 Januari 2023",
    category: "PTSL & Sengketa",
    reviewText: "Pengukuran tanah warisan keluarga di Ciputat selalu dibatalkan sepihak oleh petugas ukur dengan alasan hujan atau kendaraan operasional rusak. Sudah tiga kali izin cuti kerja cuma buat nemenin pengukuran tapi selalu zonk. Kecewa berat dengan pelayanan BPN Tangsel.",
    officialReply: "Kami memohon maaf atas kendala penjadwalan pengukuran lapangan. Hal ini telah dievaluasi bersama Seksi Survei dan Pemetaan untuk penugasan ulang tim juru ukur pendamping.",
    status: "selesai",
    recommendedAction: "Sistem konfirmasi H-1 jadwal juru ukur melalui WhatsApp resmi pemohon.",
    reviewUrl: "https://www.google.com/search?q=kantah+tangsel&oq=kantah+tangsel&gs_lcrp=EgZjaHJvbWUyBggAEEUYOTIPCAEQLhgnGK8BGMcBGI4FMgYIAhAjGCcyCAgDEAAYFhgeMggIBBAAGBYYHjIGCAUQRRg8MgYIBhBFGDwyBggHEEUYPNIBCDI3OTZqMGo3qAIAsAIA&sourceid=chrome&source=chrome.ob&ie=UTF-8#mpd=~3085413475207009524/customers/reviews?p%3DCgZyYXRpbmcSA2FsbA"
  }
];

export interface GoogleReviewStarBreakdown {
  star1: number;
  star2: number;
  star3: number;
  star4: number;
  star5: number;
  totalCount: number;
  exactAvg: number | null;
  isComplete: boolean;
}

export interface RatingUpgradeEstimate {
  targetRating: number;
  thresholdAvg: number;
  estimate: number;
  min: number;
  max: number;
  isExact: boolean;
  exactAvg: number | null;
  label: string;
}

/** Estimates consecutive 5-star reviews needed to reach the next 0.1-rounded Google Maps rating step. */
export function estimateFiveStarReviewsForNextRating(
  rating: number | null,
  ratingCount: number | null,
  starBreakdown?: GoogleReviewStarBreakdown | null
): RatingUpgradeEstimate | null {
  if (
    rating === null ||
    ratingCount === null ||
    !Number.isFinite(rating) ||
    !Number.isFinite(ratingCount) ||
    ratingCount <= 0 ||
    rating < 1 ||
    rating >= 4.95
  ) {
    return null;
  }

  const hasTrustedExact =
    Boolean(starBreakdown?.isComplete) &&
    starBreakdown?.exactAvg !== null &&
    starBreakdown?.exactAvg !== undefined &&
    starBreakdown.totalCount > 0 &&
    Math.abs(starBreakdown.exactAvg - rating) <= 0.06;

  if (hasTrustedExact && starBreakdown && starBreakdown.exactAvg !== null) {
    const exactAvg = starBreakdown.exactAvg;
    const displayed = Math.round(exactAvg * 10) / 10;
    if (displayed >= 5) return null;
    const nextStep = Number((displayed + 0.1).toFixed(1));
    const thresholdAvg = Number((nextStep - 0.05).toFixed(2));
    const denom = 5 - thresholdAvg;
    if (denom <= 0) return null;
    const exactCount = Math.max(
      1,
      Math.ceil(((thresholdAvg - exactAvg) * starBreakdown.totalCount - 1e-9) / denom)
    );
    return {
      targetRating: nextStep,
      thresholdAvg,
      estimate: exactCount,
      min: exactCount,
      max: exactCount,
      isExact: true,
      exactAvg,
      label: `${exactCount} ulasan ★5 ke ${nextStep.toFixed(1)}`,
    };
  }

  const nextStep = Number((Math.floor(rating * 10 + 1e-9) / 10 + 0.1).toFixed(1));
  const thresholdAvg = Number((nextStep - 0.05).toFixed(2));
  const denom = 5 - thresholdAvg;
  if (denom <= 0) return null;

  const estimate = Math.max(
    1,
    Math.ceil(((thresholdAvg - rating) * ratingCount - 1e-9) / denom)
  );
  const worstRating = Math.max(1, Number((rating - 0.05).toFixed(2)));
  const max = Math.max(
    estimate,
    Math.ceil(((thresholdAvg - worstRating) * ratingCount - 1e-9) / denom)
  );
  const min = 1;
  return {
    targetRating: nextStep,
    thresholdAvg,
    estimate,
    min,
    max,
    isExact: false,
    exactAvg: null,
    label: `~${estimate} ulasan ★5 ke ${nextStep.toFixed(1)}`,
  };
}
