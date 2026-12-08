/**
 * Category filter for the Inventory, This week and Gear lists.
 *
 * Every list category (for example "Grains & starches" or "Heat, cooling and shelter") maps to one
 * chip. Chips sit in eight parent groups. Matching works on that map, not on slugs of the chip
 * names, so every chip filters what its label says.
 */

import { MACROS, subById } from "@/lib/food-macros";
import { PLAN_PLACE } from "@/lib/food-macros";

export type CategoryKind = "food" | "health" | "gear";

export type CategoryChip = {
  id: string;
  label: string;
  group: string;
  /** Extra words the search box understands. */
  keywords?: string;
};

export type CategoryGroup = {
  id: string;
  label: string;
  blurb: string;
  /** Label of the "all in this group" chip. Leave out for a group with one chip. */
  all?: string;
};

export const CATEGORY_GROUPS: CategoryGroup[] = [
  { id: "grp_food", label: "Food", blurb: "Pantry staples and meals", all: "All food" },
  { id: "grp_water", label: "Water", blurb: "Storage, filters and treatment" },
  { id: "grp_health", label: "Health and medical", blurb: "Medicine, first aid and hygiene", all: "All health and medical" },
  { id: "grp_power", label: "Power, heat and cooking", blurb: "Light, climate, stoves and fuel", all: "All power, heat and cooking" },
  { id: "grp_gear", label: "Gear and tools", blurb: "Kits, tools and clothing", all: "All gear and tools" },
  { id: "grp_safety", label: "Safety and communication", blurb: "Security, radios and papers", all: "All safety and communication" },
  { id: "grp_home", label: "Home and garden", blurb: "Garden, hunting and chickens", all: "All home and garden" },
  { id: "grp_family", label: "Family and pets", blurb: "Pets and downtime", all: "All family and pets" },
];

