# Shops stock feed

The website reads a same-origin JSON snapshot at /shops/stock.json every five minutes while open. Publish it through the website's backend or hosting layer. For local development, copy preview.json to stock.json to try the feed shape. Keep preview.json separate in production so sample inventory is only shown in the labeled preview state when the feed returns 404.

Each listing contains itemId (vanilla material ID), item (display name), shop (display name), optional owner (Minecraft username), saleQuantity (items per purchase), diamonds (whole diamonds per purchase), stock (item count, or null if unknown), checkedAt (last successful check as an ISO 8601 timestamp), and optionally mapUrl (HTTPS link). A successful feed with an empty listings array means there are no published listings. Publish the last successful count and its original timestamp when a chest is unloaded.

The page uses inventory renders from Owen1212055/mc-assets and falls back to the Allium icon if a render is unavailable.

A listing may include location with integer x, y, and z and an optional public dimension label. Use the shop entrance coordinates.

Publish daily snapshots at /shops/market-history.json as {"series":{"firework_rocket_flight_3":[{"date":"2026-12-19","stock":320}]}}. Dates use YYYY-MM-DD. Aggregate publicly listed stock by featured item once per day. Use firework_rocket_flight_3 only for rockets with flight duration 3, and iron_ingot only for iron ingots. Use the mending key for plain Mending books only and exclude multi-enchantment variants. Omit missing snapshots rather than treating them as zero. The example history is visibly labeled and only used when the feed returns 404.

Price badges compare normalized asking prices against the median of each other owner's cheapest in-stock offer for the same item. A badge appears at a 20% difference. Send a stable variantKey for listings with distinguishing metadata. Books and rockets require variantKey or an exact marketKey for comparisons.
