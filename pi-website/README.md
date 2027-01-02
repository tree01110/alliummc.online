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

## History photo submissions

History uses the existing Discord OAuth application, guild and registered
`/api/season14-claims/callback` URI. Its state and session cookies are separate
from claims. Authentication works even when claims are closed. Discord access
tokens stay in memory and are never written to the archive.

The only moderators are Watcher, Admin and Subadmin, based on server-verified
role IDs (not display names). Set this on the Pi in
`~/allium-web/config.json`, keeping the existing configuration and making a
private backup first:

```json
"historyStaffRoleIds": {
  "watcher": "WATCHER_ROLE_ID",
  "admin": "ADMIN_ROLE_ID",
  "subadmin": "SUBADMIN_ROLE_ID"
}
```

Use the actual Discord role IDs. If a named ID is not explicitly set, exact
named Flowers config fields such as `watcherRole`, `watcherRoleId`, or
`roles.watcher` (and corresponding admin/subadmin fields) can supply it.
No generic staff/approval role is assumed. Submissions remain disabled until
all three distinct role IDs are configured. To resolve the existing roles
automatically on the Pi, using the current Flowers bot and its staff allowlist:

```bash
cd ~/allium-web
node_bin="$HOME/.local/flowers-node/bin/node"
[[ -x "$node_bin" ]] || node_bin="$(command -v node)"
"$node_bin" source/pi-website/configure-history.mjs "$PWD" --apply
systemctl --user restart allium-website.service
```

Omit `--apply` for a read-only check. The helper looks up the exact three
existing role names with the Flowers bot token, verifies each against the
existing Flowers staffRoles list, backs up and atomically updates only the
website config. It prints a redacted readiness check for OAuth credentials,
not the credentials themselves. It never creates or modifies Discord roles,
the Flowers config, or the OAuth secrets. If the client ID/secret are
missing, supply them through the website service's existing environment
configuration and register the printed OAuth callback URL on the Discord app.
Never paste a secret into chat or commit it to Git.

Every member submission enters a private pending queue, even staff submissions.
Only staff can approve, reject, hide or restore. The original image and
metadata are retained under `data/history/`; sync/deploy never overwrite them.
Back up this directory alongside the existing claims and Flowers backups.
The sync script also snapshots History metadata alongside claims.

Photos accept PNG/JPEG/WebP in the browser, are converted to bounded still WebP,
and are limited to 4 MiB after conversion, five pending submissions per account,
2,000 total records and 1 GiB retained data. Only approved photos are public.
Discord display name is credited; IDs and access tokens are never public.
Exact duplicate stored bytes are rejected; original-file hash also detects
exact supplied archive assets. Staff can hide similar images manually.
Archived images are never deleted from Git or their existing asset URLs.

Run `node pi-website/history.test.mjs` for isolated OAuth, moderation and
persistence tests. Production OAuth requires checking the live Discord
configuration and the three actual role IDs.
