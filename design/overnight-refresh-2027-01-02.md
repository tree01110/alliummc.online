# Allium navigation and theme refresh — 2027-01-02

Rollback baseline: `4c997fb608c6bbb975e839cb13a6c526e3f125ab` (pre-change main). Use Git revert of the new commit if needed; do not reset the deployed history.

- Referenced `ac022cd8ebdbcedde0f0722a6dd7932ad88bf8ec:style.css` for the original Allium pink, blue and cyan colors and hero gradient. Retained the current Minecraft UI, layout, screenshots and functionality while removing purple-tinted surfaces.
- Tightened desktop and mobile tab spacing; branding, Discord, Instagram and Donate remain in their shared navigation.
- Replaced the Home sprite with an original brown oak house. Used vanilla Steve/Alex head faces, command block front, diamond, book, filled map, XP bottle and complete checkmark for the respective icons. The native experience bottle represents Levels instead of a trophy. Other original Allium sprites are unchanged.
- Vanilla source: Mojang Minecraft Java Edition 26.4.1 client asset archive, SHA-1 `c51ee711a01fe08367403248f57ab6be85b372ac`, from Mojang's official version manifest. Only required small texture crops/items are used for fan-server navigation; the assets remain Mojang's. `python design/draw-nav-icons.py /path/to/26.4.1-client.jar` reproduces the sprites with Pillow.
- Updated cache versions on the theme and icon references. No claims, permissions, database, bot or API changes.

## Validation before publication

- `node pi-website/verify.mjs`: pass (claim privacy/persistence, protected areas, unified navigation, theme scope and idempotence).
- Chromium isolated Pi-style server: home, plugins, map, players, levels, shops, history and claims each return 200 at 1440×900 and 390×844, all seven icons loaded, no horizontal overflow. Verified navigation, mobile drawer, social actions, hidden Claims tab and a test leaderboard row. External services were isolated; these checks do not establish live service status.
- Deployment: the existing Pi sync service pulls main, validates and backs up managed source, and restarts the website; confirm the public CSS cache version and asset bytes after sync. No production config changed.

- Production Pi synced the new theme; Cloudflare retained an old image under `?v=3` after a pre-sync request. A unique commit-based icon cache key avoids that stale edge response without altering cache settings or any functionality.
