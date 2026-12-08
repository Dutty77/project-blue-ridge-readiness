# Project Blue Ridge Readiness

A week-by-week food, health and gear preparedness plan for your household. Food is about $50 a week; health and hygiene is another $50 a week. This is the scrubbed public starting point for the paid app; it ships with one example household (`demo`).

Prices were checked December 4, 2026. The site does not invent a price. A line marked **Estimate** was a planning figure in that check, not a shelf tag. **Listed** means the price was seen in search results. **Verified** means a product page was opened.

## Run it locally

```bash
npm install
npm run dev
```

Next prints the local address when the dev server starts.

```bash
npm test
npm run build
```

## How the checks are saved

Check marks and shelf counts are saved in two places:

1. On the website, in a file named `.progress/family.json`, so every phone using this server sees the same list. There is no login. The family word is the only gate.
2. On the phone or computer itself, so a check is not lost if the shared save fails.

Use **Export progress** on the home page to download `blue-ridge-readiness-progress.json`. Another person can **Import a file** to merge that copy. Newer edits win, one line at a time.

If you deploy this to a host with a read-only disk (a plain Vercel site is like that), the shared file will not stick. Checks still stay on each phone, and export/import is how you move them. A lasting shared list needs a host that can write a file, or a small database. This copy uses the file because it needs no account and no paid service.

## Update the lists each week

The lists live in `data/`. Replace a file and refresh the site. You do not edit the React pages to change a price.

| File | What it is |
| --- | --- |
| `data/plan.md` | Goal, how to use the site, storage, buy order, timeline, nutrition, the dog, EBT and the OTC card |
| `data/food.json` | Food categories, each with items (`pack_price`, `est_year_cost`, `price_status`), plus `gear` |
| `data/health.json` | Health categories, `optional_benefits`, `children_optional`, `optional_extras`, and `dog` |
| `data/weekly-food.json` | 52 weeks. People spend is `est_cost`. Dog lines are `dog_items` and `dog_cost` |
| `data/weekly-health.json` | 52 weeks, same cost fields, including pantry gear |
| `data/meals.md` | 15 pantry meals |
| `data/stores.md` | Local stores, Food City, the Church online store, EBT and the OTC card |

The banner reads `priced` from `data/food.json`. Change that field when you replace the files.

A week looks like this. Keep these field names:

```json
{
  "week": 1,
  "date": "2027-01-01",
  "theme": "Grains & starches + Canned meat & fish",
  "items": [],
  "est_cost": 49.73,
  "cumulative": 49.73,
  "dog_items": [],
  "dog_cost": 0,
  "est_cost_with_dog": 49.73,
  "note": ""
}
```

Replace the JSON and markdown as they are. Do not rename fields. Do not run `scripts/build_data.py`. That script is an old draft and would overwrite these lists.

Before January 1, 2027, the site opens Week 1 and marks it **Coming up**. After the week of December 24, 2027, it stays on Week 52.

## Accounts

Each household has its own portal and its own family code, listed in `data/access.json`. A person picks a username and a password. There is no email. Passwords are stored as scrypt hashes. The browser keeps an httpOnly session cookie for 30 days. On an https host the cookie is marked Secure.

Everyone signed in to a household shares that household's checklist. Each check records the username of the person who set it.

With no Turso environment variables, the app uses a SQLite file at `.data/blue-ridge.sqlite`. When `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` are set, the same tables are stored in Turso. Photos are JPEG bytes kept in that database, not on disk.

## A permanent public address

See `DEPLOY.md` for the Vercel Hobby and Turso commands. The short version is: create a Turso database, run `npm run db:migrate` with its URL and token, set those two variables on the Vercel project, then `vercel deploy --prod`. No session secret is required.

## Don't need

Every item on the food, health, gear, power, pets and livestock lists has a **Don't need** button. Tapping it removes the item from the lists, totals, cost meters, weekly plan, deals matching and the spreadsheet. The item moves to a **Removed items** section at the bottom of that page, where **Put back** restores it.

- Stored per household in the `item_hidden` table (household, base key, who, when). Keys look like `food:x`, `health:x`, `gear:x`, `power:pwX`, `livestock:x`, `dogfood:x`, `doghealth:x`; weekly lines map to their base key.
- API: `GET/POST/DELETE /api/households/<id>/hidden` (signed-in family members only).
- Livestock removals also apply to partner households that share the same flock.
- The spreadsheet export has a **Removed** sheet (CSV: `?sheet=removed`).
- Removing never deletes the original list data, so Put back is always safe.

## I bought stuff (receipts)

Every household page has an **I bought stuff** button. It opens a sheet with Scan receipt (several photos per receipt, saved as a pending receipt for your assistant), Snap item and Type it (the additions flow). Items show under **Just added** on the home page and the I bought page, where anyone can tap Fix to change the name, count or kind, or remove it (which reverses the count). Every list item has big − / + buttons for the have count. Admin endpoints and the processing procedure are in `docs/receipt-processing.md`.
