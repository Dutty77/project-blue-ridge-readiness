# Leaderboard

Private opt-in groups for Plus and Premium. The scoring (own-plan percent, categories, streaks, recent logging) is the original leaderboard. A household joins a group on purpose. Basic sees a lock that names Plus. Members see a chosen display name and aggregate progress. Inventory, notes, location, people, and receipts are not on the board. A household that drops to Basic or cancels is left off the standings until it upgrades.

- Page: `/h/<house>/leaderboard`. Invite link: `/leaderboard/join?code=` or `?token=`.
- Data: `GET /api/leaderboard/groups/:id` for members only. Percentages, points, streaks, and a display name.
- Code: `lib/leaderboard.ts` (scoring), `lib/leaderboard-config.ts` (defaults, point values, display names and dog flair), `components/leaderboard-view.tsx`, styles at the end of `app/globals.css`.

## Scoring (plain words)

1. **Main score = how much of your own plan is done.** Each house is measured against its own list, so a house of two and a house of three compete fairly.
2. Four sections, each worked out separately:
   - **Food**: every food line (people and dog food) with a pack target. A line counts by its yearly cost; a half-stocked line counts half (shelf count / packs needed, capped at 100%).
   - **Health**: every health line with a yearly quantity (people and dog health), same way.
   - **Gear**: the house's own gear list, priced lines only, ticked = done, weighted by price. Lines already owned are left out.
   - **Water**: the "Water" category of the gear list, scored like Gear.
   - Items marked "Don't need" are left out. Lines with no price count at the list's average price. A section only counts when the house's list has at least 3 lines in it (`SCORING.minCategoryItems`).
3. **Plan percent = the average of the house's sections.** Every 1% = 10 points (a finished plan = 1,000).
4. **Bonus points** (small on purpose, so plan percent stays the main score):
   - +2 for each different item logged in the last 7 days (up to 10 items = 20), from the purchases table (I bought stuff, deals, checklist ticks).
   - +5 for each receipt sent in the last 7 days (up to 3 = 15), unreadable receipts excluded.
   - +3 for each week in a row with at least one weekly-list box ticked (up to 10 weeks = 30). Weeks where a house's weekly lists are empty neither add nor break the streak. Streaks start at plan week 1 (Jan 1, 2027).
   - +25 for the **first house to finish a whole section** (100%). Recorded only once the season is live; it sticks even if a box is unticked later.
5. Ranked by total points; ties share a rank (1, 1, 3, 4). Tie-break order in the list is plan percent, then name.
6. Badges: "<Section> done", "First to finish <Section>", "N-week streak" (2+), "Busy shopper" (5+ items this week), "Receipt hero", "Quarter of the way" (25%), "Halfway there" (50%), "Off and stocking" (10%).

Only percentages and points leave the server. No item names, quantities, people, medications, or usernames are in the payload.

## Season and prize (admin only)

Defaults: season id `season-1`, name "Season 1: Jan to Jun 2027", 2027-01-01 to 2027-06-30, prize "Prize to be announced by Adult 1", finish line 2029-01-01. Before the season start the page says "Warm-up round" and nothing is claimed. After the end date the banner shows the winner.

Admin bearer token (same as the other admin endpoints), stored in the `leaderboard_settings` table, so no deploy is needed:

```
GET    /api/admin/leaderboard[?asof=2027-02-10]   settings, claimed firsts, standings (asof = see the board on another day, records nothing)
PUT    /api/admin/leaderboard   { "prize": "...", "seasonName": "...", "seasonStart": "2027-01-01", "seasonEnd": "2027-06-30", "finishDate": "2029-01-01", "winner": "demo" | null }
DELETE /api/admin/leaderboard?reset=settings|firsts|snapshots|final
```

Send only the fields that change. A blank `prize` goes back to the default text. `winner` (a household id) overrides the automatic winner; the automatic winner is whoever was ahead the first time the board was opened after the end date (saved as `final:<seasonId>`). To start Season 2: PUT a new `seasonId`, `seasonName` and dates (firsts are per season id). Plan percent is not reset between seasons.

## Database (additive only)

Created on first use with `CREATE TABLE IF NOT EXISTS`, nothing existing is altered:

- `leaderboard_settings (key, value, updated_at)`: the editable settings and the saved final winner.
- `leaderboard_firsts (season_id, category, household_id, achieved_at)`: who finished each section first.
- `leaderboard_snapshots (household_id, day, plan_pct, points)`: one row per house per day, refreshed whenever the board is opened. "Movers" compares with the newest snapshot at least 7 days old, so point changes appear after the first week of history; until then the page shows items logged in the last 7 days.

## Tests

`/workspace/blue-ridge-readiness-e2e/leaderboard-e2e.mjs` (`MODE=local` also tests first-to-finish claims, which must never run against the shared database), `lb-shots.sh` for screenshots. Test users are `e2etest*` and are removed afterwards; the script unticks weekly boxes before deleting marks because ticking one logs a purchase.

## Open decisions

- Power, Defense and Livestock are not in the score yet (Power is one shared list; Defense is optional). Adding Power as a fifth section is a small change.
- Some households may not have a Water section or a Gear list yet; they are scored on the lists they have. That is fair by percent, but "first to finish Gear/Water" can only be won by Example Town until the others get lists.
- Finish line is January 1, 2029 (`finishDate`).
