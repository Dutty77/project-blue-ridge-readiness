import { readFileSync } from "node:fs";
import path from "node:path";

/** Server-side loader for the content team's blackout power planner data (data/shared/power-planner.json + power.json).
 *  The browser gets a trimmed copy: only what plan() and the wizard screens read. */
export type PlannerApp = {
  id: string; name: string; short_name?: string; category: string; running_w: number; surge_w: number; default_hours_per_day: number;
  help?: string; flags?: string[]; voltage?: string; tags?: string[]; duty_cycle?: number; use_pattern?: string;
  critical?: boolean; seasons?: string[];
};
export type PlannerTier = {
  label: string; short_name?: string; one_line?: string; plain?: string; why?: string; pros?: string[]; cons?: string[]; safety?: string[];
  maintenance?: string[]; upgrade_when?: string[] | string;
  cost_range_usd?: { low: number; high: number; priced?: string; note?: string } | null;
  cpap_addon_usd?: unknown;
};
export type PlannerStep = {
  id: string; title: string; question?: string; type: string; help?: string;
  answer_keys?: string[]; options?: Array<string | { value: string | number; label: string }>;
};
export type PlannerData = {
  updated?: string; priced?: string;
  appliances: PlannerApp[];
  tiers: Record<string, PlannerTier>;
  wizard: { intro: string; steps: PlannerStep[] };
  owned_gear_types: Array<{
    type: string; category: string; name: string; short_name?: string; help?: string; running_w?: number; surge_w?: number; wh?: number; w?: number;
    fuel?: string; unit?: string; qty_means?: string; typical_range?: string;
  }>;
  comfort_levels: Record<string, { id: string; label: string; plain: string; wizard_label?: string }>;
  planner_extra_products: Array<{
    id?: string; key?: string; name: string; short_name?: string; generic_name?: string; pick?: string; price?: number | null;
    url?: string | null; best_store?: string; notes?: string; applies_to?: string[]; rating?: string;
  }>;
  household_defaults: Record<string, { who?: string; appliances: Array<{ id: string; qty?: number; hours?: number }>; notes?: string[]; suggested_extra?: string[]; optional_prechecked_off?: string[]; per_person_items?: Record<string, { user?: string; note?: string }>; defaults?: Record<string, unknown>; comfort_add?: Record<string, unknown> }>;
  glossary: Array<{ term: string; plain: string }>;
  caveats: string[];
  // passed through untouched to plan()
  [key: string]: unknown;
};
export type PlannerCatalog = { categories: Array<{ items: Array<{ key: string; name: string; short_name?: string; generic_name?: string; pick?: string; best_store?: string; price?: number | null; price_status?: string; url?: string | null }> }> };

let cache: { planner: PlannerData; catalog: PlannerCatalog } | null = null;

export function readPlannerData() {
  if (!cache) {
    const dir = path.join(process.cwd(), "data", "shared");
    const raw = JSON.parse(readFileSync(path.join(dir, "power-planner.json"), "utf8")) as Record<string, unknown>;
    // the reference source, worked examples and the 37 source records are not needed in the browser
    for (const drop of ["reference_impl", "examples", "sources"]) delete raw[drop];
    const full = JSON.parse(readFileSync(path.join(dir, "power.json"), "utf8")) as { categories: Array<{ items: Array<Record<string, unknown>> }> };
    const catalog: PlannerCatalog = {
      categories: full.categories.map((c) => ({
        items: (c.items ?? []).map((i) => ({
          key: String(i.key), name: String(i.name), short_name: i.short_name as string | undefined, generic_name: i.generic_name as string | undefined, pick: i.pick as string | undefined,
          best_store: i.best_store as string | undefined, price: typeof i.price === "number" ? i.price : null,
          price_status: i.price_status as string | undefined, url: (i.url as string | null | undefined) ?? null,
        })),
      })),
    };
    const extras = (raw.planner_extra_products as Array<Record<string, unknown>> | undefined) ?? [];
    if (extras.length) {
      catalog.categories.push({
        items: extras.map((i) => ({
          key: String(i.id ?? i.key), name: String(i.name), short_name: i.short_name as string | undefined, generic_name: i.generic_name as string | undefined, pick: i.pick as string | undefined,
          best_store: i.best_store as string | undefined, price: typeof i.price === "number" ? i.price : null,
          price_status: i.price_status as string | undefined, url: (i.url as string | null | undefined) ?? null,
        })),
      });
    }
    const planner = raw as unknown as PlannerData;
    cache = { planner, catalog };
  }
  return cache;
}
