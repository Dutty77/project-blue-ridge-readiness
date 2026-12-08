/**
 * Macro food inventory: real products a household has on its shelves (brand, size, count, calories and macros).
 * Stored in the additive pantry_items table, shared by everyone signed in to the household.
 * The food list and its check-offs (marks) are not changed by anything here.
 */
import { randomBytes } from "node:crypto";
import type { Store } from "@/lib/db";
import { MACROS } from "@/lib/food-macros";

export type PantryItem = {
  id: string;
  name: string;
  brand: string;
  size: string;
  qty: number;
  kcalEach: number;
  gramsEach: [number, number, number];
  servingsEach: number | null;
  sub: string;
  upc: string | null;
  photo: string | null;
  photoSource: string | null;
  nutrition: "off" | "est" | "mine";
  source: "typed" | "scan" | "receipt";
  receiptId: string | null;
  listKey: string | null;
  addedBy: string;
  updatedBy: string;
  createdAt: number;
  updatedAt: number;
};

export type ReceiptLineToCheck = {
  additionId: string;
  receiptId: string;
  store: string;
  date: string;
  name: string;
  qty: number;
  unit: string;
  category: string;
  matchedKey: string | null;
  matchedName: string | null;
  matchedList: string | null;
  flagged: boolean;
  food: boolean;
};

