# Scrub notes: base family app to Project Blue Ridge Readiness (first draft)

This bundle is a scrubbed copy of the base family's Next.js prep app. It is the starting point for the public paid app "Project Blue Ridge Readiness". The base app is still changing, so this copy is a first draft. To re-make it from newer source, run:

    /workspace/blue-ridge-bundle/scrub.sh <newer-source-path>

That script reads the source, rebuilds the working copy, runs `npm ci`, `npm run build` and the tests, removes build output, writes the tarball, and runs the final family-name search. It never deploys anything.

## What was left out of the copy
- `node_modules/`, `.next/`, `.vercel/`, `.git/`, any `.env*` file (the source has `.env.local`; it was not opened or copied), `*.tsbuildinfo`, `design-src/`, `design-preview/`, `V35-NOTES.md`.
- No local database files (`.sqlite`, `.db`, `.data/`) or `uploads/` were in the source. The copy step excludes them anyway.
- The secrets folder and all Turso/Vercel tokens were not opened or copied. Docs that pointed at files in the secrets folder now name the environment variables instead (`DEALS_ADMIN_TOKEN`, `HELP_ADMIN_TOKEN`).

## Family data removed or replaced
- `data/access.json`: replaced with one clearly fake household (`demo`, "Demo Household", "Example Town, USA", code `demo-join-code`, readToken `demo-read-token-not-a-secret`).
- `data/households/`: all six family household folders were deleted. They are replaced by `data/households/demo/`, which holds the food, health, weekly-food, weekly-health and gear lists from one family household plus another family's livestock block (with `shared_with` emptied). Private `answers.json` files were not copied. `data/households.json` has one demo entry.
- `data/shared/stores.json`, the benefits-program data file and the family homestead file in `data/shared/`: deleted. The benefits-program feature was for one family household only and is removed (its panel component, lib module and doc were deleted).
- `data/plan.md` and `data/stores.md`: rewritten generically. The stores file is now a store-type checklist with online, EBT and OTC notes.
- Per-household keys inside shared JSON (power planner, defense, questions, seed bank, etc.) are collapsed to `demo`. Region ids named after family locations are renamed to neutral ones (`blue_ridge_va`, `southeast_tx`; `piedmont_nc` and `se_pa` are unchanged).
- Names, places and household ids from the family were replaced with neutral placeholders: Adult 1, Adult 2, the child, Buddy (the dog), Demo Household, Example Town. Old URL aliases for family households were removed from `middleware.ts`.
- Known facts about specific houses, appliances, children and pets in `lib/power.ts`, `lib/defense.ts`, `lib/storage-space.ts` and `lib/bathroom-compost.ts` were emptied or made generic. Defense `local_stores` (store addresses and phones) were cleared.
- `DEPLOY.md`: the table of family codes is replaced by a "Household codes" section that explains the demo placeholders.
- Branding: the old app name is now "Project Blue Ridge Readiness". `package.json` name is `blue-ridge-readiness`, and the manifest and script title are updated. The look is unchanged. App icons show a can labeled "PREP", which is generic and kept.

## How sign-in works today
- Households are predefined in `data/access.json` and loaded at startup by `lib/households.ts`, so that file must exist. Each household has a family `code` and a `readToken`.
- Sign-up (`/api/auth/signup`) asks for a username (3–20 letters or numbers), a password (8+ characters) and the household code. It attaches the new user to that household. No email is collected.
- Passwords are hashed with scrypt. A session is a random id stored in `sessions` (30 days) and sent in the `drp_session` cookie (httpOnly, Secure on https).
- The `readToken` (as `Authorization: Bearer …` or `?token=`) allows read-only export and the nightly snapshot (`lib/sheet-access.ts`).
- `lib/family.ts` `FAMILY_CODE` is now `change-me`. It is only used by `familyCodeMatches()` in `lib/passwords.ts`, which nothing calls.
- Admin routes check `HELP_ADMIN_TOKEN` / `DEALS_ADMIN_TOKEN` from environment variables.
- For the public paid app, the coder needs open sign-up, one household per buyer, and subscriptions/upgrade. None of that exists yet.

## Data storage
- `lib/db.ts` uses Turso when `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set. Otherwise it uses local SQLite at `.data/blue-ridge.sqlite`.
- `migrate()` runs on the first `getStore()`. It creates the tables: users, sessions, marks, marks_v2, profiles, photos, household_files, household_updates, household_access, help_questions, additions, deals, item_hidden, purchases, receipts, receipt_images, seed_prices, idempotency_keys, item_notes, not_for_us, leaderboard_settings, leaderboard_firsts, leaderboard_snapshots.
- `scripts/db-migrate.ts` (`npm run db:migrate`) creates the schema and seeds `household_access` and `household_files` from `data/`.
- Use a new Turso database and a new Vercel project for the public app.

## Main features and pages
- Household home `/h/[id]` with tabs: food/week, health, gear, livestock, dog, seeds, power and the blackout power planner, defense, stores, meals, inventory (CSV/XLSX import/export), photos, deals, binder (printable), library, search, add items, help, profile, leaderboard.
- Macro preview (`/preview/macros`), storage space, install (PWA, service worker `public/sw.js`).
- Purchases and receipts (receipt image upload and item matching), item notes, "not for us", hidden items, progress marks.
- API: `/api/auth/*`, `/api/households/[id]/*`, `/api/purchases`, `/api/progress`, `/api/leaderboard`, `/api/help`, `/api/admin/*`.

## Left in on purpose
- Public names: book authors (e.g. "Southeast Foraging, Chris Bennett", "SAS Survival Handbook, John 'Lofty' Wiseman", "Primitive Technology, John Plant") and photo credits (James St. John, John Phelan, John Brighenti, USDA photo by Scott Bauer).
- "Ruger" as the firearm brand (Ruger 10/22, Ruger American). "Wood ash" is chicken dust-bath mix. Poison control 1-800-222-1222 is the national number.
- Generic "parents" wording in legal/help text.

## For the coder to check
- "EffGee" / "BugOut" / "PBR" (the teammate bots) were replaced everywhere: "Ask EffGee" became "Ask for help", other EffGee mentions became "your assistant", and BugOut / PBR became "the content team". The data key `notes_for_effgee` became `notes_for_admin`.
- The demo household is one example with two adults, a young child and a dog. Personalization fields are partly filled for that demo.
- All five of today's updates are in this bundle: tier labels ("Buy first / Buy next / Buy later"), folding category groups on Inventory/Week/Gear, product photos (thumbnails, `public/thumbs/`), the household location filter with Maps links (`lib/location*.ts`, `lib/maps.ts`, `components/location-control.tsx`, `components/maps-links.tsx`), and Food by macros in the Inventory > Food tab (`lib/pantry.ts`, `components/pantry-view.tsx`, Add food, barcode scanning labeled Premium, receipt checklist).
- The location filter's four known areas had ids and names taken from the family's towns. They were renamed to neutral regional ids and nearby public towns: `thomasville` -> `piedmont_nc` ("High Point, NC"), `speedwell` -> `blue_ridge_va` ("Wytheville, VA"), `conroe` -> `southeast_tx` ("The Woodlands, TX"), `mannheim` -> `se_pa` ("Lancaster County, PA"). The area ZIP lists are unchanged, so a ZIP still picks the right area, but typing one of the family town names no longer matches a known area. The per-household starting-area map `HOUSEHOLD_AREA` now has one entry, `demo` -> `piedmont_nc`. `scripts/test-location.ts` was rewritten to match. The family store list `data/shared/stores.json` is still removed, so for a known area the Stores page shows online stores only (existing behavior).