export const CATEGORY_CHIPS: CategoryChip[] = [
  // Food
  { id: "grains", label: "Grains and starches", group: "grp_food", keywords: "rice pasta oats flour bread" },
  { id: "legumes", label: "Legumes", group: "grp_food", keywords: "beans lentils peas" },
  { id: "sweeteners", label: "Sweeteners and salt", group: "grp_food", keywords: "sugar honey salt" },
  { id: "dairy", label: "Dairy and fats", group: "grp_food", keywords: "milk butter oil cheese" },
  { id: "proteins", label: "Proteins", group: "grp_food", keywords: "meat fish tuna canned chicken" },
  { id: "produce", label: "Vegetables and fruit", group: "grp_food", keywords: "canned vegetables produce" },
  { id: "soups", label: "Soups", group: "grp_food" },
  { id: "snacks", label: "Snacks and comfort", group: "grp_food", keywords: "convenience treats" },
  { id: "baking", label: "Baking and pantry", group: "grp_food", keywords: "flour yeast spices" },
  { id: "ready_meals", label: "Ready-to-eat meals", group: "grp_food", keywords: "mre meal" },
  { id: "senior_food", label: "Senior-friendly foods", group: "grp_food" },
  // Water
  { id: "water", label: "Water", group: "grp_water", keywords: "filter jugs purify" },
  // Health and medical
  { id: "first_aid", label: "First aid", group: "grp_health", keywords: "bandage wound kit" },
  { id: "otc", label: "Over-the-counter medicine", group: "grp_health", keywords: "otc meds pain cold" },
  { id: "vitamins", label: "Vitamins", group: "grp_health", keywords: "supplements" },
  { id: "prescriptions", label: "Prescriptions", group: "grp_health", keywords: "rx medicine" },
  { id: "medical_gear", label: "Medical gear", group: "grp_health", keywords: "medical thermometer" },
  { id: "dental", label: "Dental", group: "grp_health", keywords: "teeth toothpaste" },
  { id: "dentures", label: "Dentures", group: "grp_health" },
  { id: "hearing_aids", label: "Hearing aids", group: "grp_health", keywords: "batteries hearing" },
  { id: "oxygen", label: "Oxygen", group: "grp_health", keywords: "concentrator tank" },
  { id: "mobility", label: "Mobility aids", group: "grp_health", keywords: "walker cane wheelchair" },
  { id: "cpap", label: "CPAP", group: "grp_health", keywords: "sleep apnea machine" },
  { id: "senior_comfort", label: "Senior comfort and safety", group: "grp_health" },
  { id: "body", label: "Body care", group: "grp_health", keywords: "soap shampoo lotion" },
  { id: "feminine", label: "Feminine care", group: "grp_health" },
  { id: "children", label: "Children's supplies", group: "grp_health", keywords: "kids toddler baby" },
  { id: "paper", label: "Paper and wipes", group: "grp_health", keywords: "toilet paper tissue" },
  { id: "sun_bug", label: "Sun and bug", group: "grp_health", keywords: "sunscreen repellent" },
  { id: "cleaning", label: "Cleaning", group: "grp_health", keywords: "bleach disinfect" },
  { id: "hygiene", label: "Hygiene and sanitation", group: "grp_health", keywords: "toilet bidet waste bathroom" },
  // Power, heat and cooking
  { id: "power_light", label: "Power and light", group: "grp_power", keywords: "solar generator battery lantern" },
  { id: "heat_shelter", label: "Heat, cooling and shelter", group: "grp_power", keywords: "heater fan tent blanket" },
  { id: "cooking", label: "Cooking and fuel", group: "grp_power", keywords: "stove propane" },
  { id: "cpap_power", label: "CPAP power", group: "grp_power" },
  // Gear and tools
  { id: "food_gear", label: "Food gear and preservation", group: "grp_gear", keywords: "canning jars freezer storage" },
  { id: "tools", label: "Tools and repair", group: "grp_gear" },
  { id: "clothing", label: "Clothing and footwear", group: "grp_gear", keywords: "boots coat socks" },
  // Safety and communication
  { id: "security", label: "Security and safety", group: "grp_safety", keywords: "lock alarm extinguisher" },
  { id: "comms", label: "Communications", group: "grp_safety", keywords: "radio phone" },
  { id: "navigation", label: "Navigation", group: "grp_safety", keywords: "map compass" },
  { id: "documents", label: "Documents and cash", group: "grp_safety", keywords: "papers money" },
  // Home and garden
  { id: "gardening", label: "Gardening", group: "grp_home", keywords: "seeds soil compost" },
  { id: "hunting", label: "Hunting and fishing", group: "grp_home" },
  { id: "foraging", label: "Foraging", group: "grp_home" },
  { id: "chickens", label: "Chickens", group: "grp_home", keywords: "hens eggs coop" },
  // Family and pets
  { id: "pets", label: "Pets", group: "grp_family", keywords: "dog cat animal" },
  { id: "games", label: "Games and learning", group: "grp_family", keywords: "morale education books cards" },
];

const CHIP_BY_ID = new Map(CATEGORY_CHIPS.map((chip) => [chip.id, chip]));
const GROUP_BY_ID = new Map(CATEGORY_GROUPS.map((group) => [group.id, group]));

export function chipById(id: string): CategoryChip | undefined {
  return CHIP_BY_ID.get(id);
}
export function groupById(id: string): CategoryGroup | undefined {
  return GROUP_BY_ID.get(id);
}
export function isGroupId(id: string): boolean {
  return GROUP_BY_ID.has(id);
}

/** The group a list falls back to when a category name is new and has no chip yet. */
const KIND_GROUP: Record<CategoryKind, string> = { food: "grp_food", health: "grp_health", gear: "grp_gear" };

