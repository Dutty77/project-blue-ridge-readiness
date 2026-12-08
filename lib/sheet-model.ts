/**
 * One model for the editable spreadsheet (xlsx + CSV) and the upload diff.
 * Rows carry the marks key, so an edited sheet maps straight back to the same check-offs and counts the app uses.
 */
import { getStore } from "@/lib/db";
import { buildCatalog, readDefense, readPower, type CatalogEntry } from "@/lib/catalog";
import { loadHouseholdBundle, type HouseholdBundle } from "@/lib/households";
import { resolveDefense, type DefenseFile } from "@/lib/defense";
import { resolvePower, type PowerFile } from "@/lib/power";
import { ADDITION_COLUMNS, rowToAddition } from "@/lib/additions";
import { listHidden } from "@/lib/hidden";
import { listNotes } from "@/lib/notes";
import { profileAnswers } from "@/lib/inventory-sheet";
import { resolveLocation, substituteStoreName } from "@/lib/location";
import { buildSeedBankView, readSeedBank, regionFor, seedBankCatalogRows } from "@/lib/seed-bank";

export const SHEET_COLUMNS = ["Key", "Section", "Category", "Item", "Unit", "Target", "Have", "Still need", "Price", "Store", "Notes"] as const;
export const SECTION_ORDER = ["Food", "Weekly", "Health", "Gear", "Power", "Defense", "Livestock", "Jars & meat", "Seed bank"] as const;
export type SectionName = (typeof SECTION_ORDER)[number];

export type SheetRow = {
  key: string;
  section: SectionName;
  category: string;
  item: string;
  unit: string;
  target: number | null;
  have: number;
  need: number | null;
  price: number | null;
  store: string;
  notes: string;
  /** how "Have" maps back: have = count mark, check = check + count, week = weekly check, info = read only */
  mode: "have" | "check" | "week" | "info";
  basePrice: number | null;
};

type Raw = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

function rawIndex(bundle: HouseholdBundle): Map<string, Raw> {
  const map = new Map<string, Raw>();
  const add = (prefix: string, file: unknown) => {
    const cats = (file as { categories?: Array<{ items?: Raw[] }> } | null)?.categories ?? [];
    for (const c of cats) for (const it of c.items ?? []) if (it?.key) map.set(`${prefix}:${String(it.key)}`, it);
  };
  add("food", bundle.food);
  add("dogfood", bundle.food);
  add("health", bundle.health);
  for (const it of ((bundle.health as { dog?: { items?: Raw[] } }).dog?.items ?? [])) if (it?.key) map.set(`doghealth:${String(it.key)}`, it);
  if (bundle.gear) {
    add("gear", bundle.gear);
    const live = (bundle.gear as { livestock?: Record<string, unknown> }).livestock;
    if (live) for (const part of Object.keys(live)) add("livestock", live[part]);
  }
  add("power", readPower());
  add("defense", readDefense());
  return map;
}

function sectionFor(e: CatalogEntry): SectionName {
  if (e.list === "food" || e.list === "dogfood") return "Food";
  if (e.list === "health" || e.list === "doghealth") return "Health";
  if (e.list === "power") return "Power";
  if (e.list === "defense") return "Defense";
  if (e.list === "livestock") return "Livestock";
  if (e.list === "seedbank") return "Seed bank";
  if (e.section === "Jars, bands and lids") return "Jars & meat";
  if (/\bseed/i.test(e.name) || /seed bank/i.test(e.section)) return "Seed bank";
  return "Gear";
}

export type SheetModel = { householdId: string; name: string; rows: SheetRow[]; validKeys: Map<string, SheetRow> };

