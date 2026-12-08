# Deals admin API

The Deals page (`/h/<household>/deals`) reads the `deals` table live, so a daily update needs no redeploy.
Deals whose `valid_to` date (America/New_York) has passed are marked inactive automatically on every read and write.

Base URL: `https://blue-ridge-readiness.vercel.app`

## Token

Send `Authorization: Bearer <token>` on every call. Never put the token in a URL.

- The `DEALS_ADMIN_TOKEN` environment variable on the Vercel project
- The `HELP_ADMIN_TOKEN` environment variable also works.

Household ids: `demo` (the example household in this copy).

## Replace a household's deals (daily update)

`PUT /api/admin/deals`. This **replaces every deal** for each listed household.

```json
{
  "household_ids": ["demo", "demo"],
  "fetched_at": "2026-12-04T09:00:00-05:00",
  "deals": [
    {
      "id": "fl-chunky-1202",
      "item_name": "Campbell's Chunky soup, select",
      "item_key": null,
      "store": "Food Lion",
      "channel": "in_store",
      "location": "Wytheville, VA",
      "price": 2.00,
      "regular_price": 2.99,
      "unit": "each (2 for $4)",
      "valid_from": "2026-12-02",
      "valid_to": "2026-12-08",
      "url": "https://www.foodlion.com/weekly-specials",
      "source": "Food Lion weekly ad Dec 2–8, 2026"
    }
  ]
}
```

Fields:

| field | required | notes |
|---|---|---|
| `item_name` | yes | What the shopper sees. Also used to match list items when `item_key` is empty. |
| `store` | yes | Store or retailer name. |
| `channel` | no | `in_store` (default) or `online`. |
| `location` | no | Town for in-store deals, e.g. `Example Town, TX`. |
| `price`, `regular_price` | no | Numbers. `"$2.49"` strings are accepted. |
| `unit` | no | e.g. `each`, `5 lb bag`, `2 for $5`. |
| `valid_from`, `valid_to` | no | `YYYY-MM-DD`. Past `valid_to` means hidden. |
| `url` | no | Weekly ad or product link (http/https only). |
| `source` | no | Where the deal came from (shown in small print). |
| `item_key` | no | Pin to a list item, e.g. `food:rice`, `health:t11`, `gear:p024`, `power:pw012`. Otherwise matched by name. |
| `id` | no | Stable id (4–80 chars `[A-Za-z0-9_-]`). Keeps "Got it" checks linked across daily replaces. Without it, an id is hashed from household + store + location + item + channel + valid_from, which is also stable. |

Use `household_id` (one string) instead of `household_ids` for a single household. Up to 500 deals per household.
Response: `{"ok":true,"result":{"demo":{"saved":12,"errors":[]}}}`.

Example:

```bash
curl -sS -X PUT https://blue-ridge-readiness.vercel.app/api/admin/deals \
  -H "Authorization: Bearer $DEALS_ADMIN_TOKEN" \
  -H "Content-Type: application/json" --data @deals-demo.json
```

## List deals

`GET /api/admin/deals?household=<id>` (omit `household` for all; add `&include_inactive=1` for expired ones).

## Delete deals

`DELETE /api/admin/deals?household=<id>` removes all of a household's deals; add `&id=<dealId>` for one.

## Notes

- "Got it" checks on deal cards write a row to `purchases` with the deal id. Replacing deals does not delete purchases.
- Nearby stores and weekly-ad links shown on the page come from `data/shared/stores.json` (copied from the store's `shared/stores.json`; a store change needs a redeploy).
- The seed used on Dec 4, 2026 is `/workspace/blue-ridge-readiness-e2e/seed-deals.json` (a list of PUT bodies).
