# Jars, jar supplies, and meat & game

Built Dec 5, 2026 for two requests: food kept in mason jars, and bulk meat and game.

## What households can do

- **Count by jars** anywhere a household logs a food amount: the "Count jars" button on every food card (Inventory) and every weekly food line, the "Count by jars" switch in **I bought stuff > Type it**, and the Fix editor in Just Added.
  - Jar sizes: half-pint (8 fl oz), pint (16), quart (32), half-gallon (64). A jar count, plus "how full" (full, about 3/4, about 1/2).
  - The app converts to the item's own unit (usually lb) and then to the item's packs, and **saves both**: the jar entry (`12 quart jars, about 12.9 lb`) and the converted packs in the household's have mark. The converted amount counts toward plan progress and the leaderboard (those read the same marks and purchase log).
  - Foods without a published density (popcorn, coffee, freeze-dried, nuts, anything unlisted) ask for **the weight of one jar**. Items counted in #10 cans, pouches or sets ask "how many of the item's unit is one jar worth". Until that is given the jar entry is saved but marked "not counted yet".
  - **Home-canned in the jar** (items counted in cans): jar size is compared with the can size printed on the plan line (1 fl oz of jar treated as 1 oz of food, an estimate).
  - Oil is counted by volume (128 fl oz per gallon).
- **Jars, bands and lids on hand** (Food Preservation, every household): half-pint, pint, quart and half-gallon jars; regular and wide bands; regular and wide flat lids. Lids are labeled single-use for canning; jars and bands reusable. Tracking-only counts (no yearly target, so plan totals do not move). Shows how many of each jar size currently hold food (from jar entries).
- **Meat & game** (Inventory food tab, plus "I bought stuff > Meat & game"): kind (beef, pork, chicken, turkey, venison, wild hog, fish, other game), pounds or packages x pounds each, optional cuts, storage (frozen, pressure-canned in jars, jerky/dehydrated, cured/smoked, freeze-dried), optional date processed.
  - Counts toward the **canned meat & fish plan items** (tuna, chicken, spam...), split in proportion to each item's yearly target in pounds. 1 lb packaged counts as 1 lb. Jerky counts 4 lb raw per finished lb (FSIS). Pressure-canned can be entered as jars (jar size x count; estimated from jar volume the way cans are labeled) or as exact pounds that went in.
  - Shelf-life hint with a use-first-by date when a date processed is given. Sources below. Where no official figure exists (fish in the freezer, home cured/smoked, freeze-dried) no date is shown.
  - Frozen meat is flagged **at risk in a long blackout** (full freezer about 2 days, half-full about 1 day, FSIS) with a link to the blackout power planner and the "Large upright freezer (for meat)" appliance. It is a link and a prompt only: the planner has no way to preload an appliance from outside, and its files were being deployed by another job.

## Files

