import { readFileSync } from "node:fs";
import { hiddenInState, type DefenseFile, type DefenseItem } from "@/lib/defense";
import path from "node:path";
import type { HouseholdBundle } from "@/lib/households";
import { seedBankCatalogRows } from "@/lib/seed-bank";

export type CatalogEntry = {
  key: string; // the marks key, e.g. food:rice or gear:p024
  list: "food" | "health" | "gear" | "power" | "defense" | "livestock" | "seedbank" | "dogfood" | "doghealth";
  kind: "have" | "check";
  name: string;
  extra: string;
  section: string;
  target: number | null;
  excludeFromDeals?: boolean;
};

import { ADD_CATEGORIES } from "@/lib/add-categories";
export { ADD_CATEGORIES };

let powerCache: Record<string, unknown> | null = null;
export function readPower(): Record<string, unknown> {
  if (!powerCache) {
    powerCache = JSON.parse(readFileSync(path.join(process.cwd(), "data", "shared", "power.json"), "utf8")) as Record<string, unknown>;
  }
  return powerCache;
}

let defenseCache: Record<string, unknown> | null = null;
export function readDefense(): Record<string, unknown> {
  if (!defenseCache) {
    defenseCache = JSON.parse(readFileSync(path.join(process.cwd(), "data", "shared", "defense.json"), "utf8")) as Record<string, unknown>;
  }
  return defenseCache;
}

let suppliesCache: { items: Array<{ key: string; name: string; unit: string }> } | null = null;
export function readJarSupplies(): { title: string; note: string; lid_source: string; items: Array<{ key: string; name: string; unit: string; notes?: string; single_use?: boolean; reusable?: boolean; group?: string; size?: string }> } {
  if (!suppliesCache) {
    suppliesCache = JSON.parse(readFileSync(path.join(process.cwd(), "data", "shared", "jar-supplies.json"), "utf8"));
  }
  return suppliesCache as unknown as ReturnType<typeof readJarSupplies>;
}

type Raw = {
  key?: string; name?: string; pick?: string; clean_pick?: string; pack?: string; generic_name?: string;
  packs_needed?: number; year_qty?: number; qty?: number;
  exclude_from_deals?: boolean;
};

function catItems(file: unknown): Array<{ section: string; item: Raw }> {
  const out: Array<{ section: string; item: Raw }> = [];
  const categories = (file as { categories?: unknown[] } | null)?.categories;
  if (!Array.isArray(categories)) return out;
  for (const c of categories) {
    const cat = c as { category?: string; items?: Raw[] };
    for (const item of cat.items ?? []) if (item?.key && item?.name) out.push({ section: String(cat.category ?? ""), item });
  }
  return out;
}

export function buildCatalog(bundle: HouseholdBundle): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  const push = (list: CatalogEntry["list"], kind: CatalogEntry["kind"], prefix: string, rows: Array<{ section: string; item: Raw }>) => {
    for (const { section, item } of rows) {
      entries.push({
        key: `${prefix}:${item.key}`,
        list,
        kind,
        name: String(item.name),
        extra: [item.pick, item.clean_pick, item.pack, item.generic_name].filter(Boolean).join(" "),
        section,
        target: kind === "have" ? Number(item.packs_needed ?? item.year_qty ?? item.qty ?? 0) || null : null,
        excludeFromDeals: item.exclude_from_deals === true,
      });
    }
  };
  const foodRows = catItems(bundle.food);
  push("food", "have", "food", foodRows.filter((row) => !row.section.startsWith("Dog")));
  push("dogfood", "have", "dogfood", foodRows.filter((row) => row.section.startsWith("Dog")));
  push("health", "have", "health", catItems(bundle.health));
  const dog = (bundle.health as { dog?: { items?: Raw[] } }).dog;
  if (dog?.items) push("doghealth", "have", "doghealth", dog.items.filter((i) => i?.key && i?.name).map((item) => ({ section: "Dog health", item })));
  if (bundle.gear) {
    push("gear", "check", "gear", catItems(bundle.gear));
    const livestock = (bundle.gear as { livestock?: Record<string, unknown> }).livestock;
    if (livestock) {
      for (const part of ["chickens", "bees"]) push("livestock", "check", "livestock", catItems(livestock[part]));
    }
  }
  // Mason jars, bands and lids on hand (tracking counts, no yearly target).
  const supplies = readJarSupplies().items.map((i) => ({ section: "Jars, bands and lids", item: { key: i.key, name: i.name, pack: i.unit } as Raw }));
  push("gear", "have", "gear", supplies);
  push("power", "check", "power", catItems(readPower()));
  // Garden Seed Bank: every household has one. Never matched to store deals (seed names like "Tomato" would match grocery sales).
  for (const row of seedBankCatalogRows(bundle.meta.id)) {
    entries.push({ key: row.key, list: "seedbank", kind: "check", name: row.name, extra: row.extra, section: row.section, target: null, excludeFromDeals: true });
  }
  // Hunting & Defense: leave out items the house's state marks do_not_buy
  const defenseFile = readDefense() as unknown as DefenseFile;
  const home = bundle.meta.id;
  const state = defenseFile.households[home]?.state ?? "";
  const defenseRows = catItems(defenseFile)
    .filter(({ item }) => !hiddenInState(item as unknown as DefenseItem, state));
  push("defense", "check", "defense", defenseRows);
  return entries;
}

const STOP = new Set(["the", "and", "for", "with", "of", "a", "an", "in", "to", "lb", "oz", "pack", "bag", "box", "can", "cans", "jar", "each", "ct", "count", "gallon", "gal", "great", "value", "brand"]);

export function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .map((t) => (t.length > 3 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t))
    .filter((t) => t.length >= 3 && !STOP.has(t) && !/^\d+$/.test(t));
}

export function matchItem(catalog: CatalogEntry[], name: string, category: string): CatalogEntry | null {
  const want = tokens(name);
  if (!want.length) return null;
  const lists = ADD_CATEGORIES.find((c) => c.value === category)?.lists ?? [];
  let best: { entry: CatalogEntry; score: number } | null = null;
  for (const entry of catalog) {
    if (lists.length && !lists.includes(entry.list)) continue;
    const nameTokens = new Set(tokens(entry.name));
    const extraTokens = new Set(tokens(entry.extra));
    let hit = 0;
    for (const t of want) {
      if (nameTokens.has(t)) hit += 1;
      else if (extraTokens.has(t)) hit += 0.6;
    }
    const coverage = hit / want.length;
    const precision = hit / Math.max(1, nameTokens.size);
    const score = coverage * 0.8 + precision * 0.2;
    if (coverage >= 0.66 && hit >= 1 && (!best || score > best.score)) best = { entry, score };
  }
  return best?.entry ?? null;
}
