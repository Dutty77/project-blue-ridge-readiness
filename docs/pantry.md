# Food by macros (Inventory > Food tab)

The household's real products, grouped by macro (Carbs, Protein, Fat, Meals and flavor), then subcategory, then product.

## Where the data lives

Turso (the live database), in three additive tables created by `lib/db.ts` (`CREATE TABLE IF NOT EXISTS`, so nothing old changes):

- `pantry_items`: one row per product per household (name, brand, size, count `qty`, calories and carbs/protein/fat grams per package,
  servings, subcategory `sub`, UPC, Open Food Facts photo and link, `nutrition` = off / est / mine, `source` = typed / scan / receipt,
  `receipt_id`, `addition_id` and `list_key` when it came from a receipt line, `added_by`, `updated_by`, times). A count of 0 hides the row.
- `pantry_log`: every count change (who, when, how much, how).
- `pantry_receipt_lines`: the household's choice for each receipt line (`added` or `skipped`), so a line is only asked about once.

Code: `lib/pantry.ts` (server), `app/api/households/[id]/pantry/route.ts` (signed-in members of that household only),
`components/pantry-view.tsx` (the page section), `lib/off.ts` (Open Food Facts lookups, run in the browser, no key).

## Totals

- On hand = calories on the food list (the counts typed on the list, as before) + products in this table that are not linked to a food list line.
  A product saved from a receipt line that the receipt routine already matched to the food list is shown, but not counted twice.
- The year goal is the household's daily targets from the Profile answers (`lib/household-needs.ts`, same as "Daily food targets") × 365,
  or the food plan total when no people are entered. Macro gram goals come from the same targets.
- The Calories card at the top of Inventory now adds the product calories too.

## Free and Premium

Typing brand, product and count (with an optional Open Food Facts search for photo and nutrition) is free.
Barcode scanning (BarcodeDetector, or `@zxing/browser` as a fallback, plus Open Food Facts) is labeled Premium. It is a label only; nothing is charged or locked.

## Test clean-up

`GET` / `DELETE /api/admin/pantry?username=<name>` (admin token) counts or removes the products, count history and receipt choices a test account made.
