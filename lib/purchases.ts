import { randomBytes } from "node:crypto";
import type { Store } from "@/lib/db";

export type PurchaseInput = {
  householdId: string;
  username: string | null;
  itemKey: string | null;
  itemName: string;
  qty?: number | null;
  unit?: string | null;
  price?: number | null;
  store?: string | null;
  channel?: string | null;
  location?: string | null;
  dealId?: string | null;
  source: "deal" | "add" | "checklist" | "receipt";
  additionId?: string | null;
  markKey?: string | null;
  at?: number;
};

export type Purchase = {
  id: string;
  householdId: string;
  by: string;
  itemKey: string | null;
  itemName: string;
  qty: number | null;
  unit: string;
  price: number | null;
  store: string;
  channel: string;
  location: string;
  at: number;
  dealId: string | null;
  source: string;
  additionId: string | null;
  markKey: string | null;
};

export const PURCHASE_COLUMNS =
  "id, household_id, username, item_key, item_name, qty, unit, price, store, channel, location, purchased_at, deal_id, source, addition_id, mark_key";

export function rowToPurchase(row: Record<string, unknown>): Purchase {
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    by: row.username ? String(row.username) : "",
    itemKey: row.item_key ? String(row.item_key) : null,
    itemName: String(row.item_name ?? ""),
    qty: num(row.qty),
    unit: row.unit ? String(row.unit) : "",
    price: num(row.price),
    store: row.store ? String(row.store) : "",
    channel: row.channel ? String(row.channel) : "",
    location: row.location ? String(row.location) : "",
    at: Number(row.purchased_at),
    dealId: row.deal_id ? String(row.deal_id) : null,
    source: String(row.source),
    additionId: row.addition_id ? String(row.addition_id) : null,
    markKey: row.mark_key ? String(row.mark_key) : null,
  };
}

export async function logPurchase(store: Store, p: PurchaseInput): Promise<string> {
  const id = randomBytes(10).toString("hex");
  await store.run(
    `INSERT INTO purchases (${PURCHASE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id, p.householdId, p.username, p.itemKey, p.itemName.slice(0, 200), p.qty ?? null, p.unit ?? null,
      p.price ?? null, p.store ?? null, p.channel ?? null, p.location ?? null, p.at ?? Date.now(),
      p.dealId ?? null, p.source, p.additionId ?? null, p.markKey ?? null,
    ],
  );
  return id;
}

/** Maps a checklist mark key to the catalog key: food:<week>:rice -> food:rice. */
export function catalogKeyForMark(markKey: string): string {
  const parts = markKey.split(":");
  if ((parts[0] === "food" || parts[0] === "health") && parts.length >= 3) return `${parts[0]}:${parts.slice(2).join(":")}`;
  return markKey;
}

export function parseMoney(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
