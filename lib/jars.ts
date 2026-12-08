import raw from "@/data/shared/jar-densities.json";

/**
 * Jar unit: convert "12 quart jars of elbow pasta" into the item's own unit and packs.
 * Pure (no fs, no db) so the browser preview and the server give the same answer.
 * Numbers come from data/shared/jar-densities.json; each row there carries its published source.
 */

export type JarSize = { id: string; name: string; short: string; fl_oz: number };
export type JarFill = { id: string; label: string; fraction: number };
export type DensityRow = { id: string; label: string; g_per_cup: number; source: string; item_keys: string[]; match: string; group?: string };
type AskRow = { id: string; label: string; item_keys: string[]; match: string; why: string };
type Data = {
  cup_fl_oz: number; g_per_oz: number; g_per_lb: number;
  jar_sizes: JarSize[]; fills: JarFill[]; foods: DensityRow[]; ask_weight: AskRow[];
  volume_direct: Array<{ item_keys: string[]; label: string; source: string }>;
  home_canned: { note: string };
  how_it_works: string;
};
export const JAR_DATA = raw as unknown as Data;
export const JAR_SIZES = JAR_DATA.jar_sizes;
export const JAR_FILLS = JAR_DATA.fills;

export type ItemInfo = { key: string; name: string; unit: string; packUnits: number; pack?: string };

export type JarInput = {
  sizeFlOz: number;
  count: number;
  fill: number; // 1, 0.75, 0.5
  foodId?: string | null;
  homeCanned?: boolean;
  jarWeightOz?: number | null; // weight of ONE jar's contents, ounces
  perJarUnits?: number | null; // how many of the item's own unit one jar is worth
};

export type JarResult = {
  ok: boolean;
  /** What we still need from the household. */
  needs: null | "weight" | "per_jar_units";
  method: "density" | "weight" | "can-volume" | "per-jar" | "volume-direct" | "none";
  foodId: string | null;
  foodLabel: string | null;
  amount: number | null; // in the item's unit
  unit: string;
  packs: number | null;
  /** One short sentence on how it was worked out. */
  how: string;
  source: string;
  /** Plain "12 quart jars" text. */
  jarText: string;
  /** "12 quart jars, about 7.3 lb" or the jar text alone. */
  display: string;
  note: string;
};

export function sizeById(id: string) { return JAR_SIZES.find((s) => s.id === id); }
export function sizeByFlOz(fl: number) { return JAR_SIZES.find((s) => s.fl_oz === fl); }
export function fillLabel(fraction: number) { return JAR_FILLS.find((f) => Math.abs(f.fraction - fraction) < 0.01)?.label ?? `${Math.round(fraction * 100)}% full`; }

export function jarWords(count: number, sizeFlOz: number, fill: number) {
  const size = sizeByFlOz(sizeFlOz);
  const n = Number.isInteger(count) ? String(count) : String(Math.round(count * 100) / 100);
  const name = size ? size.name : `${sizeFlOz} fl oz`;
  const fillText = fill < 0.99 ? `, ${fillLabel(fill).toLowerCase()}` : "";
  return `${n} ${name} jar${count === 1 ? "" : "s"}${fillText}`;
}

function r2(n: number) { return Math.round(n * 100) / 100; }

export function formatAmount(amount: number, unit: string) {
  if (unit === "lb" && amount < 1) return `${r2(amount * 16)} oz`;
  const rounded = amount >= 100 ? Math.round(amount) : amount >= 10 ? Math.round(amount * 10) / 10 : r2(amount);
  return `${rounded} ${unit}`;
}

/** Item key without its list prefix. */
export function bareKey(key: string) { return key.replace(/^[a-z]+:/, ""); }

function regexTest(pattern: string, text: string): number {
  try {
    const m = new RegExp(pattern, "i").exec(text);
    return m ? m[0].length : 0;
  } catch { return 0; }
}

/** Density rows that make sense for this item (shown as the "what's in the jars" choice). */
export function rowsForItem(itemKey: string): DensityRow[] {
  const k = bareKey(itemKey);
  return JAR_DATA.foods.filter((f) => f.item_keys.includes(k));
}

export function askRowFor(itemKey: string, text: string): AskRow | null {
  const k = bareKey(itemKey);
  const byKey = JAR_DATA.ask_weight.find((a) => a.item_keys.includes(k));
  if (byKey) return byKey;
  const t = text.toLowerCase();
  return JAR_DATA.ask_weight.find((a) => a.id !== "flavored" && regexTest(a.match, t)) ?? null;
}

/** Pick the density row: explicit id, else best alias match on typed name, else the item's default row. */
export function resolveFood(item: ItemInfo | null, typedName: string, foodId?: string | null): DensityRow | null {
  if (foodId) return JAR_DATA.foods.find((f) => f.id === foodId) ?? null;
  const key = item ? bareKey(item.key) : "";
  const pool = key ? JAR_DATA.foods.filter((f) => f.item_keys.includes(key)) : JAR_DATA.foods;
  if (key && !pool.length) return null;
  const typed = typedName.toLowerCase();
  const itemText = (item?.name ?? "").toLowerCase();
  let best: { row: DensityRow; score: number } | null = null;
  for (const row of pool) {
    const s1 = regexTest(row.match, typed);
    const s2 = regexTest(row.match, itemText);
    const score = s1 * 3 + s2; // what the person typed counts most
    if (score > 0 && (!best || score > best.score)) best = { row, score };
  }
  if (best) return best.row;
  return key ? pool[0] ?? null : null;
}

