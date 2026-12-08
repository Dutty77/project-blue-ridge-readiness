import { resolveLocation } from "@/lib/location";
import { conditionQuestions, evalCondition, type Condition } from "@/lib/conditions";

/** Hunting & Defense: data/shared/defense.json (the content team). Same item schema as power.json, plus optional, ffl_required, states, state_notes. */
export type DefenseItem = {
  key: string; name: string; generic_name?: string; pick?: string; rating?: string | null; year_qty?: number; add_more?: string; unit?: string;
  price?: number | null; est_cost?: number | null; best_store?: string; url?: string | null; price_status?: string; tier?: string; scenario?: string;
  season?: string; already_have?: boolean; notes?: string; applies_if?: Condition; also_in?: Array<{ household: string; file?: string; key: string; note?: string }>;
  alternative_to?: string | null; count_in_totals?: boolean; qty_rule?: string; sale?: Record<string, unknown> | null; optional?: boolean;
  ffl_required?: boolean; ffl_note?: string; states?: string[]; state_notes?: Record<string, string>;
  state_rules?: Record<string, "do_not_buy" | "note" | string>; notes_by_state?: Record<string, string>;
  household_text?: Record<string, string>; role?: string; caliber?: string;
  rounds_per_unit?: number; links?: Record<string, string>;
  local_deals?: Array<{ store: string; price: number | null; was_price?: number | null; url?: string | null; note?: string; price_status?: string }>;
};
export type DefenseCategory = { category: string; category_filter?: string; note?: string; items: DefenseItem[] };
export type LawTopic = { topic: string; plain: string; source?: string; extra_source?: string };
export type LocalStore = { name: string; address?: string; website?: string | null; phone?: string | null; good_for?: string[]; notes?: string };
export type DefenseHousehold = {
  name: string; state: string; known?: Record<string, unknown>; local_stores?: LocalStore[]; sizing_notes?: string[];
  buy_order_hint?: Array<string | { key: string; name?: string; generic_name?: string }>; buy_order_keys?: string[];
  state_law_key?: string; overlaps_with_existing_gear?: string[];
};
export type AmmoTarget = {
  caliber: string; role: string; load: string; minimum_rounds: number; recommended_rounds: number; price_per_box?: number | null; box_size?: number;
  price_per_round?: number | null; item: string; rationale?: string;
};
export type SaleItem = { key: string; generic_name: string; seller: string; sale_price: number; was_price: number; savings: number; pct_off: number; url: string };
export type LocalDeal = { item: string; name: string; store: string; price: number | null; was_price?: number | null; dates?: string | null; url?: string | null; price_status?: string; note?: string; household?: string[]; state?: string[] };
export type DefenseFile = {
  title: string; priced?: string; updated?: string; disclaimer: string; already_have?: string; ammo_storage_note?: string;
  rules: { four_firearm_safety_rules: string[]; toddler_proof_storage: string[]; range_and_field_basics: string[]; disclaimer: string; household_text?: Record<string, string[]> };
  ammo_targets: AmmoTarget[];
  legal_notes: { disclaimer: string; federal: { topics: LawTopic[] } } & Record<string, unknown>;
  licenses_and_hunter_ed: Record<string, { hunter_ed?: string; license?: string; orange?: string; note?: string }>;
  questions_suggested_new: Array<Record<string, unknown>>;
  households: Record<string, DefenseHousehold>;
  categories: DefenseCategory[];
  local_deals_all: LocalDeal[];
  local_deal_sources?: Array<{ store: string; url: string; status: string }>;
  summary: { sale_items: SaleItem[]; catalog_totals?: Record<string, number> };
  caveats: string[];
  notes_for_admin?: string;
  state_codes?: Record<string, string>;
};

export type Fit = "fits" | "maybe" | "no";