function norm(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

type Rule = [RegExp, string];

const FOOD_RULES: Rule[] = [
  [/^grains and starches/, "grains"],
  [/^legumes/, "legumes"],
  [/^sweeteners and salt/, "sweeteners"],
  [/^dairy and fats/, "dairy"],
  [/^(vegetables and fruit|canned vegetables)/, "produce"],
  [/^(canned meat and fish|proteins?|meat)\b/, "proteins"],
  [/^ready to eat/, "ready_meals"],
  [/^soups?\b/, "soups"],
  [/^(snacks and comfort|convenience)/, "snacks"],
  [/^baking and pantry/, "baking"],
  [/^senior friendly/, "senior_food"],
  [/^(dog|dogs|pet|pets|other pets)\b/, "pets"],
];

const HEALTH_RULES: Rule[] = [
  [/^first aid/, "first_aid"],
  [/^otc meds/, "otc"],
  [/^vitamins/, "vitamins"],
  [/denture/, "dentures"],
  [/^dental/, "dental"],
  [/^body\b/, "body"],
  [/^feminine/, "feminine"],
  [/^paper and wipes/, "paper"],
  [/^cleaning/, "cleaning"],
  [/^sun and bug/, "sun_bug"],
  [/^(child|children|toddler|baby)\b|sized for age/, "children"],
  [/^hearing/, "hearing_aids"],
  [/^oxygen/, "oxygen"],
  [/^mobility/, "mobility"],
  [/^prescriptions/, "prescriptions"],
  [/^cpap/, "cpap"],
  [/^senior comfort/, "senior_comfort"],
  [/^medical and prescriptions/, "medical_gear"],
  [/^hygiene and sanitation/, "hygiene"],
  [/^food gear and preservation/, "food_gear"],
  [/^(dog|dogs|pet|pets|other pets)\b/, "pets"],
];

const GEAR_RULES: Rule[] = [
  [/^water$/, "water"],
  [/^food gear and preservation/, "food_gear"],
  [/^cooking and fuel/, "cooking"],
  [/^power and light/, "power_light"],
  [/^heat cooling and shelter/, "heat_shelter"],
  [/^medical and prescriptions/, "medical_gear"],
  [/^hygiene and sanitation/, "hygiene"],
  [/^gardening/, "gardening"],
  [/^hunting and fishing/, "hunting"],
  [/^foraging/, "foraging"],
  [/^tools and repair/, "tools"],
  [/^communications/, "comms"],
  [/^security and safety/, "security"],
  [/^navigation/, "navigation"],
  [/^clothing and footwear/, "clothing"],
  [/^documents and cash/, "documents"],
  [/^morale and education/, "games"],
  [/^chickens/, "chickens"],
  [/^cpap power/, "cpap_power"],
  [/^(dog|dogs|pet|pets|other pets)\b/, "pets"],
];

const RULES: Record<CategoryKind, Rule[]> = { food: FOOD_RULES, health: HEALTH_RULES, gear: GEAR_RULES };

/** The chip a list category belongs to, or null when the category is new. */
export function chipForCategory(kind: CategoryKind, category: string): string | null {
  const name = norm(category);
  for (const [pattern, chip] of RULES[kind]) if (pattern.test(name)) return chip;
  return null;
}

function isKind(value: unknown): value is CategoryKind {
  return value === "food" || value === "health" || value === "gear";
}

/** Chip and group ids one list item belongs to. Items with no category and no list kind belong to none. */
export function itemCategoryIds(item: Record<string, unknown>): { chip: string | null; group: string | null } | null {
  const kind = item.listKind;
  const category = String(item.category ?? "");
  if (!isKind(kind)) return null;
  if (!category) return { chip: null, group: KIND_GROUP[kind] };
  const chip = chipForCategory(kind, category);
  if (!chip) return { chip: null, group: KIND_GROUP[kind] };
  return { chip, group: CHIP_BY_ID.get(chip)!.group };
}

/** True when the item matches any picked chip or group. */
export function itemMatchesCategories(item: Record<string, unknown>, picked: string[]): boolean {
  const ids = itemCategoryIds(item);
  if (!ids) return true;
  return picked.some((id) => (isGroupId(id) ? ids.group === id : ids.chip === id));
}

export type CategoryCounts = { chips: Map<string, number>; groups: Map<string, number> };

/** How many items each chip and group has in the given list. */
export function countCategories(items: Array<Record<string, unknown>>): CategoryCounts {
  const chips = new Map<string, number>();
  const groups = new Map<string, number>();
  for (const item of items) {
    const ids = itemCategoryIds(item);
    if (!ids) continue;
    if (ids.chip) chips.set(ids.chip, (chips.get(ids.chip) ?? 0) + 1);
    if (ids.group) groups.set(ids.group, (groups.get(ids.group) ?? 0) + 1);
  }
  return { chips, groups };
}

type Cat = { category?: string; items?: Array<{ key?: string }> };

/** The weekly lists carry no category, so look it up from the full lists by item key. */
export function buildCategoryIndex(food: { categories?: Cat[] } | null | undefined, health: { categories?: Cat[] } | null | undefined): Map<string, string> {
  const index = new Map<string, string>();
  for (const [kind, list] of [["food", food], ["health", health]] as const) {
    for (const category of list?.categories ?? []) {
      for (const item of category.items ?? []) if (item.key) index.set(`${kind}:${item.key}`, String(category.category ?? ""));
    }
  }
  return index;
}

/** Weekly lines that are not in the full lists still belong somewhere. */
export function weekLineCategory(kind: "food" | "health", key: string, index: Map<string, string>): string {
  const found = index.get(`${kind}:${key}`);
  if (found) return found;
  if (/^cpap_/.test(key)) return "CPAP";
  if (/^g_/.test(key)) return "Food gear and preservation";
  return "";
}

/** "1 item", "7 items". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

// ---------- Inventory category filter: folding groups (Option B) ----------


export type FoldTile = {
  /** Stored in the category filter. Prefixed so it never collides with the old category option values. */
  id: string;
  label: string;
  /** Items in this tile: "<kind>:<key>". */
  keys: string[];
};