export async function buildSheetModel(householdId: string): Promise<SheetModel | null> {
  const bundle = await loadHouseholdBundle(householdId);
  if (!bundle) return null;
  const store = await getStore();
  const marks = await store.all("SELECT key, kind, value FROM marks WHERE household_id = ?", [householdId]);
  const markMap = new Map(marks.map((m) => [String(m.key), m]));
  const hidden = new Set((await listHidden(householdId, store).catch(() => [])).map((h) => h.key));
  const notes = await listNotes(householdId, store).catch(() => ({} as Awaited<ReturnType<typeof listNotes>>));
  const answers = await profileAnswers(householdId);
  const loc = resolveLocation(householdId, answers, bundle.meta.place);
  const power = resolvePower(readPower() as unknown as PowerFile, householdId, answers);
  const powerSkip = new Set(power.items.filter((i) => i.fit === "no" || i.dupOf || (i.isAlternative && !i.owned)).map((i) => `power:${i.key}`));
  const defense = resolveDefense(readDefense() as unknown as DefenseFile, householdId, answers);
  const defenseKeep = new Set(defense.items.filter((i) => i.fit !== "no" && !i.dupOf && !(i.isAlternative && !i.owned) && (!i.optional || defense.systemsOn)).map((i) => `defense:${i.key}`));
  const raw = rawIndex(bundle);
  // Seed Bank: packets wanted, form and the verified price for this house's region
  const bank = readSeedBank();
  // the Seed Bank list only shows crops the house chose in its profile; keep the sheet in step with it
  const seedShown = new Set((buildSeedBankView(householdId, answers)?.categories ?? []).flatMap((c) => c.items.map((i) => i.key)));
  const seedInfo = new Map<string, { target: number | null; unit: string; price: number | null; store: string }>();
  if (bank && regionFor(householdId, bank, loc)) {
    const rows = new Map(seedBankCatalogRows(householdId, answers).map((r) => [r.key, r]));
    for (const c of bank.crops) {
      const row = rows.get(`seedbank:${c.id}`);
      if (row) seedInfo.set(row.key, { target: row.target, unit: c.form === "seed" ? "seed packets" : c.form, price: c.price?.amount ?? null, store: c.price?.vendor ?? "" });
    }
    for (const p of bank.plants) {
      const row = rows.get(`seedbank:${p.id}`);
      if (row) seedInfo.set(row.key, { target: null, unit: `plants (${p.kind})`, price: null, store: "" });
    }
  }
  const rows: SheetRow[] = [];
  const validKeys = new Map<string, SheetRow>();
  const markNum = (key: string) => { const m = markMap.get(key); return m && m.kind === "have" ? Number(m.value) || 0 : 0; };

  for (const e of buildCatalog(bundle)) {
    if (hidden.has(e.key)) continue;
    const r = raw.get(e.key) ?? {};
    let have: number;
    if (e.kind === "have") have = markNum(e.key);
    else {
      const checked = String(markMap.get(e.key)?.value ?? "") === "1";
      const count = markNum(`${e.key}:n`);
      have = checked ? Math.max(1, count) : count;
    }
    const seed = e.list === "seedbank" ? seedInfo.get(e.key) : undefined;
    const target = e.kind === "have" ? e.target : e.list === "seedbank" ? seed?.target ?? 1 : num(r.year_qty) ?? 1;
    const basePrice = seed ? seed.price : num(r.pack_price) ?? num(r.price);
    const note = notes[e.key];
    const row: SheetRow = {
      key: e.key, section: sectionFor(e), category: e.section, item: e.name,
      unit: seed ? seed.unit : e.kind === "have" ? (str(r.pack) ? `packs of ${str(r.pack)}` : str(r.unit) || "each") : str(r.unit) || "each",
      target, have, need: target != null ? Math.max(0, Math.round((target - have) * 100) / 100) : null,
      price: note?.price ?? basePrice, store: substituteStoreName(seed ? seed.store : str(r.best_store), loc), notes: note?.note ?? "", mode: e.kind, basePrice,
    };
    validKeys.set(e.key, row); // every list key can be uploaded, even ones this sheet leaves out
    if (e.list === "seedbank" && !seedShown.has(e.key) && !have) continue;
    if (powerSkip.has(e.key) && !have) continue;
    if (e.list === "defense" && !defenseKeep.has(e.key) && !have) continue;
    rows.push(row);
  }

  // Weekly shopping lists: one row per item per week; Have = 1 when it was checked off that week
  for (const [kind, file] of [["food", bundle.weeklyFood], ["health", bundle.weeklyHealth]] as const) {
    const weeks = (file as unknown as { weeks?: Array<{ week: number; date?: string; items?: Raw[] }> }).weeks ?? [];
    for (const w of weeks) {
      for (const it of w.items ?? []) {
        if (!it?.key) continue;
        const key = `${kind}:${w.week}:${String(it.key)}`;
        const done = String(markMap.get(key)?.value ?? "") === "1" ? 1 : 0;
        const note = notes[key];
        const basePrice = num(it.cost);
        const row: SheetRow = {
          key, section: "Weekly", category: `Week ${w.week}${w.date ? ` (${w.date})` : ""} · ${kind === "food" ? "Food" : "Health"}`,
          item: str(it.item), unit: str(it.pack) ? `${num(it.packs) ?? 1} × ${str(it.pack)}` : str(it.unit), target: 1, have: done, need: done ? 0 : 1,
          price: note?.price ?? basePrice, store: str(it.store), notes: note?.note ?? "", mode: "week", basePrice,
        };
        validKeys.set(key, row);
        rows.push(row);
      }
    }
  }

  // Jars and meat already logged (read only here; change them in the app)
  const additions = (await store.all(`SELECT ${ADDITION_COLUMNS} FROM additions WHERE household_id = ? ORDER BY created_at DESC`, [householdId])).map(rowToAddition);
  for (const a of additions) {
    const jar = (a as unknown as { jar?: { result?: { display?: string } } | null }).jar;
    const meat = (a as unknown as { meat?: { result?: { label?: string; lb?: number; storageLabel?: string } } | null }).meat;
    if (!jar && !meat) continue;
    const key = `addition:${a.id}`;
    const row: SheetRow = {
      key, section: "Jars & meat", category: jar ? "Home-canned jars (logged)" : "Meat & game (logged)",
      item: jar ? `${a.name}: ${jar.result?.display ?? ""}` : meat?.result?.label ?? a.name, unit: jar ? "jars" : "lb",
      target: null, have: jar ? a.qty : meat?.result?.lb ?? a.qty, need: null, price: a.price, store: a.store || "",
      notes: [a.note, meat?.result?.storageLabel].filter(Boolean).join(" · "), mode: "info", basePrice: a.price,
    };
    validKeys.set(key, row);
    rows.push(row);
  }
  return { householdId, name: bundle.meta.name, rows, validKeys };
}

