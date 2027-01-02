# History photos — 2027-01-02

Rollback baseline: `015f426a6beb35c1cc5ca8d3c1450b2bcf10d6d5`,
preserved on `backup/before-history-photo-system-2027-01-02`.
Use Git revert for a rollback. Preserve `~/allium-web/data/history/`.

- Keep the overnight pink/blue theme, navigation, chronology and source photos.
- Compact galleries: responsive small thumbnail grid on desktop and two
  columns on mobile; existing and approved photos share the lightbox.
- Discord guild-member submission with required season, optional description
  and date. Every submission is pending until a staff member approves it.
- Watcher, Admin and Subadmin moderation; exact Discord role IDs checked
  server-side, including each write. Configure any unresolved IDs on the Pi.
- Re-use the existing Discord OAuth callback without affecting claims access.
  Keep uploads, moderation records and image files outside the served checkout.
- Audited all 104 existing thumbnails by 256-bit horizontal gradient hash
  and low-resolution color difference, then visually checked the strongest
  candidate. Hide the near-identical Season 7 group photo
  `2023-10-27_17.31.24.webp` (nine seconds after
  `2023-10-27_17.31.15.webp`). Both originals remain recoverable; staff can
  restore it. Live gallery starts at 103 visible historical photos.
- Existing unique image bytes retained; new exact duplicates rejected.
  Near-duplicate uploads are still reviewed by people instead of auto-deleted.

Validation: `node pi-website/verify.mjs` and `node
pi-website/history.test.mjs` pass. The tests use mocked Discord responses
and isolated temporary storage. Real OAuth/role membership and production
sync require live verification. The local Chromium binary was unavailable
for an isolated interactive rendering test; layout rules and HTML structure
were checked statically.

## Production check

The Pi synced commit `3c4691bb8536ba160af1fb24bf3142d98d5dd4b8`. The live History page rendered 103 archived photos with the intended duplicate hidden, a four-column gallery at 1363 × 936, and no horizontal overflow. The page reports “Photo sign-in unavailable”; the existing claims endpoint confirms the request reaches the configured public host (`preview: false`). Verify the website service's Discord OAuth client ID/secret and guild ID, then confirm Watcher/Admin/Subadmin role IDs. Until then, authentication and uploads cannot be exercised live. Responsive mobile CSS was inspected statically; no real mobile rendering was verified.

## Role setup continuation

Confirmed from the existing Flowers setup script that `staffRoles` includes Owner, Admin, Subadmin, Watcher and a generic staff role; do not grant the whole array access to History. Added `pi-website/configure-history.mjs` to look up the exact three named roles through the existing Flowers bot, intersect with the current staff allowlist, and back up/atomically persist the website role mapping. The API fails closed unless all three distinct IDs are resolved. Isolated role resolution, authorization, and existing History/claims tests passed. The Pi LAN address and shared Obsidian vault are not reachable from this workspace. The helper must run on the Pi, and its redacted OAuth readiness output must be checked before claiming live sign-in is functional.

## Pi role setup confirmation

The operator ran `configure-history.mjs --apply` on the Pi and restarted the website service. The helper successfully resolved all three existing role IDs against Flowers and saved a timestamped configuration backup. Its redacted output showed both OAuth client ID and secret absent from the service launch environment and the website `.env`. Next step: register the existing callback on a dedicated website Discord OAuth application, load its credentials privately in the Pi's user systemd service, and test login and moderation. Do not reset the Flowers bot token or store secrets in this repository.