export type FoldGroup = {
  id: string;
  label: string;
  blurb: string;
  keys: string[];
  /** Non-food groups: the category tiles, with "All <group>" first. */
  tiles: FoldTile[];
  /** Food only: the macro groups, each with its subcategories. */
  macros?: Array<{ id: string; label: string; blurb: string; keys: string[]; tiles: FoldTile[] }>;
};

type AnyItem = Record<string, unknown>;
type Cat2 = { category?: string; items?: AnyItem[] };

const ikey = (kind: CategoryKind, item: AnyItem) => `${kind}:${String(item.key ?? "")}`;

/**
 * Builds the folding groups for one household from its food, health and gear lists.
 * Food opens into the macro groups (Carbs, Protein, Fat, Meals and flavor), then their subcategories.
 * Pet food on the food list goes to Family and pets. Hidden items are left out.
 */
export function buildFoldGroups(
  lists: { food?: { categories?: Cat2[] } | null; health?: { categories?: Cat2[] } | null; gear?: { categories?: Cat2[] } | null },
  isHidden: (key: string) => boolean = () => false,
): FoldGroup[] {
  const chipKeys = new Map<string, string[]>();
  const groupKeys = new Map<string, string[]>();
  const subKeys = new Map<string, string[]>();
  const push = (map: Map<string, string[]>, id: string, key: string) => {
    const list = map.get(id) ?? [];
    if (!list.includes(key)) list.push(key);
    map.set(id, list);
  };
  for (const kind of ["food", "health", "gear"] as const) {
    for (const category of lists[kind]?.categories ?? []) {
      const ids = itemCategoryIds({ listKind: kind, category: category.category ?? "" });
      const petFood = ids?.chip === "pets";
      for (const item of category.items ?? []) {
        const key = ikey(kind, item);
        const alt = kind === "gear" && item.merge_key ? `gear:${String(item.merge_key)}` : "";
        if (!item.key || isHidden(key) || (alt && isHidden(alt))) continue;
        if (ids?.group) push(groupKeys, ids.group, key);
        if (ids?.chip) push(chipKeys, ids.chip, key);
        if (kind === "food" && !petFood) {
          push(groupKeys, "grp_food", key);
          const sub = PLAN_PLACE[String(item.key)]?.[0];
          if (sub) push(subKeys, sub, key);
        }
      }
    }
  }
  const groups: FoldGroup[] = [];
  for (const group of CATEGORY_GROUPS) {
    const keys = groupKeys.get(group.id) ?? [];
    if (!keys.length) continue;
    if (group.id === "grp_food") {
      const macros = MACROS.map((macro) => ({
        id: `macro:${macro.id}`,
        label: macro.label,
        blurb: macro.blurb,
        keys: macro.subs.flatMap((sub) => subKeys.get(sub.id) ?? []),
        tiles: macro.subs
          .map((sub) => ({ id: `sub:${sub.id}`, label: sub.label, keys: subKeys.get(sub.id) ?? [] }))
          .filter((tile) => tile.keys.length > 0),
      })).filter((macro) => macro.keys.length > 0);
      groups.push({ id: group.id, label: group.label, blurb: group.blurb, keys, tiles: [], macros });
      continue;
    }
    const chips = CATEGORY_CHIPS.filter((chip) => chip.group === group.id)
      .map((chip) => ({ id: `chip:${chip.id}`, label: chip.label, keys: chipKeys.get(chip.id) ?? [] }))
      .filter((tile) => tile.keys.length > 0);
    const tiles = chips.length > 1 && group.all ? [{ id: `grp:${group.id}`, label: group.all, keys }, ...chips] : chips;
    groups.push({ id: group.id, label: group.label, blurb: group.blurb, keys, tiles });
  }
  return groups;
}