const SUB_IDS = new Set(MACROS.flatMap((m) => m.subs.map((s) => s.id)));
const clip = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const num = (v: unknown, max = 1e7) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0;
};
const https = (v: unknown) => {
  const s = clip(v, 500);
  return /^https:\/\/[^\s"'<>]+$/.test(s) ? s : null;
};

function rowToItem(r: Record<string, unknown>): PantryItem {
  return {
    id: String(r.id),
    name: String(r.name ?? ""),
    brand: String(r.brand ?? ""),
    size: String(r.size ?? ""),
    qty: Number(r.qty ?? 0),
    kcalEach: Number(r.kcal_each ?? 0),
    gramsEach: [Number(r.carbs_each ?? 0), Number(r.protein_each ?? 0), Number(r.fat_each ?? 0)],
    servingsEach: r.servings_each == null ? null : Number(r.servings_each),
    sub: String(r.sub),
    upc: r.upc ? String(r.upc) : null,
    photo: r.photo ? String(r.photo) : null,
    photoSource: r.photo_source ? String(r.photo_source) : null,
    nutrition: (["off", "est", "mine"].includes(String(r.nutrition)) ? String(r.nutrition) : "est") as PantryItem["nutrition"],
    source: (["typed", "scan", "receipt"].includes(String(r.source)) ? String(r.source) : "typed") as PantryItem["source"],
    receiptId: r.receipt_id ? String(r.receipt_id) : null,
    listKey: r.list_key ? String(r.list_key) : null,
    addedBy: String(r.added_by ?? ""),
    updatedBy: String(r.updated_by ?? ""),
    createdAt: Number(r.created_at ?? 0),
    updatedAt: Number(r.updated_at ?? 0),
  };
}

export async function listPantry(store: Store, householdId: string): Promise<PantryItem[]> {
  const rows = await store.all(`SELECT * FROM pantry_items WHERE household_id = ? AND qty > 0 ORDER BY updated_at DESC LIMIT 2000`, [householdId]);
  return rows.map(rowToItem);
}

export type ItemInput = Record<string, unknown>;

/** Cleans what the browser sent. Returns null when the item has no name or no valid subcategory. */
export function cleanItem(input: ItemInput) {
  const name = clip(input.name, 160);
  const sub = clip(input.sub, 40);
  if (!name || !SUB_IDS.has(sub)) return null;
  const grams = Array.isArray(input.gramsEach) ? input.gramsEach : [];
  const nutrition = ["off", "est", "mine"].includes(String(input.nutrition)) ? String(input.nutrition) : "mine";
  const upc = clip(input.upc, 20).replace(/\D/g, "") || null;
  const servings = num(input.servingsEach, 10000);
  return {
    name,
    brand: clip(input.brand, 80),
    size: clip(input.size, 60),
    kcalEach: num(input.kcalEach, 200000),
    grams: [num(grams[0], 20000), num(grams[1], 20000), num(grams[2], 20000)] as [number, number, number],
    servingsEach: servings > 0 ? servings : null,
    sub,
    upc,
    photo: https(input.photo),
    photoSource: https(input.photoSource),
    nutrition,
  };
}

type Clean = NonNullable<ReturnType<typeof cleanItem>>;

async function log(store: Store, householdId: string, itemId: string, delta: number, how: string, by: string) {
  await store.run(`INSERT INTO pantry_log (household_id, item_id, delta, how, username, at) VALUES (?, ?, ?, ?, ?, ?)`, [householdId, itemId, delta, how, by, Date.now()]);
}

/** Adds a product, or adds to the count of the same product (same barcode, or same name and size) already on the shelf. */
export async function addPantry(
  store: Store,
  householdId: string,
  item: Clean,
  qty: number,
  source: PantryItem["source"],
  by: string,
  link: { receiptId?: string | null; additionId?: string | null; listKey?: string | null } = {},
): Promise<PantryItem> {
  const now = Date.now();
  const same = item.upc
    ? await store.get(`SELECT * FROM pantry_items WHERE household_id = ? AND upc = ? AND COALESCE(list_key, '') = ? LIMIT 1`, [householdId, item.upc, link.listKey ?? ""])
    : await store.get(
        `SELECT * FROM pantry_items WHERE household_id = ? AND lower(name) = lower(?) AND lower(COALESCE(size, '')) = lower(?) AND COALESCE(list_key, '') = ? LIMIT 1`,
        [householdId, item.name, item.size, link.listKey ?? ""],
      );
  if (same) {
    const id = String(same.id);
    const keepPhoto = item.photo ?? (same.photo ? String(same.photo) : null);
    await store.run(
      `UPDATE pantry_items SET qty = qty + ?, name = ?, brand = ?, size = ?, kcal_each = ?, carbs_each = ?, protein_each = ?, fat_each = ?, servings_each = ?, sub = ?, photo = ?, photo_source = COALESCE(?, photo_source), nutrition = ?, updated_by = ?, updated_at = ? WHERE id = ? AND household_id = ?`,
      [qty, item.name, item.brand, item.size, item.kcalEach, ...item.grams, item.servingsEach, item.sub, keepPhoto, item.photoSource, item.nutrition, by, now, id, householdId],
    );
    await log(store, householdId, id, qty, source, by);
    return rowToItem((await store.get(`SELECT * FROM pantry_items WHERE id = ?`, [id]))!);
  }
  const id = randomBytes(10).toString("hex");
  await store.run(
    `INSERT INTO pantry_items (id, household_id, name, brand, size, qty, kcal_each, carbs_each, protein_each, fat_each, servings_each, sub, upc, photo, photo_source, nutrition, source, receipt_id, addition_id, list_key, added_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, householdId, item.name, item.brand, item.size, qty, item.kcalEach, ...item.grams, item.servingsEach, item.sub, item.upc, item.photo, item.photoSource,
      item.nutrition, source, link.receiptId ?? null, link.additionId ?? null, link.listKey ?? null, by, by, now, now,
    ],
  );
  await log(store, householdId, id, qty, source, by);
  return rowToItem((await store.get(`SELECT * FROM pantry_items WHERE id = ?`, [id]))!);
}

/** Changes the count by delta. A count of zero removes the product from the shelf (the row is kept with qty 0 so the log still makes sense). */
export async function bumpPantry(store: Store, householdId: string, id: string, delta: number, by: string): Promise<PantryItem | null> {
  const row = await store.get(`SELECT * FROM pantry_items WHERE id = ? AND household_id = ?`, [id, householdId]);
  if (!row) return null;
  const next = Math.max(0, Number(row.qty ?? 0) + delta);
  await store.run(`UPDATE pantry_items SET qty = ?, updated_by = ?, updated_at = ? WHERE id = ? AND household_id = ?`, [next, by, Date.now(), id, householdId]);
  await log(store, householdId, id, next - Number(row.qty ?? 0), "count", by);
  return rowToItem((await store.get(`SELECT * FROM pantry_items WHERE id = ?`, [id]))!);
}

export async function updatePantry(store: Store, householdId: string, id: string, item: Clean, by: string): Promise<PantryItem | null> {
  const row = await store.get(`SELECT id FROM pantry_items WHERE id = ? AND household_id = ?`, [id, householdId]);
  if (!row) return null;
  await store.run(
    `UPDATE pantry_items SET name = ?, brand = ?, size = ?, kcal_each = ?, carbs_each = ?, protein_each = ?, fat_each = ?, servings_each = ?, sub = ?, nutrition = ?, updated_by = ?, updated_at = ? WHERE id = ? AND household_id = ?`,
    [item.name, item.brand, item.size, item.kcalEach, ...item.grams, item.servingsEach, item.sub, item.nutrition, by, Date.now(), id, householdId],
  );
  return rowToItem((await store.get(`SELECT * FROM pantry_items WHERE id = ?`, [id]))!);
}

const FOOD_CATEGORIES = new Set(["food", "meat", "water", "unsure"]);

/** Receipt lines the household hasn't checked yet (added by the receipt routine, newest receipts first). */
export async function receiptLinesToCheck(store: Store, householdId: string): Promise<ReceiptLineToCheck[]> {
  const rows = await store.all(
    `SELECT a.id, a.receipt_id, a.name, a.qty, a.unit, a.category, a.matched_key, a.matched_name, a.matched_list, a.flagged,
            COALESCE(a.store, r.store) AS store, r.purchased_on
       FROM additions a JOIN receipts r ON r.id = a.receipt_id
      WHERE a.household_id = ? AND a.receipt_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM pantry_receipt_lines p WHERE p.addition_id = a.id)
      ORDER BY r.created_at DESC, a.created_at ASC LIMIT 200`,
    [householdId],
  );
  return rows.map((r) => {
    const category = String(r.category ?? "unsure");
    const matchedList = r.matched_list ? String(r.matched_list) : null;
    return {
      additionId: String(r.id),
      receiptId: String(r.receipt_id),
      store: String(r.store ?? ""),
      date: String(r.purchased_on ?? ""),
      name: String(r.name ?? ""),
      qty: Number(r.qty ?? 1) || 1,
      unit: String(r.unit ?? ""),
      category,
      matchedKey: r.matched_key ? String(r.matched_key) : null,
      matchedName: r.matched_name ? String(r.matched_name) : null,
      matchedList,
      flagged: Number(r.flagged ?? 0) === 1,
      food: matchedList ? matchedList === "food" : FOOD_CATEGORIES.has(category),
    };
  });
}

/** Saves the household's choices for receipt lines: ticked lines become pantry products, the rest are marked "not for the stockpile". */
export async function confirmReceiptLines(
  store: Store,
  householdId: string,
  decisions: Array<{ additionId: string; add: boolean; item?: ItemInput; qty?: number }>,
  by: string,
): Promise<{ added: PantryItem[]; skipped: number; errors: string[] }> {
  const added: PantryItem[] = [];
  const errors: string[] = [];
  let skipped = 0;
  for (const d of decisions.slice(0, 200)) {
    const id = clip(d.additionId, 40);
    const row = await store.get(
      `SELECT a.id, a.receipt_id, a.matched_key, a.matched_list FROM additions a WHERE a.id = ? AND a.household_id = ? AND a.receipt_id IS NOT NULL
         AND NOT EXISTS (SELECT 1 FROM pantry_receipt_lines p WHERE p.addition_id = a.id)`,
      [id, householdId],
    );
    if (!row) continue;
    const receiptId = String(row.receipt_id);
    let pantryId: string | null = null;
    if (d.add) {
      const item = cleanItem(d.item ?? {});
      const qty = num(d.qty, 100000);
      if (!item || qty <= 0) {
        errors.push(`A line needs a name, a place and a count above zero.`);
        continue;
      }
      const listKey = row.matched_list === "food" && row.matched_key ? String(row.matched_key) : null;
      const saved = await addPantry(store, householdId, item, qty, "receipt", by, { receiptId, additionId: id, listKey });
      added.push(saved);
      pantryId = saved.id;
    } else skipped += 1;
    await store.run(
      `INSERT OR IGNORE INTO pantry_receipt_lines (addition_id, household_id, receipt_id, decision, pantry_item_id, username, at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, householdId, receiptId, d.add ? "added" : "skipped", pantryId, by, Date.now()],
    );
  }
  return { added, skipped, errors };
}