export const GUN_VALUES = ["handgun_9mm", "shotgun_12ga", "rifle_22lr", "deer_rifle", "ar_style", "other"];
/** Which listed gun a "firearms owned" answer covers, so an owned gun is not on the buy list. */
const OWNED_GUN_ITEM: Record<string, string> = { handgun_9mm: "df017", shotgun_12ga: "df010", rifle_22lr: "df012", deer_rifle: "df013" };

/** Preset child facts that stand in until the Profile is answered. Empty in the public copy. */
const KNOWN_CHILD: Record<string, { member_name: string; member_age: number }> = {};

/** Hide when state_rules[state] is do_not_buy (e.g. VA: df016 and df046). */
export function hiddenInState(item: Pick<DefenseItem, "state_rules">, state: string): boolean {
  return Boolean(state && item.state_rules?.[state] === "do_not_buy");
}

function appendHouseholdText(base: string | undefined, extra: string | undefined): string | undefined {
  const parts = [base, extra].map((t) => (t ?? "").trim()).filter(Boolean);
  return parts.length ? parts.join(" ") : undefined;
}

export type ResolvedDefenseItem = DefenseItem & {
  category: string;
  fit: Fit;
  openQuestions: string[];
  owned: boolean;
  ownedNote?: string;
  dupOf?: { key: string; household: string };
  isAlternative: boolean;
  /** counts toward totals now (fits, not optional, not an alternative, not a duplicate, not owned) */
  counted: boolean;
  /** would count if its answer turned out to be yes (fit is "maybe") */
  countedIfYes: boolean;
  cost: number;
  stateNote?: string;
  hiddenByState: boolean;
  isStorage: boolean;
};

export function stateOf(file: DefenseFile, householdId: string, rawAnswers?: Record<string, unknown>): string {
  if (rawAnswers) {
    const loc = resolveLocation(householdId, rawAnswers);
    if (loc.defenseState) return loc.defenseState;
  }
  return file.households[householdId]?.state ?? "";
}

function gunsOwned(answers: Record<string, unknown>): string[] {
  const v = answers.firearms_owned;
  return Array.isArray(v) ? v.map(String).filter((x) => GUN_VALUES.includes(x)) : [];
}

