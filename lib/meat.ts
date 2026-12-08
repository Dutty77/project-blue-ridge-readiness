import raw from "@/data/shared/meat-game.json";
import { canOunces, convertJars, type ItemInfo } from "@/lib/jars";

/** Meat and game entries: pounds -> plan credit, shelf-life hint, blackout risk. Pure and shared by browser and server. */

type Data = typeof raw;
export const MEAT = raw as Data;
export type MeatTypeId = (typeof raw.types)[number]["id"];

export type MeatInput = {
  type: string;
  cuts: string[];
  storage: string;
  /** Total packaged pounds, or packages x pounds per package. */
  lb?: number | null;
  packages?: number | null;
  lbPerPackage?: number | null;
  /** Pressure-canned in jars: jar count/size/fill, and optionally the raw pounds that went in. */
  jars?: { sizeFlOz: number; count: number; fill: number } | null;
  /** Jerky/dehydrated: is the weight after drying (default) or the raw weight before drying. */
  weightIsFinished?: boolean;
  processedOn?: string | null; // YYYY-MM-DD
};

export type MeatResult = {
  ok: boolean;
  problem?: string;
  /** Pounds as stored (finished weight for jerky). */
  lb: number;
  /** Pounds counted toward the plan (jerky raw-equivalent). */
  creditLb: number;
  creditNote: string;
  label: string; // "Venison (deer), 40 lb, frozen"
  storageLabel: string;
  typeLabel: string;
  atRisk: boolean;
  hint: ShelfHint | null;
};

export type ShelfHint = { text: string; source: string; useFirstBy: string | null; qualityThrough: string | null; months: [number, number] | null };

const r2 = (n: number) => Math.round(n * 100) / 100;
export const typeLabel = (id: string) => MEAT.types.find((t) => t.id === id)?.label ?? id;
export const storageLabel = (id: string) => MEAT.storage.find((s) => s.id === id)?.label ?? id;
export const cutLabel = (id: string) => MEAT.cuts.find((c) => c.id === id)?.label ?? id;

function addMonths(iso: string, months: number): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + months, Number(m[3])));
  return d.toISOString().slice(0, 10);
}
export function prettyDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function shelfHint(input: Pick<MeatInput, "type" | "cuts" | "storage" | "processedOn">): ShelfHint | null {
  const group = MEAT.types.find((t) => t.id === input.type)?.group ?? "red";
  const on = input.processedOn || null;
  const withDates = (months: [number, number], text: string, source: string): ShelfHint => ({
    text, source, months,
    useFirstBy: on ? addMonths(on, months[0]) : null,
    qualityThrough: on ? addMonths(on, months[1]) : null,
  });
  if (input.storage === "frozen") {
    if (group === "fish") return { text: "No official freezer time for fish on the USDA chart, so no date is shown. Wrap airtight and use it first.", source: MEAT.freezer_months.source, useFirstBy: null, qualityThrough: null, months: null };
    const rules = (MEAT.freezer_rules as unknown as Record<string, Record<string, string> | undefined>)[group] ?? {};
    const lines = MEAT.freezer_months.lines as Record<string, { label: string; months: number[] }>;
    const picked = input.cuts.map((c) => rules[c]).filter(Boolean) as string[];
    let ids = Array.from(new Set(picked));
    if (!ids.length) {
      const dflt = (MEAT.freezer_rules.no_cut_default as Record<string, string | null>)[group];
      if (dflt) ids = [dflt];
    }
    if (!ids.length) return { text: "Pick the cuts to see a best-quality time (USDA gives a different time for ground, roasts, steaks and sausage).", source: MEAT.freezer_months.source, useFirstBy: null, qualityThrough: null, months: null };
    // shortest line wins: eat the soonest-expiring cut first
    let lo = 99, hi = 99, label = "";
    for (const id of ids) {
      const line = lines[id];
      if (line.months[1] < hi || (line.months[1] === hi && line.months[0] < lo)) { lo = line.months[0]; hi = line.months[1]; label = line.label; }
    }
    const range = lo === hi ? `${lo} months` : `${lo} to ${hi} months`;
    return withDates([lo, hi], `Best quality in the freezer (0 °F): ${range} (${label}). Frozen meat stays safe past that; only quality fades.`, MEAT.freezer_months.source);
  }
  if (input.storage === "canned") {
    return withDates(MEAT.canned.months as [number, number], MEAT.canned.label + ". " + MEAT.canned.note, MEAT.canned.source);
  }
  if (input.storage === "jerky") {
    return withDates(MEAT.jerky.pantry_months as [number, number], MEAT.jerky.pantry_label + ".", MEAT.jerky.pantry_source);
  }
  if (input.storage === "cured") return { text: MEAT.cured.label, source: "USDA FSIS and NCHFP guidance varies by recipe", useFirstBy: null, qualityThrough: null, months: null };
  if (input.storage === "freeze_dried") return { text: MEAT.freeze_dried.label, source: "", useFirstBy: null, qualityThrough: null, months: null };
  return null;
}

