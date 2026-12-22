#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"

echo "=============================================="
echo "  BEAMX - Smart RCC Beam Designer (IS 456:2000)"
echo "=============================================="

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js is not installed. Install Node.js 22+ from https://nodejs.org"
  exit 1
fi

echo "Detected Node.js: $(node -v)"

if [ ! -d "node_modules" ]; then
  echo "Installing dependencies (first time only)..."
  npm install
fi

echo "Starting BEAMX server on http://localhost:3000 ..."
(sleep 3 && (xdg-open "http://localhost:3000" 2>/dev/null || open "http://localhost:3000" 2>/dev/null || true)) &
npm run dev