export function resolveDefense(file: DefenseFile, householdId: string, rawAnswers: Record<string, unknown>) {
  const answers: Record<string, unknown> = { ...rawAnswers };
  const child = KNOWN_CHILD[householdId];
  if (child && (answers.members === undefined || answers.members === null || (Array.isArray(answers.members) && !answers.members.length))) {
    answers.members = [{ ...child, member_is_child: true }];
  }
  const loc = resolveLocation(householdId, answers);
  const state = loc.defenseState || stateOf(file, householdId);
  const owned = gunsOwned(answers);
  const ownedItems = new Set(owned.map((g) => OWNED_GUN_ITEM[g]).filter(Boolean));
  const items: ResolvedDefenseItem[] = [];
  for (const category of file.categories) {
    for (const item of category.items) {
      const result = evalCondition(item.applies_if, answers);
      const fit: Fit = result === true ? "fits" : result === null ? "maybe" : "no";
      const openQuestions = result === null ? [...conditionQuestions(item.applies_if)].filter((q) => answers[q] === undefined || answers[q] === "" || answers[q] === null) : [];
      const dup = (item.also_in ?? []).find((e) => e.household === householdId);
      const isAlternative = Boolean(item.alternative_to);
      const rule = state ? item.state_rules?.[state] : undefined;
      const stateNote = rule === "note" && state ? item.state_notes?.[state] : undefined;
      const hiddenByState = hiddenInState(item, state);
      const notes = appendHouseholdText(appendHouseholdText(item.notes, state ? item.notes_by_state?.[state] : undefined), item.household_text?.[householdId]);
      const isOwned = item.already_have === true || ownedItems.has(item.key);
      const base = item.count_in_totals !== false && !isAlternative && !dup && !isOwned && !item.optional && !hiddenByState;
      const cost = Number(item.est_cost ?? item.price ?? 0) || 0;
      items.push({
        ...item,
        notes,
        category: category.category,
        fit,
        openQuestions,
        owned: isOwned,
        ownedNote: ownedItems.has(item.key) ? "You said you already own this kind of gun." : undefined,
        dupOf: dup ? { key: dup.key, household: dup.household } : undefined,
        isAlternative,
        counted: base && fit === "fits",
        countedIfYes: base && fit === "maybe",
        cost,
        stateNote,
        hiddenByState,
        isStorage: category.category_filter === "firearm_safe_storage",
      });
    }
  }
  const visible = items.filter((i) => !i.hiddenByState);
  const totals = { essential: 0, next_tier: 0, full_self_sufficiency: 0, all: 0, ifYes: 0, optional: 0 };
  let countedItems = 0;
  for (const i of visible) {
    if (i.price == null) continue;
    if (i.counted) {
      totals[(i.tier as "essential") ?? "all"] = (totals[(i.tier as "essential") ?? "all"] ?? 0) + i.cost;
      totals.all += i.cost;
      countedItems += 1;
    }
    if (i.countedIfYes) totals.ifYes += i.cost;
    // what the Defense systems would add (ignores the yes/no answer; the toggle is the choice)
    if (i.optional && i.count_in_totals !== false && !i.isAlternative && !i.dupOf && !i.owned) totals.optional += i.cost;
  }
  for (const k of Object.keys(totals)) totals[k as keyof typeof totals] = Math.round(totals[k as keyof typeof totals] * 100) / 100;

  // Safe storage shows whenever a firearm is owned or planned (or we don't know yet)
  const planned = evalCondition(file.categories[0]?.items[0]?.applies_if, answers);
  const storageNeeded = planned !== false;
  const hasChild = evalCondition({ question: "members", field: "member_is_child", equals: true }, answers) === true;
  const interest = answers.defense_systems_interest;
  const systemsOn = typeof interest === "string" && ["basic_alarms_cameras", "full_perimeter", "not_sure"].includes(interest);
  return { items: visible, totals, countedItems, storageNeeded, storagePlanned: planned === true, hasChild, systemsOn, owned, state, location: loc };
}


/** Sale items for a household's Deals page: skip anything hidden in its state or that its answers rule out. */
export function defenseSalesFor(file: DefenseFile, householdId: string, resolved: ReturnType<typeof resolveDefense>) {
  const byKey = new Map(resolved.items.map((i) => [i.key, i]));
  return file.summary.sale_items
    .map((s) => ({ s, item: byKey.get(s.key) }))
    .filter(({ item }) => item && item.fit !== "no")
    .map(({ s, item }) => ({
      ...s,
      generic_name: s.generic_name,
      ffl: Boolean(item?.ffl_required),
      optional: Boolean(item?.optional),
      stateNote: item?.stateNote ?? null,
      /** the list key a "Got it" tick sets (the Gear key when the item is also on the Gear list) */
      checkKey: item?.dupOf ? `gear:${item.dupOf.key}` : `defense:${s.key}`,
      listKey: `defense:${s.key}`,
      onList: item?.fit === "fits" && !item.owned && !item.isAlternative,
      owned: Boolean(item?.owned),
    }));
}

/** Local deals carry household[] and state[] arrays; keep the ones for this house. */
export function localDealsFor(file: DefenseFile, householdId: string, state?: string): LocalDeal[] {
  const st = state ?? file.households[householdId]?.state ?? "";
  const homeState = file.households[householdId]?.state ?? "";
  const moved = Boolean(st && homeState && st !== homeState);
  return file.local_deals_all.filter((d) => {
    if (moved) {
      if (Array.isArray(d.state) && d.state.length) return d.state.includes(st);
      return false;
    }
    if (Array.isArray(d.household) && d.household.length) return d.household.includes(householdId);
    if (Array.isArray(d.state) && d.state.length) return d.state.includes(st);
    return true;
  });
}

