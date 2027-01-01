# Allium Raspberry Pi website source

This directory supplies the Pi's local website backend and public overrides. The
main website remains in the repository root and is served from the existing
source checkout. Navigation is injected at runtime on every HTML page.

Deploy only through the Pi's existing allium-website-sync service. The sync
wrapper pulls main, backs up claims, and executes deploy.sh only when managed
files change. The deploy script validates the release, preserves a rollback
copy, restarts the website service, and checks HTTP health. It does not copy or
overwrite config.json, .env, data/, backups/, or Flowers data.

One active claim per public IP: only the Cloudflare Tunnel's loopback origin
may supply the CF-Connecting-IP header. IPs are HMAC-fingerprinted with a
persistent secret stored exclusively on the Pi in data/claim-ip.key.
Existing reservations have no historical IP fingerprint; the next save by
their owner assigns one. Releasing a reservation frees the IP. IP and Discord
IDs are not included in public claim responses. The two-week construction
policy is a disclaimer only, not an automated expiry.

Witch hut reservation: 20x20 chunks, X 81..100 and Z -13..6, or block
coordinates X 1296..1615 and Z -208..111. This is a map reservation for a
community perimeter to bedrock, not Minecraft region protection.

## Embedded BlueMap (no Workers)

The website's /map/ page uses a separate HTTPS map origin, not a Worker:
- In the existing Cloudflare Tunnel, publish `map.alliummc.online` to
  `http://play.alliummc.online:8486` (HTTP).
- Keep the hostname proxied by the tunnel and do not attach a Workers route
  or Pages Function to it. Confirm the HTTPS address displays BlueMap.
- Do not cache live player/marker data or event streams. Honor BlueMap's
  cache headers; optionally configure cache rules for static assets/tiles only.
- The Pi relays map requests to the game server; no map rendering occurs on
  the Pi. The viewer uses an iframe so its controls and WebGL remain intact.
- The /api/map-status endpoint checks the fixed HTTPS map origin, coalesces
  requests and caches the status for 30 seconds. If unavailable, /map/ offers
  the original standalone HTTP map instead of displaying a broken iframe.
