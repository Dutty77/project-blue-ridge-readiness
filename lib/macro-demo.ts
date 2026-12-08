// Preview only: food by macros, the math behind it, and the non-food groups. Reads bundled files, never the live database.
import food from "@/data/households/demo/food.json";
import health from "@/data/households/demo/health.json";
import gear from "@/data/households/demo/gear.json";
import { CATEGORY_CHIPS, CATEGORY_GROUPS, itemCategoryIds } from "@/lib/category-filter";
import { PLAN_PLACE } from "@/lib/food-macros";
export { MACROS, subById, type Macro, type Sub, type MacroNode } from "@/lib/food-macros";

export type Grams = [number, number, number]; // carbs, protein, fat per package
export type Member = "Adult 1" | "Adult 2";
export const MEMBERS: Member[] = ["Adult 1", "Adult 2"];

export type LogEntry = { by: Member; at: number; delta: number; how: "receipt" | "scan" | "search" | "quick" | "sample" | "entry" };

export type Product = {
  id: string;
  name: string;
  qty: number;
  unit: string;
  size: string;
  kcalEach: number;
  gramsEach: Grams;
  /** Label servings in one package. Missing means "estimate from calories". */
  servingsEach?: number;
  servingsEst?: boolean;
  sub: string;
  nutrition: "off" | "est" | "mine";
  photo: string | null;
  photoSource?: string | null;
  upc?: string | null;
  log: LogEntry[];
};

export type ReceiptLine = {
  id: string;
  line: string;
  upc: string;
  offCode: string | null;
  name: string;
  qty: number;
  unit: string;
  size: string;
  price: number;
  kcalEach: number;
  gramsEach: number[];
  nutrition: string;
  sub: string;
  suggested: boolean;
  why: string;
  note: string;
  flagged: boolean;
  photo: string | null;
  photoSource: string | null;
  photoKind: string | null;
};


/** Where each line of the demo plan sits, and its calorie mix (share of calories from carbs, protein, fat; estimates). */
export { PLAN_PLACE };

export type PlanLine = { key: string; name: string; sub: string; yearQty: number; unit: string; kcal: number; grams: Grams };
type FoodItem = { key: string; name: string; year_qty?: number; unit?: string; total_kcal?: number | null };

export const PLAN: PlanLine[] = (food.categories as Array<{ items: FoodItem[] }>)
  .flatMap((category) => category.items)
  .filter((item) => PLAN_PLACE[item.key])
  .map((item) => {
    const kcal = Number(item.total_kcal ?? 0);
    const [c, p, f] = PLAN_PLACE[item.key][1];
    return {
      key: item.key,
      name: item.name,
      sub: PLAN_PLACE[item.key][0],
      yearQty: Number(item.year_qty ?? 0),
      unit: String(item.unit ?? ""),
      kcal,
      grams: [(kcal * c) / 4, (kcal * p) / 4, (kcal * f) / 9] as Grams,
    };
  });

export const TARGET_PER_DAY = Number(food.summary.kcal_target_per_day);

const gramsFrom = (kcal: number, c: number, p: number, f: number): Grams => [(kcal * c) / 4, (kcal * p) / 4, (kcal * f) / 9];

/** Already on hand in this demo. The house's live inventory is empty, so these are clearly marked samples. */
export const SAMPLE_ON_HAND: Product[] = [
  { id: "s1", name: "Rice-A-Roni Chicken Flavor", qty: 5, unit: "boxes", size: "6.9 oz box", kcalEach: 690, gramsEach: gramsFrom(690, 0.8, 0.1, 0.1), sub: "rice_starches", servingsEach: 3, nutrition: "est", photo: "/preview-macros/img/s1.jpg", log: [{ by: "Adult 2", at: Date.UTC(2026, 11, 5, 17), delta: 5, how: "sample" }] },
  { id: "s3", name: "Great Value Creamy Peanut Butter", qty: 2, unit: "jars", size: "40 oz jar", kcalEach: 6800, gramsEach: gramsFrom(6800, 0.14, 0.16, 0.7), sub: "nuts_pb", servingsEach: 36, nutrition: "est", photo: "/preview-macros/img/s3.jpg", log: [{ by: "Adult 1", at: Date.UTC(2026, 11, 5, 17), delta: 2, how: "sample" }] },
  { id: "s4", name: "Great Value Chunk Chicken Breast", qty: 4, unit: "cans", size: "12.5 oz can", kcalEach: 310, gramsEach: gramsFrom(310, 0, 0.8, 0.2), sub: "canned_meat", servingsEach: 4, nutrition: "est", photo: "/preview-macros/img/s4.jpg", log: [{ by: "Adult 1", at: Date.UTC(2026, 11, 5, 17), delta: 4, how: "sample" }] },
];

