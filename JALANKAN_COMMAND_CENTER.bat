@echo off
title Web Command Center Humas Kantah Tangsel
color 0b

echo ============================================================
echo   MENJALANKAN WEB COMMAND CENTER HUMAS KANTAH TANGSEL
echo ============================================================
echo.

:: Masuk ke direktori web-app
cd /d "%~dp0web-app"

:: Cek apakah folder node_modules ada
if not exist "node_modules\" (
    echo [INFO] Mengunduh dependensi (hanya pertama kali)...
    npm install
)

echo [INFO] Menyalakan server Next.js (Localhost:3000)...
echo.
echo Server siap diakses di: http://localhost:3000
echo Tekan Ctrl+C jika ingin mematikan server.
echo.

:: Membuka browser otomatis setelah 3 detik
start "" timeout /t 3 /nobreak >nul & start http://localhost:3000

:: Jalankan server Next.js (listen di LAN agar bisa diakses HP juga)
npm run dev -- -H 0.0.0.0
pause
