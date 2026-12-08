import { conditionQuestions, evalCondition, type Condition } from "@/lib/conditions";

export type PowerItem = {
  key: string;
  name: string;
  generic_name?: string;
  pick?: string;
  rating?: string;
  year_qty?: number;
  add_more?: string;
  unit?: string;
  price?: number | null;
  est_cost?: number | null;
  best_store?: string;
  url?: string | null;
  price_status?: string;
  tier?: string;
  scenario?: string;
  season?: string;
  already_have?: boolean;
  already_have_by_household?: Record<string, boolean>;
  already_have_note?: string;
  notes?: string;
  applies_if?: Condition;
  also_in?: Array<{ household: string; file?: string; key: string }>;
  related_in?: Array<{ household: string; file?: string; key: string; why?: string }> | null;
  alternative_to?: string | null;
  count_in_totals?: boolean;
  qty_rule?: string;
  sale?: Record<string, unknown>;
  capacity_wh?: number;
  price_checked?: string;
};

export type PowerCategory = { category: string; category_filter?: string; note?: string; items: PowerItem[] };

export type PowerFile = {
  title: string;
  priced?: string;
  updated?: string;
  categories: PowerCategory[];
  maintenance: Array<{
    id: string;
    task: string;
    frequency: string;
    season?: string;
    applies_if?: Condition;
    items?: string[];
    note?: string;
  }>;
  sizing: {
    households?: Record<string, { known?: Record<string, unknown>; ask_in_questions?: string[]; sizing_notes?: string[]; buy_order_hint?: string[] }>;
    [key: string]: unknown;
  };
  sources?: Array<{ id: string; title: string; url: string; used_for?: string }>;
  tiers?: unknown;
};

export type Fit = "fits" | "maybe" | "no";

export type ResolvedPowerItem = PowerItem & {
  category: string;
  fit: Fit;
  openQuestions: string[];
  owned: boolean;
  ownedNote?: string;
  dupOf?: { key: string; household: string };
  related?: Array<{ key: string; why?: string }>;
  isAlternative: boolean;
  counted: boolean;
  cost: number;
};

/** Preset facts (none in the public copy), used only where the profile question is still unanswered. */
export const KNOWN_FACTS: Record<string, Record<string, unknown>> = {
  // Public copy: no preset medical facts. Each household answers has_cpap on its profile.
};
export const CPAP_COUNT: Record<string, number> = {};

export function resolvePower(power: PowerFile, householdId: string, rawAnswers: Record<string, unknown>) {
  const answers: Record<string, unknown> = { ...rawAnswers };
  for (const [k, v] of Object.entries(KNOWN_FACTS[householdId] ?? {})) {
    if (answers[k] === undefined || answers[k] === null || answers[k] === "") answers[k] = v;
  }
  const items: ResolvedPowerItem[] = [];
  for (const category of power.categories) {
    for (const item of category.items) {
      const result = evalCondition(item.applies_if, answers);
      const fit: Fit = result === true ? "fits" : result === null ? "maybe" : "no";
      const openQuestions =
        result === null ? [...conditionQuestions(item.applies_if)].filter((q) => answers[q] === undefined || answers[q] === "" || answers[q] === null) : [];
      const ownedByHouse = item.already_have_by_household?.[householdId] === true;
      const owned = item.already_have === true || ownedByHouse;
      const dup = (item.also_in ?? []).find((entry) => entry.household === householdId);
      const related = (item.related_in ?? [])
        .filter((entry) => entry.household === householdId)
        .map((entry) => ({ key: entry.key, why: entry.why }));
      const isAlternative = Boolean(item.alternative_to);
      const cost = Number(item.est_cost ?? item.price ?? 0) || 0;
      const counted = item.count_in_totals !== false && !isAlternative && !dup && !owned && fit === "fits";
      items.push({
        ...item,
        category: category.category,
        fit,
        openQuestions,
        owned,
        ownedNote: ownedByHouse ? item.already_have_note : undefined,
        dupOf: dup ? { key: dup.key, household: dup.household } : undefined,
        related: related.length ? related : undefined,
        isAlternative,
        counted,
        cost,
      });
    }
  }
  const totals: Record<string, number> = { essential: 0, next_tier: 0, full_self_sufficiency: 0, all: 0 };
  let countedItems = 0;
  for (const item of items) {
    if (!item.counted || item.price == null) continue;
    totals[item.tier ?? "all"] = (totals[item.tier ?? "all"] ?? 0) + item.cost;
    totals.all += item.cost;
    countedItems += 1;
  }
  for (const key of Object.keys(totals)) totals[key] = Math.round(totals[key] * 100) / 100;
  const maintenance = power.maintenance.map((task) => {
    const r = evalCondition(task.applies_if, answers);
    return { ...task, fit: (r === true ? "fits" : r === null ? "maybe" : "no") as Fit };
  });
  const sizing = power.sizing.households?.[householdId];
  const noCpap = CPAP_COUNT[householdId] === 0;
  const cleanSizing = sizing
    ? {
        ...sizing,
        sizing_notes: (sizing.sizing_notes ?? []).filter((n) => !(noCpap && /cpap/i.test(n))),
        buy_order_hint: (sizing.buy_order_hint ?? []).filter((n) => !(noCpap && /cpap/i.test(n))),
      }
    : undefined;
  return { items, totals, countedItems, maintenance, sizing: cleanSizing, cpapCount: CPAP_COUNT[householdId] ?? null };
}

export const FREQUENCY_ORDER = ["weekly", "monthly", "quarterly", "seasonal", "yearly"];
