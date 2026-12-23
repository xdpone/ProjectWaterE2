#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

# Stop previous static or node servers on port 3000
pkill -f '[h]ttp.server 3000' 2>/dev/null || true
pkill -f '[h]ttp.server 80' 2>/dev/null || true
pkill -f "node $APP_DIR/[s]erver.js" 2>/dev/null || true
pkill -f 'node [s]erver.js' 2>/dev/null || true
sleep 1

if [ ! -d "$APP_DIR/node_modules" ]; then
  echo "Installing dependencies..."
  npm install --omit=dev --no-audit --no-fund
fi

setsid -f node "$APP_DIR/server.js" > "$APP_DIR/server.log" 2>&1 < /dev/null
sleep 2

PID=$(pgrep -f "node $APP_DIR/[s]erver.js" | head -n 1 || true)
echo "$PID" > "$APP_DIR/server.pid"
echo "Started PWA Lopburi Server (PID: ${PID:-unknown})"
echo "Check logs: tail -f $APP_DIR/server.log"
