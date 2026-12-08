# Seed prices admin API

The Seed Bank page (`/h/<household>/seeds`) reads verified prices from the `seed_prices` table on every request,
so a weekly routine can update prices without a redeploy.

Base URL: `https://blue-ridge-readiness.vercel.app`  Path: `/api/admin/seed-prices`

## Token

`Authorization: Bearer <token>` on every call. Never put the token in a URL or print it.

- The `DEALS_ADMIN_TOKEN` environment variable on the Vercel project
- The `HELP_ADMIN_TOKEN` environment variable also works.

## What shows on the page

- One row is stored per **item + region + vendor**. A new PUT for the same triple replaces that row.
- The page shows the **cheapest verified vendor** for the household's region, its pack size, and the **date checked**, with a link to the listing. Other vendors checked are listed under "Other vendors we checked". Prices older than 45 days get an "older than 6 weeks" warning.
- A database price **overrides** the price in `data/shared/seed-bank.json`. With no database row, the JSON price shows. With neither, the page keeps "Price: check a seed company" (seeds) or "Price: check a nursery" (trees, bushes, perennials).
- Cannabis seeds are never priced (rejected with an error) and never appear in deal alerts.
- "Cheapest" compares the `price` field, so send comparable packs: one standard packet per vendor for seeds, one standard size for plants. Put the pack in `unit`.

Regions (ids): `piedmont_nc`, `blue_ridge_va`, `southeast_tx`, `se_pa` (southeast Pennsylvania, zone 6b to 7a).
Item ids are the crop or plant ids from `seed-bank.json` (e.g. `tomato`, `apple`). `seedbank:tomato` is accepted too.

## PUT /api/admin/seed-prices

```json
{
  "prices": [
    {
      "item_id": "tomato",
      "region": "piedmont_nc",
      "vendor": "Southern Exposure Seed Exchange",
      "price": 3.75,
      "unit": "packet, about 30 seeds",
      "url": "https://www.southernexposure.com/products/homestead-24-tomato/",
      "checked_at": "2026-12-05",
      "note": "optional, 200 characters"
    }
  ],
  "replace_regions": ["piedmont_nc"]
}
```

| field | required | notes |
|---|---|---|
| `item_id` | yes | Crop or plant id for that region. Unknown item/region pairs are rejected. |
| `region` | yes | Region id above. `household_id` is accepted instead (mapped to its region). |
| `vendor` | yes | Seller name (max 80). |
| `price` | yes | Number above 0 (`"$3.75"` strings accepted). |
| `unit` | yes | Pack size, e.g. `packet, about 30 seeds`, `1 gal container`. |
| `url` | yes | http(s) link to the listing the price was read from. |
| `checked_at` | yes | `YYYY-MM-DD`, not in the future. |
| `note` | no | Short note. |
| `replace_regions` | no | Clears **every** price in those regions first. If any row has an error, nothing is saved. |

Response: `{ "ok": true, "saved": 12, "errors": ["tomato/piedmont_nc: price must be a number above 0"] }`. Bad rows are skipped and
reported in `errors`; good rows are saved (except with `replace_regions`, see above). At most 1500 rows per call.

## GET /api/admin/seed-prices

`?region=<id>`, `?item=<id>` and `?include=catalog` are optional. Returns `{ prices: [...], regions: {...} }`. With
`include=catalog` it also returns `catalog`: every seed and plant per region with `has_verified_price` and any JSON price,
which is the to-do list for the weekly routine.

## DELETE /api/admin/seed-prices?region=<id>[&item=<id>][&vendor=<name>]

`region` is required. Add `item` and/or `vendor` to narrow it. Returns `{ "ok": true }`.

## Examples

```bash
TOKEN="$DEALS_ADMIN_TOKEN"
curl -s -X PUT https://blue-ridge-readiness.vercel.app/api/admin/seed-prices \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d @prices.json
curl -s -H "Authorization: Bearer $TOKEN" "https://blue-ridge-readiness.vercel.app/api/admin/seed-prices?region=southeast_tx&include=catalog"
```
