import { getStore, type Store } from "@/lib/db";
import { buildCatalog, matchItem, type CatalogEntry } from "@/lib/catalog";
import { loadHouseholdBundle } from "@/lib/households";
import { currentHave, writeMark } from "@/lib/marks";
import type { JarInput, JarResult } from "@/lib/jars";
import type { MeatInput, MeatResult, Allocation } from "@/lib/meat";

/** Jar entry saved with an addition: what was typed and what it converted to. */
export type JarStored = { input: JarInput; result: JarResult; counted: boolean };
/** Meat/game entry saved with an addition. alloc is what was added to protein plan items, so Remove/Fix can take it back. */
export type MeatStored = { input: MeatInput; result: Pick<MeatResult, "lb" | "creditLb" | "creditNote" | "label" | "storageLabel" | "typeLabel" | "atRisk">; alloc: Allocation[]; counted: boolean };

export type Addition = {
  id: string;
  householdId: string;
  by: string;
  name: string;
  qty: number;
  unit: string;
  category: string;
  note: string;
  status: "matched" | "added" | "needs_sorting";
  matchedKey: string | null;
  matchedName: string | null;
  matchedList: string | null;
  sortNote: string;
  hasPhoto: boolean;
  at: number;
  updatedAt: number;
  receiptId: string | null;
  price: number | null;
  store: string;
  flagged: boolean;
  source: string;
  jar: JarStored | null;
  meat: MeatStored | null;
};

export const ADDITION_COLUMNS =
  "id, household_id, username, name, qty, unit, category, note, status, matched_key, matched_name, matched_list, sort_note, mime, CASE WHEN image_base64 IS NULL OR image_base64 = '' THEN 0 ELSE 1 END AS has_photo, created_at, updated_at, receipt_id, price, store, flagged, source, jar_json, meat_json";

function parseJson<T>(value: unknown): T | null {
  if (!value || typeof value !== "string") return null;
  try { return JSON.parse(value) as T; } catch { return null; }
}

export function rowToAddition(row: Record<string, unknown>): Addition {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    by: row.username ? String(row.username) : "",
    name: row.name ? String(row.name) : "",
    qty: Number(row.qty ?? 1) || 1,
    unit: row.unit ? String(row.unit) : "",
    category: row.category ? String(row.category) : "",
    note: row.note ? String(row.note) : "",
    status: String(row.status) as Addition["status"],
    matchedKey: row.matched_key ? String(row.matched_key) : null,
    matchedName: row.matched_name ? String(row.matched_name) : null,
    matchedList: row.matched_list ? String(row.matched_list) : null,
    sortNote: row.sort_note ? String(row.sort_note) : "",
    hasPhoto: Number(row.has_photo) === 1,
    at: Number(row.created_at),
    updatedAt: Number(row.updated_at ?? row.created_at),
    receiptId: row.receipt_id ? String(row.receipt_id) : null,
    price: row.price === null || row.price === undefined || row.price === "" ? null : Number(row.price),
    store: row.store ? String(row.store) : "",
    flagged: Number(row.flagged ?? 0) === 1,
    source: row.source ? String(row.source) : row.receipt_id ? "receipt" : "add",
    jar: parseJson<JarStored>(row.jar_json),
    meat: parseJson<MeatStored>(row.meat_json),
  };
}

export async function catalogFor(householdId: string): Promise<CatalogEntry[]> {
  const bundle = await loadHouseholdBundle(householdId);
  return bundle ? buildCatalog(bundle) : [];
}

/** Applies a matched addition to the household's lists. Returns a short human message. */
export async function applyMatch(
  store: Store,
  householdId: string,
  entry: CatalogEntry,
  qty: number,
  userId: number | null,
  username: string,
): Promise<string> {
  const at = Date.now();
  if (entry.kind === "have") {
    const next = Math.round(((await currentHave(store, householdId, entry.key)) + qty) * 100) / 100;
    await writeMark(store, householdId, entry.key, "have", String(next), userId, username, at);
    return `Added ${qty} to “${entry.name}”. You now have ${next}.`;
  }
  await writeMark(store, householdId, entry.key, "check", "1", userId, username, at);
  const countKey = `${entry.key}:n`;
  const count = Math.round(((await currentHave(store, householdId, countKey)) + qty) * 100) / 100;
  await writeMark(store, householdId, countKey, "have", String(count), userId, username, at);
  return count > 1 ? `Checked off “${entry.name}”. You now have ${count}.` : `Checked off “${entry.name}”.`;
}

/** Adds meat pounds to the protein plan items (have marks are in packs). */
export async function applyAllocation(store: Store, householdId: string, alloc: Allocation[], userId: number | null, username: string) {
  const at = Date.now();
  for (const a of alloc) {
    const next = Math.round(((await currentHave(store, householdId, a.key)) + a.packs) * 100) / 100;
    await writeMark(store, householdId, a.key, "have", String(next), userId, username, at);
  }
}

async function revertAllocation(store: Store, householdId: string, alloc: Allocation[], username: string) {
  const at = Date.now();
  for (const a of alloc) {
    const row = await store.get("SELECT kind, value FROM marks WHERE household_id = ? AND key = ?", [householdId, a.key]);
    if (!row || row.kind !== "have") continue;
    const next = Math.max(0, Math.round((Number(row.value) - a.packs) * 100) / 100);
    await writeMark(store, householdId, a.key, "have", String(next), null, username, at);
  }
}

export async function revertMatch(store: Store, addition: Addition, username: string) {
  if (addition.meat?.alloc?.length) {
    await revertAllocation(store, addition.householdId, addition.meat.alloc, username);
    return;
  }
  if (addition.status !== "matched" || !addition.matchedKey) return;
  const at = Date.now();
  const row = await store.get("SELECT kind, value FROM marks WHERE household_id = ? AND key = ?", [addition.householdId, addition.matchedKey]);
  if (!row) return;
  if (row.kind === "have") {
    const next = Math.max(0, Math.round((Number(row.value) - addition.qty) * 100) / 100);
    await writeMark(store, addition.householdId, addition.matchedKey, "have", String(next), null, username, at);
  } else {
    const countKey = `${addition.matchedKey}:n`;
    const before = await currentHave(store, addition.householdId, countKey);
    const left = Math.max(0, Math.round((before - addition.qty) * 100) / 100);
    if (before > 0) await writeMark(store, addition.householdId, countKey, "have", String(left), null, username, at);
    if (left <= 0) await writeMark(store, addition.householdId, addition.matchedKey, "check", "0", null, username, at);
  }
}

export async function getAddition(id: string): Promise<Addition | null> {
  const store = await getStore();
  const row = await store.get(`SELECT ${ADDITION_COLUMNS} FROM additions WHERE id = ?`, [id]);
  return row ? rowToAddition(row) : null;
}

export { matchItem };
