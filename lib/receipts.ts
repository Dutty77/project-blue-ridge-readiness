import { randomBytes } from "node:crypto";
import type { Store } from "@/lib/db";
import { ADD_CATEGORIES } from "@/lib/add-categories";
import { ADDITION_COLUMNS, applyMatch, catalogFor, matchItem, revertMatch, rowToAddition, type Addition } from "@/lib/additions";
import { logPurchase, parseMoney } from "@/lib/purchases";

export const RECEIPT_MAX_IMAGES = 12;
export type ReceiptStatus = "pending" | "done" | "unreadable";

export type Receipt = {
  id: string;
  householdId: string;
  by: string;
  store: string;
  date: string;
  status: ReceiptStatus;
  note: string;
  imageCount: number;
  at: number;
  updatedAt: number;
  processedAt: number | null;
  processedBy: string;
};

export const RECEIPT_COLUMNS =
  "id, household_id, username, store, purchased_on, status, note, image_count, created_at, updated_at, processed_at, processed_by";

export function rowToReceipt(row: Record<string, unknown>): Receipt {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    by: row.username ? String(row.username) : "",
    store: row.store ? String(row.store) : "",
    date: row.purchased_on ? String(row.purchased_on) : "",
    status: (String(row.status) as ReceiptStatus) || "pending",
    note: row.note ? String(row.note) : "",
    imageCount: Number(row.image_count ?? 0),
    at: Number(row.created_at),
    updatedAt: Number(row.updated_at ?? row.created_at),
    processedAt: row.processed_at ? Number(row.processed_at) : null,
    processedBy: row.processed_by ? String(row.processed_by) : "",
  };
}

export async function getReceipt(store: Store, id: string): Promise<Receipt | null> {
  const row = await store.get(`SELECT ${RECEIPT_COLUMNS} FROM receipts WHERE id = ?`, [id]);
  return row ? rowToReceipt(row) : null;
}

export async function receiptItems(store: Store, receiptId: string): Promise<Addition[]> {
  const rows = await store.all(`SELECT ${ADDITION_COLUMNS} FROM additions WHERE receipt_id = ? ORDER BY created_at ASC`, [receiptId]);
  return rows.map(rowToAddition);
}

/** A date like 2026-12-05 → noon New York time that day (so it lands on the right day in sheets). */
export function dateToMs(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const ms = Date.parse(`${date}T12:00:00-05:00`);
  return Number.isFinite(ms) ? ms : null;
}

export type LineInput = {
  name?: unknown;
  qty?: unknown;
  unit?: unknown;
  category?: unknown;
  price?: unknown;
  store?: unknown;
  matched_key?: unknown;
  flagged?: unknown;
  note?: unknown;
};

export type LineResult = {
  ok: boolean;
  id?: string;
  name?: string;
  status?: Addition["status"];
  matchedKey?: string | null;
  matchedName?: string | null;
  message?: string;
  error?: string;
};

/** Adds parsed receipt lines through the same matching/inventory path as additions. */
export async function addReceiptLines(store: Store, receipt: Receipt, lines: LineInput[], by = "your assistant"): Promise<LineResult[]> {
  const catalog = await catalogFor(receipt.householdId);
  const results: LineResult[] = [];
  const purchasedAt = dateToMs(receipt.date) ?? receipt.at;
  for (const line of lines) {
    const name = typeof line.name === "string" ? line.name.trim().slice(0, 160) : "";
    if (!name) {
      results.push({ ok: false, error: "Each line needs a name." });
      continue;
    }
    const qtyRaw = Number(line.qty ?? 1);
    const qty = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(qtyRaw, 100000) : 1;
    const unit = typeof line.unit === "string" ? line.unit.trim().slice(0, 40) : "";
    const category = typeof line.category === "string" && ADD_CATEGORIES.some((c) => c.value === line.category) ? line.category : "unsure";
    const price = parseMoney(line.price);
    const storeName = (typeof line.store === "string" && line.store.trim() ? line.store.trim() : receipt.store).slice(0, 80);
    const flagged = line.flagged === true || line.flagged === 1 || line.flagged === "true";
    const note = typeof line.note === "string" ? line.note.trim().slice(0, 500) : "";
    let entry = null;
    if (typeof line.matched_key === "string" && line.matched_key) {
      entry = catalog.find((e) => e.key === line.matched_key) ?? null;
      if (!entry) {
        results.push({ ok: false, name, error: `No item ${line.matched_key} on this household's lists.` });
        continue;
      }
    } else if (line.matched_key !== null) {
      entry = matchItem(catalog, name, category);
    }
    const id = randomBytes(12).toString("hex");
    const now = Date.now();
    let message = "Saved to My Additions.";
    if (entry) message = await applyMatch(store, receipt.householdId, entry, qty, null, by);
    await store.run(
      `INSERT INTO additions (id, household_id, username, name, qty, unit, category, note, status, matched_key, matched_name, matched_list, sort_note, mime, image_base64, created_at, updated_at, receipt_id, price, store, flagged, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, 'receipt')`,
      [
        id, receipt.householdId, receipt.by || by, name, qty, unit, category, note,
        entry ? "matched" : "added", entry?.key ?? null, entry?.name ?? null, entry?.list ?? null,
        `From a receipt${receipt.store ? ` at ${receipt.store}` : ""}, added by ${by}`,
        now, now, receipt.id, price, storeName || null, flagged ? 1 : 0,
      ],
    );
    await logPurchase(store, {
      householdId: receipt.householdId,
      username: receipt.by || by,
      itemKey: entry?.key ?? null,
      itemName: entry?.name ?? name,
      qty,
      unit,
      price,
      store: storeName || null,
      source: "receipt",
      additionId: id,
      markKey: entry?.key ?? null,
      at: purchasedAt,
    });
    results.push({ ok: true, id, name, status: entry ? "matched" : "added", matchedKey: entry?.key ?? null, matchedName: entry?.name ?? null, message });
  }
  return results;
}

/** Removes one addition and reverses whatever it did to the lists. */
export async function removeAddition(store: Store, addition: Addition, by: string) {
  await revertMatch(store, addition, by);
  await store.run("DELETE FROM additions WHERE id = ?", [addition.id]);
  await store.run("DELETE FROM purchases WHERE addition_id = ?", [addition.id]);
}

export async function deleteReceipt(store: Store, receipt: Receipt, withItems: boolean, by: string) {
  if (withItems) for (const item of await receiptItems(store, receipt.id)) await removeAddition(store, item, by);
  else await store.run("UPDATE additions SET receipt_id = NULL WHERE receipt_id = ?", [receipt.id]);
  await store.run("DELETE FROM receipt_images WHERE receipt_id = ?", [receipt.id]);
  await store.run("DELETE FROM receipts WHERE id = ?", [receipt.id]);
}
