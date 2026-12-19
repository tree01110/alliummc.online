# Shops stock feed

The website reads a same-origin JSON snapshot at /shops/stock.json every five minutes while open. Publish it through the website's backend or hosting layer. For local development, copy preview.json to stock.json to try the feed shape. Keep preview.json separate in production so sample inventory is only shown in the labeled preview state when the feed returns 404.

Each listing contains itemId (vanilla material ID), item (display name), shop (display name), optional owner (Minecraft username), saleQuantity (items per purchase), diamonds (whole diamonds per purchase), stock (item count, or null if unknown), checkedAt (last successful check as an ISO 8601 timestamp), and optionally mapUrl (HTTPS link). A successful feed with an empty listings array means there are no published listings. Publish the last successful count and its original timestamp when a chest is unloaded.

The page uses inventory renders from Owen1212055/mc-assets and falls back to the Allium icon if a render is unavailable.

A listing may include location with integer x, y, and z and an optional public dimension label. Use the shop entrance coordinates.


Price badges compare normalized asking prices against the median of each other owner's cheapest in-stock offer for the same item. A badge appears at a 20% difference. Send a stable variantKey for listings with distinguishing metadata. Books and rockets require variantKey or an exact marketKey for comparisons.

Market stats read the optional season totals `sales: { itemsSold, topSeller: { name, itemsSold } }` from the live snapshot. Top seller means the owner who sold the most individual items this season. Only publish totals from a sales record. Stock differences do not prove a sale. Active shops are counted from offers with at least one purchase in stock. `shopId` can identify shops independently of their owner and name.
