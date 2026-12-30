# Allium Season 14 land reservations

The public page lives at /claims/. It renders from a small static PNG exported
from a fresh Purpur 26.4.1 overworld. The renderer reads completed region chunks
and stops if the requested area is incomplete.

## Local preview

From the website folder, run node scripts/claims/preview.mjs and open
http://127.0.0.1:4178/claims/ on the same PC. The preview uses an empty read-only
reservation list. Use Node 22.13 or newer for the SQLite-based backend tests:

```sh
node --test claims-worker/worker.test.mjs
```

Regenerate the PNG and bounds metadata from a generated overworld:

```sh
node scripts/claims/render.mjs /path/to/world/dimensions/minecraft/overworld/region claims
```

## Open the live reservation window

1. In the Discord application, add the exact OAuth redirect
   https://alliummc.online/api/season14-claims/callback. Set DISCORD_CLIENT_ID,
   DISCORD_GUILD_ID and comma-separated CLAIMER_ROLE_IDS to the approved Allium
   roles in wrangler.toml.
2. Deploy the separate worker from claims-worker using Wrangler with your
   Cloudflare account. Store DISCORD_CLIENT_SECRET and SESSION_SECRET using
   wrangler secret put. Use a random session secret of at least 32 characters.
   No credentials belong in Git. The worker route serves only this API.
3. Keep CLAIMS_OPEN false until the page, worker route, role filter, and test
   account are ready. Set it true and redeploy. Add a temporary /claims/ link
   to the Season 14 homepage when the map should be public.
4. At the end, set CLAIMS_OPEN false and redeploy. This preserves the existing
   reservations in read-only form. Remove the homepage link when ready.

Only the signed-in role holder can create, replace or release their reservation.
The SQL stores one rectangle per Discord account and rejects overlaps. The
display publishes the owner's Discord nickname/name and coordinates, and it
does not include their account ID. Website reservations require separate action
to turn them into any in-game claim.
