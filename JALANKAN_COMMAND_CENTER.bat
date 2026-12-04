@echo off
setlocal
title Web Command Center Humas Kantah Tangsel
color 0b

echo ============================================================
echo   MENJALANKAN WEB COMMAND CENTER HUMAS KANTAH TANGSEL
echo ============================================================
echo.

:: Pastikan Node.js & npm tersedia
where npm >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js / npm tidak ditemukan di PATH sistem.
    echo         Silakan instal Node.js LTS terlebih dahulu dari https://nodejs.org
    echo.
    pause
    exit /b 1
)

:: Masuk ke direktori web-app
cd /d "%~dp0web-app"
if errorlevel 1 (
    echo [ERROR] Folder web-app tidak ditemukan di "%~dp0web-app"
    echo.
    pause
    exit /b 1
)

:: Cek apakah folder node_modules ada
if not exist "node_modules\" (
    echo [INFO] Mengunduh dependensi (hanya pertama kali)...
    call npm install
    if errorlevel 1 (
        echo [ERROR] Gagal menjalankan npm install.
        echo.
        pause
        exit /b 1
    )
)

:: Bersihkan proses port 3000 atau lockfile Next.js yang nyangkut dari sesi sebelumnya
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }" >nul 2>&1
if exist ".next\dev\lock" del /f /q ".next\dev\lock" >nul 2>&1

echo [INFO] Menyalakan server Next.js (http://localhost:3000)...
echo.
echo Browser akan terbuka otomatis setelah server siap.
echo Tekan Ctrl+C jika ingin mematikan server.
echo.

:: Tunggu sampai server benar-benar siap (port 3000 merespons), lalu buka browser
start "" /min powershell -NoProfile -Command "for($i=0;$i -lt 40;$i++){try{$r=Invoke-WebRequest -Uri 'http://127.0.0.1:3000/login' -UseBasicParsing -TimeoutSec 2; if($r.StatusCode -ge 200){Start-Process 'http://localhost:3000'; break}}catch{}; Start-Sleep -Milliseconds 500}"

:: Gunakan "call" agar bila npm.cmd gagal/keluar, jendela tidak langsung menutup tanpa pause
call npm run dev -- -H 127.0.0.1 -p 3000
if errorlevel 1 (
    echo.
    echo [ERROR] Server berhenti dengan kode error. Periksa pesan di atas.
)
echo.
pause
