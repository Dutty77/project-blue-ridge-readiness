import { randomBytes } from "node:crypto";
import { getStore, type Store } from "@/lib/db";
import { ITEM_KEY_RE, baseItemKey, normalizeProductName, type NotForUsEntry, type NotForUsInput } from "@/lib/not-for-us-match";

export { baseItemKey, dealMatchesNotForUs, normalizeProductName } from "@/lib/not-for-us-match";
export type { NotForUsEntry, NotForUsInput } from "@/lib/not-for-us-match";

/**
 * "Not for us": products a household does not want suggested (deals, sales), with an optional reason.
 * Separate from "Don't need" (item_hidden), which takes a plan item off the household's lists.
 */
const COLUMNS = "id, household_id, item_key, product_name, brand, store, url, reason, added_by, created_at, source";

function nyDate(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

const str = (v: unknown, max: number): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, " ").trim().slice(0, max);
  return s ? s : null;
};

function rowToEntry(row: Record<string, unknown>): NotForUsEntry {
  const at = Number(row.created_at);
  const source = row.source ? String(row.source) : null;
  return {
    id: String(row.id),
    household: String(row.household_id),
    itemKey: row.item_key ? String(row.item_key) : null,
    productName: String(row.product_name ?? ""),
    brand: row.brand ? String(row.brand) : null,
    store: row.store ? String(row.store) : null,
    url: row.url ? String(row.url) : null,
    reason: row.reason ? String(row.reason) : null,
    who: row.added_by ? String(row.added_by) : null,
    at,
    date: nyDate(at),
    source: source === "deal" || source === "list" || source === "routine" ? source : null,
  };
}

export async function listNotForUs(householdId: string, store?: Store): Promise<NotForUsEntry[]> {
  const db = store ?? (await getStore());
  const rows = await db.all(`SELECT ${COLUMNS} FROM not_for_us WHERE household_id = ? ORDER BY created_at DESC`, [householdId]);
  return rows.map(rowToEntry);
}

export function cleanNotForUsInput(input: NotForUsInput): { ok: true; value: Omit<NotForUsEntry, "id" | "household" | "at" | "date" | "who"> & { who: string | null } } | { ok: false; error: string } {
  const productName = str(input.productName, 200);
  if (!productName) return { ok: false, error: "A product name is required." };
  let itemKey = str(input.itemKey, 100);
  if (itemKey) {
    itemKey = baseItemKey(itemKey);
    if (!ITEM_KEY_RE.test(itemKey)) return { ok: false, error: "Bad item key." };
  }
  const urlRaw = str(input.url, 1000);
  const url = urlRaw && /^https?:\/\//i.test(urlRaw) ? urlRaw : null;
  const sourceRaw = str(input.source, 20);
  const source = sourceRaw === "deal" || sourceRaw === "list" || sourceRaw === "routine" ? sourceRaw : null;
  return {
    ok: true,
    value: {
      itemKey,
      productName,
      brand: str(input.brand, 80),
      store: str(input.store, 120),
      url,
      reason: str(input.reason, 200),
      who: str(input.who, 60),
      source,
    },
  };
}

/** Two entries are the same when their normalized product names match, or when both name the same list item and came from a list. */
function sameEntry(a: { itemKey: string | null; productName: string; source: string | null }, b: { itemKey: string | null; productName: string; source: string | null }) {
  if (normalizeProductName(a.productName) === normalizeProductName(b.productName)) return true;
  return Boolean(a.itemKey && b.itemKey && a.itemKey === b.itemKey && a.source === "list" && b.source === "list");
}

/** Add an entry, or return the existing one when this product is already on the household's list. */
export async function addNotForUs(householdId: string, input: NotForUsInput, memberName: string | null): Promise<{ entry: NotForUsEntry; created: boolean } | { error: string }> {
  const cleaned = cleanNotForUsInput(input);
  if (!cleaned.ok) return { error: cleaned.error };
  const v = cleaned.value;
  const store = await getStore();
  const existing = (await listNotForUs(householdId, store)).find((e) => sameEntry(e, v));
  if (existing) {
    // Fill in a reason if the earlier entry had none.
    if (!existing.reason && v.reason) {
      await store.run("UPDATE not_for_us SET reason = ? WHERE id = ? AND household_id = ?", [v.reason, existing.id, householdId]);
      return { entry: { ...existing, reason: v.reason }, created: false };
    }
    return { entry: existing, created: false };
  }
  const id = randomBytes(9).toString("hex");
  const at = Date.now();
  const who = memberName ?? v.who;
  await store.run(
    `INSERT INTO not_for_us (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, householdId, v.itemKey, v.productName, v.brand, v.store, v.url, v.reason, who, at, v.source],
  );
  return { entry: { id, household: householdId, ...v, who, at, date: nyDate(at) }, created: true };
}

export async function removeNotForUs(householdId: string, id: string): Promise<boolean> {
  const store = await getStore();
  const row = await store.get("SELECT id FROM not_for_us WHERE id = ? AND household_id = ?", [id, householdId]);
  if (!row) return false;
  await store.run("DELETE FROM not_for_us WHERE id = ? AND household_id = ?", [id, householdId]);
  return true;
}