export function computeMeat(input: MeatInput): MeatResult {
  const empty = (problem: string): MeatResult => ({ ok: false, problem, lb: 0, creditLb: 0, creditNote: "", label: "", storageLabel: storageLabel(input.storage), typeLabel: typeLabel(input.type), atRisk: false, hint: null });
  if (!MEAT.types.some((t) => t.id === input.type)) return empty("Pick the kind of meat.");
  if (!MEAT.storage.some((s) => s.id === input.storage)) return empty("Pick how it is stored.");
  let lb = 0;
  let creditNote = "";
  if (input.storage === "canned" && input.jars && input.jars.count > 0 && !(input.lb && input.lb > 0)) {
    // jars: jar volume treated like can labels (1 fl oz of jar = 1 oz of meat) - an estimate
    lb = r2((input.jars.sizeFlOz * input.jars.fill * input.jars.count) / 16);
    creditNote = "Estimated from jar size (1 fl oz of jar treated as 1 oz of meat). Enter the pounds that went in for an exact count.";
  } else if (input.lb && input.lb > 0) {
    lb = r2(input.lb);
  } else if (input.packages && input.packages > 0 && input.lbPerPackage && input.lbPerPackage > 0) {
    lb = r2(input.packages * input.lbPerPackage);
  }
  if (!(lb > 0)) return empty("Enter the pounds (or packages and pounds per package).");
  if (lb > 5000) return empty("That is a lot of meat. Check the pounds.");
  let creditLb = lb;
  if (input.storage === "jerky" && input.weightIsFinished !== false) {
    creditLb = r2(lb * MEAT.jerky.raw_to_finished);
    creditNote = `Jerky counts as ${MEAT.jerky.raw_to_finished} lb of raw meat per finished pound (USDA FSIS: about 4 oz of jerky per raw pound).`;
  }
  if (input.storage === "freeze_dried") creditNote = "Counted at the weight you entered. Enter the raw weight before freeze-drying.";
  const tl = typeLabel(input.type);
  const jarsText = input.storage === "canned" && input.jars?.count ? ` (${convertJars({ ...input.jars }, null).jarText})` : "";
  const label = `${tl}, ${r2(lb)} lb, ${storageLabel(input.storage).toLowerCase()}${jarsText}`;
  return {
    ok: true, lb, creditLb, creditNote, label, storageLabel: storageLabel(input.storage), typeLabel: tl,
    atRisk: input.storage === "frozen",
    hint: shelfHint(input),
  };
}

/** Protein plan lines: a household's canned meat & fish items with a parsable can size. */
export type ProteinLine = { key: string; name: string; targetLb: number; packLb: number; targetPacks: number };

type FoodLike = { categories: Array<{ category: string; items: Array<{ key: string; name: string; unit?: string; pack?: string; pack_units?: number; packs_needed?: number }> }> };

export function proteinLines(food: FoodLike): ProteinLine[] {
  const out: ProteinLine[] = [];
  const cat = food.categories.filter((c) => c.category === MEAT.plan_credit.category_match);
  for (const c of cat) {
    for (const item of c.items) {
      const oz = canOunces(item.pack);
      const pu = Number(item.pack_units) || 1;
      const packs = Number(item.packs_needed) || 0;
      if (!oz || !packs || item.unit !== "cans") continue;
      const packLb = (oz * pu) / 16;
      out.push({ key: `food:${item.key}`, name: item.name, targetLb: r2(packs * packLb), packLb, targetPacks: packs });
    }
  }
  return out;
}

export type Allocation = { key: string; name: string; packs: number; lb: number };

/** Split the pounds across protein lines by each line's yearly target in pounds. */
export function allocate(creditLb: number, lines: ProteinLine[]): Allocation[] {
  const total = lines.reduce((s, l) => s + l.targetLb, 0);
  if (!(total > 0) || !(creditLb > 0)) return [];
  return lines.map((l) => {
    const share = (creditLb * l.targetLb) / total;
    return { key: l.key, name: l.name, lb: r2(share), packs: r2(share / l.packLb) };
  });
}

export function planPercent(creditLb: number, lines: ProteinLine[]) {
  const total = lines.reduce((s, l) => s + l.targetLb, 0);
  return total > 0 ? Math.round((creditLb / total) * 100) : null;
}

/** For the blackout risk line. */
export function freezerRisk(frozenLb: number) {
  const b = MEAT.blackout;
  return { frozenLb: r2(frozenLb), fullHours: b.full_freezer_hours, halfHours: b.half_full_freezer_hours, source: b.source };
}

export type { ItemInfo };