// ---------- food math ----------


// ---------- who eats: yearly needs per person ----------
// Calories are the site's own plan targets (food.json: about 2,200 a day per adult and 1,200 for a young child, 5,600 a day in all).
// Macro grams use the Dietary Guidelines ranges (AMDR): adults 55% carbs, 15% protein, 30% fat;
// Young child (sized for age 3) 50% carbs, 15% protein, 35% fat (toddler fat range is 30 to 40%).
// Servings use the eating-occasion method: adults 3 meals and 1 snack a day, a young child 3 meals and 2 snacks, times 365.
export type Person = { name: string; detail: string; kcalDay: number; split: [number, number, number]; servingsDay: number };
export const PEOPLE: Person[] = [
  { name: "Adult 1", detail: "adult, male", kcalDay: 2200, split: [0.55, 0.15, 0.3], servingsDay: 4 },
  { name: "Adult 2", detail: "adult, female", kcalDay: 2200, split: [0.55, 0.15, 0.3], servingsDay: 4 },
  { name: "Child", detail: "planned at age 3", kcalDay: 1200, split: [0.5, 0.15, 0.35], servingsDay: 5 },
];
const KCAL_PER_GRAM: Grams = [4, 4, 9];
export const gramsPerDay = (p: Person): Grams => [0, 1, 2].map((i) => (p.kcalDay * p.split[i]) / KCAL_PER_GRAM[i]) as Grams;
export const NEED_DAY = {
  kcal: PEOPLE.reduce((s, p) => s + p.kcalDay, 0),
  grams: [0, 1, 2].map((i) => PEOPLE.reduce((s, p) => s + gramsPerDay(p)[i], 0)) as Grams,
  servings: PEOPLE.reduce((s, p) => s + p.servingsDay, 0),
};
export const SERVINGS_YEAR = NEED_DAY.servings * 365;
export const GRAMS_YEAR = NEED_DAY.grams.map((g) => g * 365) as Grams;

/** Label servings in one package; about 200 kcal a serving when the label isn't known. */
export function servingsEach(p: { servingsEach?: number; kcalEach: number }): number {
  if (p.servingsEach && p.servingsEach > 0) return p.servingsEach;
  return Math.max(1, Math.round(p.kcalEach / 200));
}

export type Totals = { have: number; need: number; gHave: Grams; gNeed: Grams; sHave: number; sNeed: number };
const PLAN_KCAL = PLAN.reduce((s, l) => s + l.kcal, 0);

/** Calories, grams and servings for a set of subcategories (null = all food). Servings needed are the year's servings split by each part's share of planned calories. */
/** Year needs for the household. Plan kcal only decides how the year is split between macros and subcategories. */
export type NeedsGoal = { kcalYear: number; gramsYear: Grams; servingsYear: number };
// The default year kcal goal stays the site plan total (2,033,500), as before.
const DEFAULT_NEEDS: NeedsGoal = { kcalYear: PLAN_KCAL, gramsYear: GRAMS_YEAR, servingsYear: SERVINGS_YEAR };
export const PLAN_KCAL_YEAR = PLAN_KCAL;

/** Calories, grams and servings for a set of subcategories (null = all food). Each level's need is its share of the plan's calories × the household's year need. */
export function totals(subs: string[] | null, products: Product[], needs: NeedsGoal = DEFAULT_NEEDS): Totals {
  const set = subs ? new Set(subs) : null;
  const t: Totals = { have: 0, need: 0, gHave: [0, 0, 0], gNeed: [0, 0, 0], sHave: 0, sNeed: 0 };
  let planKcal = 0;
  for (const line of PLAN) {
    if (set && !set.has(line.sub)) continue;
    planKcal += line.kcal;
  }
  const share = PLAN_KCAL ? planKcal / PLAN_KCAL : 0;
  t.need = needs.kcalYear * share;
  t.gNeed = needs.gramsYear.map((g) => g * share) as Grams;
  t.sNeed = Math.round(needs.servingsYear * share);
  for (const product of products) {
    if (set && !set.has(product.sub)) continue;
    t.have += product.kcalEach * product.qty;
    t.sHave += servingsEach(product) * product.qty;
    for (let i = 0; i < 3; i++) t.gHave[i] += (product.gramsEach[i] ?? 0) * product.qty;
  }
  return t;
}