/* ---------- Upload diff ---------- */
export type UploadRow = { sheet: string; row: number; cells: Record<string, unknown> };
export type Change = { sheet: string; row: number; key: string; item: string; field: "Have" | "Notes" | "Price"; from: string; to: string };
export type NewRow = { sheet: string; row: number; name: string; qty: number; unit: string; category: string; note: string; price: number | null; store: string };
export type RowError = { sheet: string; row: number; message: string };
export type UploadPlan = {
  changes: Change[];
  additions: NewRow[];
  errors: RowError[];
  skipped: number;
  apply: { checks: Record<string, boolean>; have: Record<string, number>; notes: Array<{ key: string; note?: string; price?: number | null }>; additions: NewRow[] };
};

const SECTION_CATEGORY: Record<string, string> = {
  food: "food", weekly: "food", health: "health", gear: "gear", power: "power", defense: "hunting", livestock: "livestock", "jars & meat": "preservation", "seed bank": "seeds",
};

function cellText(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as { result?: unknown; text?: unknown; richText?: Array<{ text: string }>; hyperlink?: unknown };
    if (o.richText) return o.richText.map((t) => t.text).join("").trim();
    if (o.text !== undefined) return cellText(o.text);
    if (o.result !== undefined) return cellText(o.result);
  }
  return String(v).trim();
}

function parseNumber(text: string): number | null | "bad" {
  if (text === "") return null;
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return "bad";
  return Number(cleaned);
}

const fmt = (n: number | null) => (n == null ? "blank" : String(Math.round(n * 100) / 100));
const fmtMoney = (n: number | null) => (n == null ? "blank" : `$${n.toFixed(2)}`);