/** Can size in oz from a pack line like "Great Value Chunk Light Tuna in Water, 5 oz". Ranges (10-19 oz) and missing sizes return null. */
export function canOunces(pack: string | undefined): number | null {
  if (!pack) return null;
  if (/\d\s*[-–]\s*\d+(\.\d+)?\s*oz/i.test(pack)) return null;
  const m = /(\d+(?:\.\d+)?)\s*oz\b/i.exec(pack);
  if (!m) return null;
  const n = Number(m[1]);
  return n > 0 && n < 100 ? n : null;
}

const CAN_LIKE = new Set(["cans"]);

export function convertJars(input: JarInput, item: ItemInfo | null, typedName = ""): JarResult {
  const count = Number.isFinite(input.count) && input.count > 0 ? input.count : 0;
  const fill = input.fill > 0 && input.fill <= 1 ? input.fill : 1;
  const jarText = jarWords(count, input.sizeFlOz, fill);
  const unit = item?.unit || "";
  const packUnits = item && item.packUnits > 0 ? item.packUnits : 1;
  const base: JarResult = {
    ok: false, needs: null, method: "none", foodId: null, foodLabel: null, amount: null, unit, packs: null,
    how: "", source: "", jarText, display: jarText, note: "",
  };
  const done = (amount: number, method: JarResult["method"], how: string, source: string, row: DensityRow | null, note = ""): JarResult => {
    const amt = r2(amount);
    return {
      ...base, ok: true, method, amount: amt, packs: r2(amt / packUnits), how, source, note,
      foodId: row?.id ?? null, foodLabel: row?.label ?? null,
      display: `${jarText}, about ${formatAmount(amt, unit)}`,
    };
  };
  if (!count) return { ...base, note: "Enter how many jars." };
  if (!item) return { ...base, note: "This food is not on your plan list, so the jars are saved as a count only." };

  const weightUnit = unit === "lb" || unit === "oz";
  const toUnit = (grams: number) => (unit === "oz" ? grams / JAR_DATA.g_per_oz : grams / JAR_DATA.g_per_lb);
  const flOz = input.sizeFlOz * fill;

  // 1) The household told us what a jar holds.
  if (input.jarWeightOz && input.jarWeightOz > 0 && weightUnit) {
    const grams = input.jarWeightOz * JAR_DATA.g_per_oz * count;
    return done(toUnit(grams), "weight", `You said one jar holds ${r2(input.jarWeightOz)} oz.`, "Weight you entered", null);
  }
  if (input.perJarUnits && input.perJarUnits > 0) {
    return done(input.perJarUnits * count, "per-jar", `You said one jar is worth ${r2(input.perJarUnits)} ${unit || "units"}.`, "Amount you entered", null);
  }

  // 2) Liquids counted by volume (oil).
  const key = item ? bareKey(item.key) : "";
  const vol = JAR_DATA.volume_direct.find((v) => v.item_keys.includes(key));
  if (vol && unit === "gal") {
    return done((flOz * count) / 128, "volume-direct", "Liquid counted by volume: 128 fl oz to the gallon.", vol.source, null);
  }

  // 3) Home-canned food counted in cans: compare jar volume with the can on the label.
  if (input.homeCanned && CAN_LIKE.has(unit)) {
    const can = canOunces(item?.pack);
    if (can) {
      const cans = (flOz * count) / can;
      return done(cans, "can-volume", `Jar volume compared with the ${can} oz can on the plan line (1 fl oz of jar treated as 1 oz of food).`, JAR_DATA.home_canned.note, null, "Estimate. Home-canned jars are packed a bit differently than a store can.");
    }
    return { ...base, needs: "per_jar_units", note: `This plan line has no single can size, so tell us how many ${unit} one jar is worth.` };
  }

  // 4) Dry goods with a published density.
  if (weightUnit) {
    const row = resolveFood(item, typedName, input.foodId);
    if (row) {
      const cups = flOz / JAR_DATA.cup_fl_oz;
      const grams = cups * row.g_per_cup * count;
      const out = done(toUnit(grams), "density", `${r2(cups)} cups per jar x ${row.g_per_cup} g per cup of ${row.label.toLowerCase()}.`, row.source, row);
      return out;
    }
    const ask = askRowFor(item?.key ?? "", `${typedName} ${item?.name ?? ""}`);
    return { ...base, needs: "weight", foodLabel: ask?.label ?? null, note: ask?.why ?? "That food is not in our density table. Weigh one jar (a kitchen scale is fine) and enter its weight." };
  }

  // 5) The item is counted in cans, #10 cans, packs, sets...
  return { ...base, needs: "per_jar_units", note: `This item is counted in ${unit || "its own unit"}, which a jar can't be turned into by weight. Enter how many ${unit || "units"} one jar is worth (tick “canned in the jar” if it is home-canned).` };
}