export function pct(have: number, need: number): number | null {
  if (need <= 0) return null;
  return Math.round((have / need) * 100);
}

/** Guess where a new food belongs from its name. The user can always change it. */
export function guessSub(text: string): string {
  const t = text.toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/rice|potato flake|instant potato|roni/, "rice_starches"],
    [/flour|wheat/, "wheat_flour"],
    [/pasta|noodle|spaghetti|macaroni|ramen|spiral/, "pasta_noodles"],
    [/oat|quinoa|popcorn|cereal|grits/, "oats_cereal"],
    [/bread|croissant|knot|bagel|tortilla|cracker/, "bread"],
    [/pumpkin|tomato|green bean|corn|carrot|pea|diced potato|vegetable/, "canned_veg"],
    [/apple|lemon|fruit|raisin|peach|pear|banana/, "fruit"],
    [/sugar|honey|syrup/, "sugar_honey"],
    [/candy|chocolate|cookie|chip|snack/, "treats"],
    [/tuna|chicken breast|chunk|salmon|spam|ground beef|canned beef|keystone/, "canned_meat"],
    [/roast|steak|ham|bacon|sausage|beef|pork|turkey/, "fresh_meat"],
    [/bean|lentil|chickpea/, "canned_beans"],
    [/milk/, "milk"],
    [/cheese|velveeta/, "cheese"],
    [/oil|shortening|crisco|lard/, "oil_shortening"],
    [/peanut butter|almond|nut|pecan|walnut/, "nuts_pb"],
    [/cream|whip|half & half|half and half|butter/, "cream"],
    [/chili|ravioli|stew|meal/, "canned_meals"],
    [/soup|broth|stock/, "soups_broth"],
    [/sauce|salsa|dressing|ketchup|mustard/, "sauces"],
    [/bouillon|salt|spice|seasoning|pepper|flavor/, "bouillon_spices"],
    [/coffee|tea/, "drinks"],
  ];
  for (const [re, sub] of rules) if (re.test(t)) return sub;
  return "canned_meals";
}

// ---------- non-food groups (health and gear lists) ----------

export type SupplyItem = { key: string; name: string; chip: string; group: string };
export type SupplyGroup = { id: string; label: string; all?: string; chips: Array<{ id: string; label: string; items: SupplyItem[] }> };

type ListFile = { categories?: Array<{ category?: string; items?: Array<{ key?: string; name?: string }> }> };

function supplyItems(): SupplyItem[] {
  const out: SupplyItem[] = [];
  const add = (file: ListFile, kind: "health" | "gear") => {
    for (const category of file.categories ?? []) {
      for (const item of category.items ?? []) {
        const ids = itemCategoryIds({ listKind: kind, category: category.category });
        if (!ids?.chip || !ids.group || ids.group === "grp_food") continue;
        out.push({ key: `${kind}:${item.key}`, name: String(item.name ?? item.key), chip: ids.chip, group: ids.group });
      }
    }
  };
  add(health as ListFile, "health");
  add(gear as ListFile, "gear");
  return out;
}

export const SUPPLY_GROUPS: SupplyGroup[] = (() => {
  const items = supplyItems();
  return CATEGORY_GROUPS.filter((group) => group.id !== "grp_food")
    .map((group) => ({
      id: group.id,
      label: group.label,
      all: group.all,
      chips: CATEGORY_CHIPS.filter((chip) => chip.group === group.id)
        .map((chip) => ({ id: chip.id, label: chip.label, items: items.filter((item) => item.chip === chip.id) }))
        .filter((chip) => chip.items.length > 0),
    }))
    .filter((group) => group.chips.length > 0);
})();

export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
}
export const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
