# Hunting & Defense (v8)

Source: `data/shared/defense.json` (the content team; replaced on every re-sync). Page: `/h/[id]/defense`.

- `lib/defense.ts` resolves each item per household: `fit` (fits / maybe / no from `applies_if`, incl. `members` + `field: member_is_child` + `equals`), `owned`, `dupOf` (`also_in` → the Gear key, so a tick counts once), alternatives and `count_in_totals: false` (shown, never totalled), `optional` (behind the "Defense systems" toggle, own total line), `ffl_required` (FFL badge) and state hiding.
- Virginia: df016 and df029 hidden (explicit list); state_notes shown on df045 and df046. Generic rule: hide when `states` excludes the state and there is no `state_notes[state]`.
- Safe storage is the first block whenever a firearm is owned/planned or the answer is unknown. It hides only when the house said no firearms.
- The child wording ("The child is 3") was made neutral.
- The 10 `questions_suggested_new` are appended to the Profile at load time (`loadQuestions`), because `questions.json` is overwritten by re-sync. The Profile form saves with `merge: true`.
- List key is `defense:KEY` (count on `defense:KEY:n`), like `power:` / `gear:`. It feeds search, the inventory spreadsheet, the Deals match and purchase logging.
- Deals page: "Hunting & Defense" section from `summary.sale_items`, filtered per household.
- Tests: `/workspace/blue-ridge-readiness-e2e/defense-e2e.mjs BASE HOUSE COOKIE_FILE`.

## Schema (the content team, Dec 5 2026)

- Hide an item when `state_rules[state] === "do_not_buy"` (Virginia: df016 and df046). Show `state_notes` when the rule is `"note"`.
- Append `notes_by_state[state]` after generic notes, and `household_text[household]` after notes, safety rules, and question help.
- `buy_order_hint` is `[{key, name, generic_name}]`. `local_deals_all` entries have `household[]` and `state[]`.
