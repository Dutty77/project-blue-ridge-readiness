import { buildCatalog, matchItem, type CatalogEntry } from "@/lib/catalog";
import { loadHouseholdBundle } from "@/lib/households";
import { bareKey, convertJars, JAR_SIZES, JAR_FILLS, resolveFood, type ItemInfo, type JarInput, type JarResult } from "@/lib/jars";
import { allocate, computeMeat, proteinLines, MEAT, type MeatInput } from "@/lib/meat";

type FoodItem = { key: string; name: string; unit?: string; pack?: string; pack_units?: number };

export function itemInfoFromBundle(food: { categories: Array<{ category: string; items: FoodItem[] }> }, key: string): ItemInfo | null {
  const bare = key.replace(/^(food|dogfood):/, "");
  for (const c of food.categories) {
    for (const it of c.items) {
      if (it.key === bare) return { key: bare, name: it.name, unit: it.unit ?? "", packUnits: Number(it.pack_units) || 1, pack: it.pack };
    }
  }
  return null;
}

/** Validates what the browser sent for a jar entry. */
export function cleanJar(raw: unknown): JarInput | { error: string } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const sizeFlOz = Number(o.sizeFlOz);
  if (!JAR_SIZES.some((s) => s.fl_oz === sizeFlOz)) return { error: "Pick a jar size." };
  const count = Number(o.count);
  if (!Number.isFinite(count) || count <= 0 || count > 10000) return { error: "Enter how many jars (1 to 10,000)." };
  const fillRaw = Number(o.fill ?? 1);
  const fill = JAR_FILLS.find((f) => Math.abs(f.fraction - fillRaw) < 0.01)?.fraction ?? 1;
  const pos = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 100000 ? n : null; };
  return {
    sizeFlOz, count: Math.round(count * 100) / 100, fill,
    foodId: typeof o.foodId === "string" && o.foodId ? o.foodId.slice(0, 40) : null,
    homeCanned: o.homeCanned === true,
    jarWeightOz: pos(o.jarWeightOz), perJarUnits: pos(o.perJarUnits),
  };
}

export type JarPlan = { entry: CatalogEntry | null; item: ItemInfo | null; result: JarResult; jar: JarInput };

/** Finds the plan item for a jar entry (explicit key, else density alias on the typed name, else normal name matching) and converts. */
export async function planJar(householdId: string, name: string, jar: JarInput, matchKey?: string | null): Promise<JarPlan> {
  const bundle = await loadHouseholdBundle(householdId);
  if (!bundle) throw new Error("Unknown household");
  const catalog = buildCatalog(bundle);
  const food = bundle.food as unknown as { categories: Array<{ category: string; items: FoodItem[] }> };
  let entry: CatalogEntry | null = null;
  if (matchKey) entry = catalog.find((e) => e.key === matchKey && (e.list === "food" || e.list === "dogfood")) ?? null;
  if (!entry && name) {
    const row = resolveFood(null, name, jar.foodId);
    if (row) {
      for (const k of row.item_keys) {
        const e = catalog.find((c) => c.key === `food:${k}`);
        if (e) { entry = e; break; }
      }
    }
  }
  if (!entry && name) {
    const m = matchItem(catalog, name, "food");
    if (m && (m.list === "food" || m.list === "dogfood")) entry = m;
  }
  const item = entry ? itemInfoFromBundle(food, entry.key) : null;
  const result = convertJars(jar, item, name);
  return { entry, item, result, jar };
}

export async function planMeat(householdId: string, input: MeatInput) {
  const bundle = await loadHouseholdBundle(householdId);
  if (!bundle) throw new Error("Unknown household");
  const result = computeMeat(input);
  const lines = proteinLines(bundle.food as unknown as Parameters<typeof proteinLines>[0]);
  const alloc = result.ok ? allocate(result.creditLb, lines) : [];
  return { result, lines, alloc };
}

export function cleanMeat(raw: unknown): MeatInput | { error: string } {
  const o = (raw ?? {}) as Record<string, unknown>;
  const type = String(o.type ?? "");
  if (!MEAT.types.some((t) => t.id === type)) return { error: "Pick the kind of meat." };
  const storage = String(o.storage ?? "");
  if (!MEAT.storage.some((s) => s.id === storage)) return { error: "Pick how it is stored." };
  const cuts = Array.isArray(o.cuts) ? (o.cuts as unknown[]).map(String).filter((c) => MEAT.cuts.some((x) => x.id === c)) : [];
  const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
  let jars: MeatInput["jars"] = null;
  if (o.jars && typeof o.jars === "object") {
    const j = cleanJar(o.jars);
    if ("error" in j) return j;
    jars = { sizeFlOz: j.sizeFlOz, count: j.count, fill: j.fill };
  }
  const processedOn = typeof o.processedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.processedOn) ? o.processedOn : null;
  return {
    type, storage, cuts, lb: num(o.lb), packages: num(o.packages), lbPerPackage: num(o.lbPerPackage),
    jars, weightIsFinished: o.weightIsFinished !== false, processedOn,
  };
}
export { bareKey };
