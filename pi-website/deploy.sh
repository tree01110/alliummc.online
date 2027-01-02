#!/usr/bin/env bash
set -euo pipefail
umask 077
target="${1:-$HOME/allium-web}"
release="$(cd "$(dirname "$0")" && pwd)"
node_bin="$HOME/.local/flowers-node/bin/node"
[[ -x "$node_bin" ]] || node_bin="$(command -v node)"
exec 9>"$target/.website-deploy.lock"
flock -n 9 || { echo "Another website deployment is running."; exit 0; }
files=(history-api.mjs claims-api.mjs levels-api.mjs manage.mjs rules.mjs server.mjs storage.mjs navigation.mjs public/claims/claims.mjs public/claims/claims.css public/claims/index.html public/claims/map.json public/claims/reservations.json public/claims/terrain-full.png public/levels/index.html public/levels/levels.css public/levels/levels.js)
changed=()
for f in "${files[@]}"; do
  [[ -f "$release/$f" ]] || { echo "Missing release file: $f" >&2; exit 1; }
  cmp -s "$release/$f" "$target/$f" || changed+=("$f")
done
(("${#changed[@]}")) || exit 0
# These static files are read per request, so an isolated map UI edit
# does not need to interrupt active claims or invalidate Discord sessions.
restart_required=0
for f in "${changed[@]}"; do
  case "$f" in
    public/claims/index.html|public/claims/claims.mjs|public/claims/claims.css) ;;
    *) restart_required=1 ;;
  esac
done
"$node_bin" --check "$release/public/claims/claims.mjs"
"$node_bin" "$release/verify.mjs"
"$node_bin" --check "$release/server.mjs"
"$node_bin" "$release/history.test.mjs"
"$node_bin" --input-type=module - "$release" "$target" <<'JS'
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';
const [release,target]=process.argv.slice(2);
const {createClaimStore}=await import(pathToFileURL(path.join(release,'claims-api.mjs')));
const data=JSON.parse(fs.readFileSync(path.join(release,'public/claims/reservations.json')));
const reserved=new Set(data.protectedAreas.flatMap(a=>a.tiles.map(t=>t.join(','))));
const old=createClaimStore(path.join(target,'data/claims.json')).all();
if(old.some(c=>c.tiles.some(t=>reserved.has(t.join(',')))))throw Error('Existing player claim overlaps a protected area; deployment stopped without modifying claims.');
const cfg=JSON.parse(fs.readFileSync(path.join(target,'config.json')));
if(!['127.0.0.1','::1'].includes(cfg.host))throw Error('IP trust requires the Cloudflare Tunnel origin to bind only to loopback.');
JS
backup="$target/backups/website-$(date +%Y%m%d-%H%M%S)-$$"
mkdir -p "$backup"
for f in "${changed[@]}"; do
  if [[ -f "$target/$f" ]]; then mkdir -p "$backup/$(dirname "$f")"; cp -p "$target/$f" "$backup/$f"; fi
done
rollback(){
  echo "Deployment failed. Restoring prior website source." >&2
  for f in "${changed[@]}"; do
    if [[ -f "$backup/$f" ]]; then cp -p "$backup/$f" "$target/$f"; else rm -f -- "$target/$f"; fi
  done
  if ((restart_required)); then systemctl --user restart allium-website.service || true; fi
}
trap rollback ERR
for f in "${changed[@]}"; do
  mkdir -p "$target/$(dirname "$f")"
  cp "$release/$f" "$target/$f.next"
  mv "$target/$f.next" "$target/$f"
done
if ((restart_required)); then systemctl --user restart allium-website.service; fi
ok=0
for _ in {1..15}; do
  if curl -fsS --max-time 2 http://127.0.0.1:8787/healthz >/dev/null && curl -fsS --max-time 2 http://127.0.0.1:8787/claims/ | grep -F 'allium-unified-nav' >/dev/null; then ok=1; break; fi
  sleep 1
done
[[ "$ok" == 1 ]]
trap - ERR
if ((restart_required)); then echo "Allium website release installed and HTTP health verified."; else echo "Allium claims UI updated without a service restart; HTTP health verified."; fi
