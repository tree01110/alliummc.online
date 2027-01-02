#!/usr/bin/env bash
set -euo pipefail
umask 077
target="$HOME/allium-web"
stamp="$(date +%F)"
if [[ -f "$target/data/claims.json" ]]; then
  cp "$target/data/claims.json" "$target/backups/claims-$stamp.json.tmp"
  mv "$target/backups/claims-$stamp.json.tmp" "$target/backups/claims-$stamp.json"
fi
if [[ -f "$target/data/history/history.json" ]]; then
  cp "$target/data/history/history.json" "$target/backups/history-$stamp.json.tmp"
  mv "$target/backups/history-$stamp.json.tmp" "$target/backups/history-$stamp.json"
fi
git -C "$target/source" pull --ff-only origin main
bash "$target/source/pi-website/deploy.sh" "$target"
