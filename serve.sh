#!/bin/bash
# Dev server for the DuoDuo driving-school 3D site.
# Binds 0.0.0.0 so the Win7 store PC can test http://<mac-ip>:4173 directly.
set -e
cd "$(dirname "$0")"
PORT="${1:-4173}"
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "")
echo "Mac LAN IP: ${IP:-unknown}"
echo "Open on this Mac:  http://127.0.0.1:${PORT}/?hud=1"
[ -n "$IP" ] && echo "Open on Win7 PC:   http://${IP}:${PORT}/?hud=1"
exec python3 serve.py --bind 0.0.0.0 --port "$PORT" --root .
