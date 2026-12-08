# Blackout power planner

Page: `/h/[id]/power-planner` (linked from Power and the home page: "Plan your blackout power"). Live on production (Dec 5, 2026).

- Logic and data come from the content team's store folder: `data/shared/power-planner.js` (pure `plan(input, planner, powerCatalog)`) and
  `data/shared/power-planner.json`. Re-sync both with the rest of `data/shared/` when the content team updates them. Nothing is copied into the
  app code; `components/power-planner.tsx` imports the `.js` file directly (a `fs` alias in `next.config.ts` keeps its Node-only branch out of the browser).
- The wizard follows `wizard.steps[]`: household, owned_gear, comfort, appliances, (hours folded into the appliance screen), days, budget, own/rent, fuel, sun, wind, more, result.
- Owned gear is an `owned_gear_repeater` saved as `power_owned_gear` `[{type, running_w?, surge_w?, wh?, w?, qty, fuel?}]`. Blank specs fall back to `owned_gear_types` defaults. The older `power_owned_generator_w` is still read and prefills one generator row if the repeater is empty.
- Comfort (`power_comfort`: essentials / comfortable / normal_life) is prefilled to the household default (comfortable). Results show `comfort_estimates` for all three levels and highlight the chosen one.
- Results also show what owned gear covers and `gap {runningW, surgeW, dailyWh, fuelDaysOnHand}`. If `gap.covered` or the recommended generator is `owned`, the page says "Your current generator covers it" and does not pitch a new generator. A surge-only shortfall suggests the soft-start kits `px001` / `px002` from `planner_extra_products`. The shopping list is only what is still missing. Plain-language lines come from `explain[]`.
- Answers are saved with `POST /api/households/[id]/profile` and `{ merge: true }`, which uses SQLite `json_patch` so only the keys sent change.
  New keys: `power_household`, `power_owned_gear`, `power_comfort`, `power_appliances` `[{id, qty, hours}]`, `power_custom_loads`, `power_days_offgrid`, `power_budget_total`,
  `power_fuel_pref`, `power_sun_site`, `power_cpap_make`, `power_owned_generator_w`, `power_soft_start_ac`.
  Reused: `budget_monthly_gear`, `own_or_rent`, `wind_site`, `panel_brand`, `power_already_owned`, `climate_priorities`, `water_source`.
  They appear in `export.json` under `answers`.
- Prefill order: saved answers, then `household_defaults[hh]`. `COUNTED_ONCE_AT` in the component can mark an item as shared with a neighboring household; it is empty in the public copy.
- Test: `node /workspace/blue-ridge-readiness-e2e/planner-test.mjs` (examples + household defaults) and `planner-e2e.mjs` (browser walk-through).
- Test cleanup: `GET/PUT /api/admin/profile` (admin token) reads and restores the raw stored profile row, so a test run can put a household's saved answers back exactly.