/** The item keys a folding-filter value selects, or null when the value is an old-style category option. */
export function foldSelectionKeys(groups: FoldGroup[], value: string): Set<string> | null {
  for (const group of groups) {
    if (value === `grp:${group.id}`) return new Set(group.keys);
    for (const tile of group.tiles) if (tile.id === value) return new Set(tile.keys);
    for (const macro of group.macros ?? []) {
      if (macro.id === value) return new Set(macro.keys);
      for (const tile of macro.tiles) if (tile.id === value) return new Set(tile.keys);
    }
  }
  return null;
}

/** "Food › Carbs › Rice and starches" for a folding-filter value. */
export function foldLabel(groups: FoldGroup[], value: string): string {
  for (const group of groups) {
    if (value === `grp:${group.id}`) return group.label;
    for (const tile of group.tiles) if (tile.id === value) return tile.id === `grp:${group.id}` || tile.label === group.label ? group.label : `${group.label} › ${tile.label}`;
    for (const macro of group.macros ?? []) {
      if (macro.id === value) return `${group.label} › ${macro.label}`;
      for (const tile of macro.tiles) if (tile.id === value) return `${group.label} › ${macro.label} › ${tile.label}`;
    }
  }
  const found = value.startsWith("sub:") ? subById(value.slice(4)) : null;
  return found ? found.sub.label : value;
}

/**
 * Keeps only the items from the given lists, e.g. ["gear"] on the Gear page or ["food", "health"] on the Week page.
 * Tiles, macro groups and groups that end up empty are dropped.
 */
export function restrictFoldGroups(groups: FoldGroup[], kinds?: ReadonlyArray<CategoryKind>): FoldGroup[] {
  if (!kinds || !kinds.length) return groups;
  const keep = (keys: string[]) => keys.filter((key) => kinds.some((kind) => key.startsWith(`${kind}:`)));
  const out: FoldGroup[] = [];
  for (const group of groups) {
    const keys = keep(group.keys);
    if (!keys.length) continue;
    if (group.macros) {
      const macros = group.macros
        .map((macro) => ({
          ...macro,
          keys: keep(macro.keys),
          tiles: macro.tiles.map((tile) => ({ ...tile, keys: keep(tile.keys) })).filter((tile) => tile.keys.length > 0),
        }))
        .filter((macro) => macro.keys.length > 0);
      if (!macros.length) continue;
      out.push({ ...group, keys, macros });
      continue;
    }
    const allId = `grp:${group.id}`;
    const chips = group.tiles
      .filter((tile) => tile.id !== allId)
      .map((tile) => ({ ...tile, keys: keep(tile.keys) }))
      .filter((tile) => tile.keys.length > 0);
    const all = group.tiles.find((tile) => tile.id === allId);
    const tiles = chips.length > 1 && all ? [{ ...all, keys }, ...chips] : chips;
    if (!tiles.length) continue;
    out.push({ ...group, keys, tiles });
  }
  return out;
}
