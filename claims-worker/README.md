# Allium Season 14 land reservations

The public page lives at /claims/. It renders the full 5,000 × 5,000-block border
from a static PNG sampled from the local Purpur 26.4.1 terrain generator.
Only whole chunks inside the border are reservable.

## Local preview

From the website folder, run node scripts/claims/preview.mjs and open
http://127.0.0.1:4178/claims/ on the same PC. The preview uses an empty read-only
reservation list. Use Node 22.13 or newer for the SQLite-based backend tests:

```sh
node --test claims-worker/worker.test.mjs
```

The overview sampler is scripts/claims/SurveyTerrain.java. It runs against
the unpacked Purpur server and its runtime libraries, verifies the world seed,
and samples the requested block bounds without loading all the chunks.

For a detail raster from already generated chunks, use:

```sh
node scripts/claims/render.mjs /path/to/world/dimensions/minecraft/overworld/region claims -40 39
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
display publishes the entered Minecraft Java username and coordinates, and it
does not include their Discord account ID. Website reservations require separate action
to turn them into any in-game claim.