New (nothing in the content team's other shared files was edited; `stores.json` untouched):

- `data/shared/jar-densities.json` - jar sizes, fills, density rows with sources, ask-for-weight foods. Copy in the store's `shared/`.
- `data/shared/jar-supplies.json` - jar, band and lid items. Copy in the store.
- `data/shared/meat-game.json` - types, cuts, storage methods, FSIS freezer chart lines, canned/jerky/blackout figures with sources. Copy in the store.
- `lib/jars.ts`, `lib/meat.ts` - pure conversion, shared by the browser preview and the server.
- `lib/stock.ts` - server planning (match plan item, validate input).
- `components/jar-kit.tsx`, `components/meat-kit.tsx` - UI.

Changed (additive): `lib/additions.ts` (jar/meat on `Addition`, allocation revert), `app/api/households/[id]/additions/route.ts` (POST `jar`/`meat`, PATCH `jar`/`meat`), `lib/db.ts` (two new nullable columns on `additions`: `jar_json`, `meat_json`, added by the existing ALTER loop), `lib/catalog.ts` (jar supplies in the catalog), `lib/add-categories.ts` (Meat & game), `components/bought.tsx`, `just-added.tsx`, `add-view.tsx`, `inventory-view.tsx`, `shop-row.tsx`, `app/globals.css`.

## How it ties into existing machinery

Jar and meat entries are `additions` rows, so Just Added, Fix, Remove and the purchase log all work. Remove or edit reverts the exact packs that were added (`matched` have mark for jars; the saved allocation list for meat), so nothing double counts.

## Densities (grams per US cup, measuring-cup basis)

Every row's source is in `jar-densities.json`. USDA FoodData Central (SR Legacy) unless noted.

| Food | g/cup | Source |
|---|---|---|
| Elbow macaroni | 122 | FDC 169736, 1 cup elbows |
| Spaghetti (broken) | 91 | FDC 169736, 1 cup spaghetti |
| Penne / rotini / shells / farfalle | 95 / 96 / 64 / 81 | FDC 169736 |
| White rice, long / medium grain | 185 / 195 | FDC 168877 / 168879 |
| Brown rice | 185 | FDC 169703 |
| Rolled oats | 81 | FDC 173904 (King Arthur lists old-fashioned at 89, about 10% higher) |
| Quinoa | 170 | FDC 168874 |
| Hard red wheat berries | 192 | FDC 168890 |
| All-purpose flour | 125 | FDC 168894 |
| Whole wheat flour | 113 | King Arthur ingredient weight chart (USDA has no cup weight) |
| White sugar / brown (packed) / powdered | 200 / 220 / 120 | FDC 169655 / 168833 / 169656 |
| Nonfat dry milk, regular / instant | 120 / 68 | FDC 170877 / 172196 |
| Whole milk powder | 128 | FDC 173454 |
| Cornmeal, degermed / whole-grain | 157 / 122 | FDC 168867 / 169697 |
| Pinto / black / navy / kidney / great northern | 193 / 194 / 208 / 184 / 183 | FDC 175199 / 173734 / 173745 / 173744 / 175190 |
| Lentils / split peas | 192 / 196 | FDC 172420 / 172428 |
| Salt | 292 | FDC 173468 |
| Honey | 339 | FDC 169640 |
| Peanut butter | 270 | King Arthur chart (135 g per 1/2 cup) |
| Vegetable shortening | 205 | FDC 173584 |
| Raisins | 145 | FDC 168165 |
| Potato flakes | 60 | FDC 170445 |
| Dehydrated onion / carrot / apple | 56 / 74 / 60 | FDC 170002 (14 g per 1/4 cup) / 170500 / 173931 |

Ask-for-jar-weight (no published cup density worth trusting): popcorn kernels (labels range about 120 to 260 g per cup), coffee/tea, freeze-dried foods, nuts, anything not listed.

Notes: "full" means the nominal jar capacity; a jar that is shaken or tapped can hold a bit more than a measuring cup does, so results are "about". Results use cups of space = fl oz / 8.

## Meat and game sources

- Freezer quality times (0 °F): USDA FSIS, Freezing and Food Safety, Freezer Storage Chart (updated Aug 9, 2024). Ground meat 3 to 4 months; roasts, steaks or chops 4 to 12; bacon and sausage 1 to 2; poultry whole 12; poultry parts 9; wild game uncooked 8 to 12. Stew meat uses the roast line. Ground poultry and ground game use the ground-meat line (the chart has no separate line) to stay on the safe side. Fish is not on the chart: no date shown. When several cuts are picked, the shortest line wins (use soonest). Frozen food held at 0 °F stays safe indefinitely; the dates are for quality.
- Power outage: FSIS (same page, and Keeping Food Safe During an Emergency): a full freezer keeps about 2 days with the door shut, half-full about 1 day; discard food above 40 °F for more than 2 hours.
- Pressure-canned meat: NCHFP "Storing Home Canned Foods" and USDA/NIFA "Canning Meat, Poultry and Game": store cool, dark, dry; best quality within about 1 year; pressure canning only. Neither source gives pounds of meat per jar, so jars-only entries estimate from jar volume and say so.
- Jerky: FSIS "Jerky and Food Safety": about 1 lb raw makes about 4 oz jerky; home-dried jerky about 1 to 2 months at room temperature (UKY Extension FCS3-594 agrees), refrigerate or freeze to keep longer.
- Cured/smoked and freeze-dried: no single USDA time; the app says so.

## Decisions for Adult 1

1. Popcorn, coffee, freeze-dried and nuts ask for one jar's weight; no cup density was invented.
2. The plan has no fresh-meat line, so meat credit goes to the canned meat & fish items (tuna, chicken, spam). A big deer can push those past 100% (the progress bars cap at 100%).
3. "Full" is nominal jar capacity, so results lean a little high for tightly packed dry goods.
4. Home-canned jars of items counted in cans are an estimate (1 fl oz of jar = 1 oz of food).
5. The power-planner connection is a prompt and link, not an automatic freezer load.
6. Existing plan lines for pint/quart jar cases and lids+bands are unchanged; the new jar/band/lid block is a separate tracking-only count.

## Tests

`node /workspace/blue-ridge-readiness-e2e/jars-meat-e2e.mjs` (local: `ADMIN=local-throwaway-admin`; preview: `BASE=<preview url>` with the real admin token file). Uses `e2etest*` users, removes every addition it makes (which reverts marks and purchases), deletes only marks that did not exist before, then the user. `jars-shots.mjs` takes the phone screenshots.
