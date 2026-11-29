# Kebijakan Keamanan — SENTRA SULTAN Command Center

## Aturan Hygiene Repositori
- **Dilarang keras** meng-commit file `.env`, `.env.local`, sertifikat/kunci (`*.pem`, `*.key`, `*.p12`), database lokal (`accounts_db.json`, `metadata_db.json`), maupun token API aktif (`YOUTUBE_API_KEY`, `META_ACCESS_TOKEN`, `THREADS_ACCESS_TOKEN`, `FB_PAGE_ACCESS_TOKEN`, `REPOST_API_TOKEN`, `AUTH_SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `POSTGRES_PASSWORD`).
- Seluruh variabel sensitif wajib diisi melalui environment server (`.env` / `.env.local` yang diabaikan `.gitignore`) dan token API runtime dienkripsi `AES-256-GCM` sebelum tersimpan di PostgreSQL.

## Pengamanan Akun & Repositori GitHub (Khusus Owner Repo)
Karena repositori ini bersifat **Public** jika belum diubah pemilik:
1. Ubah visibilitas repositori menjadi **Private** di *Settings -> General -> Danger Zone* bila kode dan konfigurasi internal tidak ditujukan untuk publik.
2. Aktifkan **Secret scanning** dan **Push protection** di *Settings -> Code security*.
3. Aktifkan **Branch protection rule** untuk `main` (*Require pull request before merging*).

## Jika Terjadi Dugaan Kebocoran Kredensial
1. Segera **revoke / regenerate** kunci atau token yang terdampak pada dashboard penyedia layanan (Google Cloud Console, Meta for Developers, GitHub Settings, maupun `.env` server).
2. Hapus riwayat commit sensitif bila pernah ter-push (`git filter-repo`), lalu lakukan force push dari pemilik repo.
