# Receipt processing (assistant routine)

Family members tap **I bought stuff → Scan receipt** and send 1–12 photos of a receipt (with an optional store and date). Each upload is saved in Turso as a **pending** receipt (`receipts` + `receipt_images`, with the uploader's username). The house page shows "Adding soon" until it is processed.

The routine reads each pending receipt, posts the line items, and the site does the rest: it matches each line to the household's lists (same logic as typed additions), bumps the have count or checks the item off, logs a purchase (price, store, receipt date) for the spreadsheets, and shows the item under **Just added** on the house page, where the family can fix or remove it.

## Auth

Every admin call needs `Authorization: Bearer <HELP_ADMIN_TOKEN>`. Read the token from the `HELP_ADMIN_TOKEN` environment variable. Never print it, log it or paste it anywhere.

Base URL: `https://blue-ridge-readiness.vercel.app`

## Endpoints

| Method | Path | What it does |
|---|---|---|
| GET | `/api/admin/receipts?status=pending` | Receipts waiting (oldest first). `status` = `pending` (default), `done`, `unreadable` or `all`; optional `household=<id>`. Each has `id, householdId, by, store, date, status, note, imageCount, at, imageUrls[], detailUrl`. |
| GET | `/api/admin/receipts/<rid>` | One receipt plus `imageUrls`, `items` already posted, `categories`, and the household's `catalog` (`key, name, list, section, kind`) for picking `matched_key`. |
| GET | `/api/admin/receipts/<rid>/images/<idx>` | One photo (JPEG bytes). `idx` starts at 0, in the order the family took them (top of the receipt first). |
| POST | `/api/admin/receipts/<rid>/items` | Post the parsed lines (below). Marks the receipt `done` when every line saved. |
| POST | `/api/admin/receipts/<rid>/status` | `{"status": "done" \| "unreadable" \| "pending", "note": "..."}`. `unreadable` shows on the house page with the note and a Retake button. |
| DELETE | `/api/admin/receipts/<rid>?items=1` | Delete a receipt and its photos. With `items=1` it also removes the items it added and reverses their counts. (Testing and mistakes only.) |
| GET/POST/DELETE | `/api/admin/additions` | Existing: sort photo-only additions (unchanged). |

### POST items payload

```json
{
  "items": [
    { "name": "Great Value long grain rice 20 lb", "qty": 2, "unit": "bags", "category": "food",
      "price": 23.14, "store": "Walmart", "matched_key": "food:rice", "flagged": false, "note": "" },
    { "name": "Band-Aid assorted", "qty": 1, "category": "health", "price": 5.47, "flagged": true,
      "note": "Line was smudged; price is a guess" },
    { "name": "Paper towels", "qty": 1, "category": "other", "price": 6.98, "matched_key": null }
  ],
  "replace": false,
  "note": "Skipped tax and the bag fee"
}
```

- `name` (required), `qty` (default 1), `unit`, `price` (what was paid for that line, in dollars), `store` (defaults to the receipt's store).
- `category`: one of `food, water, preservation, gear, power, health, pets, livestock, other, unsure`. It narrows which lists the name is matched against.
- `matched_key` (optional): a `catalog[].key` such as `food:rice`, `health:h00`, `gear:p024`, `power:pw010`, `dogfood:x`. Leave it out to auto-match by name and category. Send `null` to force **My Additions** (no match).
- `flagged: true` for any line you could not read with confidence. The family sees a **Please confirm** badge and can fix it or tap Looks right.
- `replace: true` removes items posted earlier for this receipt (reversing their counts) before adding these. Without it, a second post to the same receipt returns **409** so nothing is counted twice.
- Response: `{receipt, results: [{ok, id, name, status: "matched"|"added", matchedKey, matchedName, message, error?}], saved, failed}`. If any line failed, the receipt stays `pending`; fix those lines and post again with `replace: true`.

What a matched line does:
- Food, health and pet lists (`kind: "have"`): adds `qty` to the have count.
- Gear, power and livestock (`kind: "check"`): checks the item off and adds `qty` to its count (`<key>:n`).
- Every line: an `additions` row (source `receipt`, with `receipt_id`, price, store, flagged) and a `purchases` row (source `receipt`, dated noon ET on the receipt date, or the upload time). Both appear in the spreadsheets (Added items and Purchases sheets) and in `export.json` (`additions[]` and `receipts[]`).

## Step-by-step procedure for the routine

1. `GET /api/admin/receipts?status=pending`. If the list is empty, stop.
2. For each receipt (oldest first):
   1. `GET /api/admin/receipts/<rid>` for the photos and the household's catalog.
   2. Download every `imageUrls[i]` (with the bearer header) and read them in order as one receipt. Parts may overlap; do not count a line twice.
   3. If the photos are too blurry, cut off or not a receipt: `POST /status` with `{"status":"unreadable","note":"<one friendly sentence on what to retake>"}` and go to the next receipt.
   4. Build one line per purchased item. Skip tax, totals, subtotals, payment, change, coupons and bag fees (put discounts into that item's price). Multiply quantity lines (`2 @ 3.48`) into `qty: 2, price: 6.96`.
   5. Pick `matched_key` from the catalog when you are sure. Otherwise leave it out (auto-match) and set `category`. Use `null` for things clearly not on any list.
   6. Set `flagged: true` on any line whose name, quantity or price you had to guess, and say why in `note`.
   7. `POST /api/admin/receipts/<rid>/items` with all lines. Check `failed == 0` and `receipt.status == "done"`. If something failed, correct those lines and resend everything with `replace: true`.
3. Report a short summary: receipts done, items added, items flagged, receipts marked unreadable.

## Family-side endpoints (for reference)

Signed-in members of the household only (session cookie):
- `POST /api/households/<id>/receipts`: multipart, `photos` (1–12 JPEGs, each under 300 KB; the app compresses them to grayscale on the phone), `store`, `date` (`YYYY-MM-DD`).
- `GET /api/households/<id>/receipts`: their receipts and statuses.
- `DELETE /api/households/<id>/receipts?id=<rid>`: withdraw a pending or unreadable receipt.
- `PATCH /api/households/<id>/additions`: `{id, name?, qty?, category?, confirm?}` fixes a logged item (reverses the old count, re-applies the new one, clears Please confirm).
- `DELETE /api/households/<id>/additions?id=<addId>`: removes an item and reverses its count.

## Test cleanup helper

`DELETE /api/admin/marks?household=<id>&key=<key>&by=<username>` deletes one mark row only if it was last set by that username. Use it only to remove marks a throwaway test account (or your assistant, for that test account's receipt) created.

## Food by macros checklist (added Dec 8, 2026)

Nothing about posting receipt lines changed: the routine still posts to `/api/admin/receipts/<id>/items` with the same fields,
and lines still match and count on the lists exactly as before.

New, read-only for the routine: after lines are posted, Inventory > Food by macros shows a "Check receipt items" button.
The household ticks which lines are for the stockpile, fixes misread names, counts, calories and the subcategory, then taps Save.
Only then are ticked lines saved as products in `pantry_items` (with `receipt_id` and `addition_id`); every line's choice is kept in
`pantry_receipt_lines`. A line the routine matched to the food list keeps its food list count and is not counted twice.
Removing a receipt or a line with the existing admin endpoints does not remove products the household already saved.

