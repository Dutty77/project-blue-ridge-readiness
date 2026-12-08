# Garden Seed Bank

Page: `/h/<household>/seeds` (all six houses). Data: `data/shared/seed-bank.json` (regions `piedmont_nc`, `blue_ridge_va`, `southeast_tx`, `se_pa`; houses map to regions in `household_region`).

- Crops (vegetables, fruit, legumes, grains, herbs) and plants (fruit and nut trees, berries, edible and medicinal perennials) with regional varieties, planting windows, seed viability and sourcing.
- Cannabis seeds are on every house's list with the state's legal note, and are excluded from deal alerts (`excludeFromDeals`) and from pricing.
- Profile questions `crops_we_eat` and `plants_we_want` (section `garden_seeds`) trim the list; unanswered shows everything. The questions are injected from the catalog at load time (`withSeedBankQuestions` in `lib/households.ts`), so a re-sync of `questions.json` cannot drop them.
- Check-offs use keys `seedbank:<id>` and log as purchases; items can be hidden like other lists. Not part of leaderboard scoring.
- Prices: JSON price first, overridden by verified prices in the `seed_prices` table. See `docs/seed-prices-api.md`.
