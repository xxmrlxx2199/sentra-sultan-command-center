#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$SCRIPT_DIR/web-app"

echo "============================================================"
echo "  MENJALANKAN SENTRA SULTAN COMMAND CENTER (macOS / Linux)"
echo "============================================================"

cd "$APP_DIR"

if [ ! -d "node_modules" ]; then
  echo "[INFO] Menginstal dependensi Node.js (pertama kali)..."
  npm install
fi

if [ ! -f ".env.local" ] && [ -z "${DATABASE_URL:-}" ]; then
  echo "[PERINGATAN] web-app/.env.local belum ditemukan dan DATABASE_URL belum disetel."
  echo "             Salin ../.env.example ke web-app/.env.local terlebih dahulu."
fi

echo "[INFO] Menyalakan server Next.js di http://127.0.0.1:3000 ..."
(
  sleep 2
  if command -v open >/dev/null 2>&1; then
    open "http://127.0.0.1:3000" >/dev/null 2>&1 || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://127.0.0.1:3000" >/dev/null 2>&1 || true
  fi
) &

exec npm run dev -- -H 127.0.0.1