export function planUpload(model: SheetModel, rows: UploadRow[]): UploadPlan {
  const plan: UploadPlan = { changes: [], additions: [], errors: [], skipped: 0, apply: { checks: {}, have: {}, notes: [], additions: [] } };
  const seen = new Map<string, string>();
  for (const r of rows) {
    const get = (col: string) => cellText(r.cells[col.toLowerCase()]);
    const key = get("Key");
    const item = get("Item");
    const where = { sheet: r.sheet, row: r.row };
    const haveText = get("Have");
    const priceText = get("Price");
    const noteText = get("Notes");
    if (!key) {
      if (!item) { plan.skipped += 1; continue; }
      const qty = parseNumber(haveText);
      const price = parseNumber(priceText);
      if (qty === "bad" || (typeof qty === "number" && (qty <= 0 || qty > 100000))) { plan.errors.push({ ...where, message: `“${item}”: Have must be a number above 0 (you typed “${haveText}”).` }); continue; }
      if (price === "bad" || (typeof price === "number" && (price < 0 || price > 100000))) { plan.errors.push({ ...where, message: `“${item}”: Price must be a number like 12.50 (you typed “${priceText}”).` }); continue; }
      if (item.length > 200) { plan.errors.push({ ...where, message: "Item name is too long (200 characters at most)." }); continue; }
      const section = (get("Section") || r.sheet).toLowerCase();
      const add: NewRow = { ...where, name: item, qty: typeof qty === "number" ? qty : 1, unit: get("Unit").slice(0, 40), category: SECTION_CATEGORY[section] ?? "unsure", note: noteText.slice(0, 500), price: typeof price === "number" ? price : null, store: get("Store").slice(0, 80) };
      plan.additions.push(add);
      plan.apply.additions.push(add);
      continue;
    }
    const base = model.validKeys.get(key);
    if (!base) {
      plan.errors.push({ ...where, message: `Unknown item key “${key.slice(0, 60)}”. Don't change the hidden Key column; put new things on a blank row with no key.` });
      continue;
    }
    if (seen.has(key)) {
      plan.errors.push({ ...where, message: `“${base.item}” appears twice (also ${seen.get(key)}). Only the first one was used.` });
      continue;
    }
    seen.set(key, `${r.sheet} row ${r.row}`);
    if (base.mode === "info") {
      if (haveText && parseNumber(haveText) !== base.have) plan.errors.push({ ...where, message: `“${base.item}” is a logged jar or meat entry. Change it in the app (I bought → Jars / Meat & game).` });
      continue;
    }
    const have = parseNumber(haveText);
    if (have === "bad") { plan.errors.push({ ...where, message: `“${base.item}”: Have must be a number (you typed “${haveText}”).` }); continue; }
    if (typeof have === "number" && (have < 0 || have > 100000)) { plan.errors.push({ ...where, message: `“${base.item}”: Have must be between 0 and 100,000.` }); continue; }
    if (base.mode === "week" && typeof have === "number" && have !== 0 && have !== 1) { plan.errors.push({ ...where, message: `“${base.item}” (${base.category}): use 1 for bought or 0 for not yet.` }); continue; }
    const price = parseNumber(priceText);
    if (price === "bad" || (typeof price === "number" && (price < 0 || price > 100000))) { plan.errors.push({ ...where, message: `“${base.item}”: Price must be a number like 12.50 (you typed “${priceText}”).` }); continue; }

    if (typeof have === "number" && Math.abs(have - base.have) > 0.004) {
      const u = base.mode === "have" ? (base.unit.startsWith("packs") ? " packs" : ` ${base.unit}`) : base.mode === "check" ? ` ${base.unit || "each"}` : "";
      const show = (n: number) => (base.mode === "week" ? (n > 0 ? "bought" : "not yet") : `${fmt(n)}${u}`);
      plan.changes.push({ ...where, key, item: base.mode === "week" ? `${base.item} (${base.category})` : base.item, field: "Have", from: show(base.have), to: show(have) });
      if (base.mode === "have") plan.apply.have[key] = have;
      else if (base.mode === "week") plan.apply.checks[key] = have > 0;
      else { plan.apply.have[`${key}:n`] = have; plan.apply.checks[key] = have > 0; }
    }
    const noteChange = noteText !== base.notes;
    const priceNow = base.price;
    const priceChange = priceText !== "" ? typeof price === "number" && (priceNow == null || Math.abs(price - priceNow) > 0.004) : false;
    if (noteChange || priceChange) {
      const entry: { key: string; note?: string; price?: number | null } = { key };
      if (noteChange) {
        entry.note = noteText.slice(0, 500);
        plan.changes.push({ ...where, key, item: base.item, field: "Notes", from: base.notes || "blank", to: noteText || "blank" });
      }
      if (priceChange && typeof price === "number") {
        entry.price = base.basePrice != null && Math.abs(price - base.basePrice) < 0.005 ? null : price;
        plan.changes.push({ ...where, key, item: base.item, field: "Price", from: fmtMoney(priceNow), to: fmtMoney(price) });
      }
      plan.apply.notes.push(entry);
    }
  }
  return plan;
}
