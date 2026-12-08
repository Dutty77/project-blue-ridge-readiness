# "Not for us" API

Each household keeps a **Not for us** list: products the household doesn't want suggested. Members add to it with the
**Not for us** button on deal cards and list items. The daily deals check reads this list before it posts deals, and
skips those products and close equivalents.

This is separate from **Don't need** (`/api/households/<id>/hidden`, table `item_hidden`), which takes a plan item off
the household's lists. "Not for us" is about suggestions and deals. It does not remove anything from the lists.

Base URL: `https://blue-ridge-readiness.vercel.app`

Household ids: `demo` (the example household in this copy).

## Read the list

`GET /api/households/<id>/not-for-us`

Auth, either one:
- `Authorization: Bearer <read token>`, the same read token used for `GET /api/households/<id>/export.json`. The read
  tokens are in `data/access.json`. Never put a token in a URL, and never print it.
- A signed-in member of that household (session cookie).

```bash
curl -sS https://blue-ridge-readiness.vercel.app/api/households/demo/not-for-us \
  -H "Authorization: Bearer $READ_TOKEN"
```

Response:

```json
{
  "household": "demo",
  "count": 1,
  "notForUs": [
    {
      "id": "062537ab00673ac1e1",
      "household": "demo",
      "itemKey": "food:soup",
      "productName": "Campbell's Chunky soup, select",
      "brand": null,
      "store": "Food Lion · Example Town, NC",
      "url": null,
      "reason": "Too salty for us",
      "who": "Adult 1",
      "at": 1796682037528,
      "date": "2026-12-07",
      "source": "deal"
    }
  ]
}
```

Fields:

| field | meaning |
|---|---|
| `id` | Entry id. Use it to remove the entry. |
| `household` | Household id. |
| `itemKey` | The list item the product maps to, if known, e.g. `food:soup`, `health:t22`, `gear:p024`. Weekly keys such as `food:3:rice` are saved as the base key `food:rice`. |
| `productName` | The product as shown on the deal card or list item. |
| `brand` | Brand, if known. Usually null; the brand is often part of `productName`. |
| `store` | Store or seller, and town, if known. |
| `url` | Product or ad link, if known. |
| `reason` | Optional one-line reason the household typed. |
| `who` | The signed-in member who added it. |
| `at`, `date` | When it was added (ms since epoch, and `YYYY-MM-DD` in America/New_York). |
| `source` | Where it was tapped: `deal` (a deal card) or `list` (a list item). `routine` is allowed for entries added another way. |

The same list is also in `GET /api/households/<id>/export.json` under `notForUs`.

Errors: `401` no session and no matching read token; `404` unknown household.

## Add or remove (household members only)

`POST /api/households/<id>/not-for-us` with a signed-in member of that household. The read token is not accepted for
writes.

```json
{ "productName": "Colgate toothpaste, select", "itemKey": "health:t22", "store": "CVS Pharmacy", "url": null, "reason": "Adult 2 doesn't like the taste", "source": "deal" }
```

- `productName` is required. `who` is taken from the session.
- If the product is already on the list (same normalized name), the existing entry is returned with `"created": false`.

`DELETE /api/households/<id>/not-for-us?id=<entry id>` removes one entry. Only a signed-in member of that household.

## How the site hides deals

On the Deals page, a deal is hidden when it matches an entry:

1. **Same product name.** Names are compared after normalizing: lower case, no accents or punctuation, and the ad
   filler words *select, assorted, variety, varieties, size(s), pack(s), each, ea* removed. So
   "Campbell's Chunky soup, select" and "Campbells Chunky Soup" match.
2. **Same item key, only if the entry came from a list item** (`source: "list"`). Tapping Not for us on a plan line,
   such as "Canned soup", hides deals pinned to or matched with that plan line.
   An entry tapped on a deal card (`source: "deal"`) matches by product name only. For example, a Colgate deal maps to
   the "Toothpaste" plan line, but marking Colgate should not hide Crest.

A deal tapped on the page stays visible, dimmed, with an **Undo**, until the page is opened again. Deals already on the
list when the page opens are hidden, and a line says how many are hidden.

## Rules for the daily deals check

Before posting a household's deals (`PUT /api/admin/deals`; see `docs/deals-api.md`):

1. Read `GET /api/households/<id>/not-for-us` for that household with its read token.
2. Drop any candidate deal that matches an entry by the site's rules above (same normalized product name, or same item
   key when the entry's `source` is `list`).
3. Also drop **close equivalents**:
   - the same brand and product in another size, count or pack, e.g. "Great Value Long Grain Rice 20 lb" and
     "Great Value Long Grain Rice 5 lb";
   - the same product at another store, or with ad wording such as "select varieties" or "2 for $5";
   - a different flavor of the same product line, **only when** the reason says so (e.g. "don't like Campbell's
     Chunky") or the entry has no flavor. If the reason names one flavor ("too salty", "not the chicken one"), keep the
     other flavors unless they are clearly the same.
   - Do not treat a whole category as a close equivalent. "Colgate toothpaste" does not mean all toothpaste.
4. When unsure, leave the deal out and mention it in the routine's report, so Adult 1 can decide.
5. Never delete or change entries in the Not for us list. Only household members add or remove them on the site.
6. Keep the long shelf-life rule: only long shelf-life products are featured until 2028.

## Storage

New table, created with `CREATE TABLE IF NOT EXISTS` on first use. Nothing existing is altered.

```sql
CREATE TABLE IF NOT EXISTS not_for_us (
  id TEXT PRIMARY KEY,
  household_id TEXT NOT NULL,
  item_key TEXT,
  product_name TEXT NOT NULL,
  brand TEXT,
  store TEXT,
  url TEXT,
  reason TEXT,
  added_by TEXT,
  created_at INTEGER NOT NULL,
  source TEXT
);
CREATE INDEX IF NOT EXISTS not_for_us_household ON not_for_us (household_id, created_at);
```
