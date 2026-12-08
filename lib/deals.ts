import { createHash } from "node:crypto";
import { hiddenKeySet } from "@/lib/hidden";
import { getStore, type Store } from "@/lib/db";
import { buildCatalog, matchItem, type CatalogEntry } from "@/lib/catalog";
import { loadHouseholdBundle } from "@/lib/households";

export type Deal = {
  id: string;
  householdId: string;
  itemKey: string | null;
  itemName: string;
  store: string;
  channel: "in_store" | "online";
  location: string;
  price: number | null;
  regularPrice: number | null;
  unit: string;
  validFrom: string | null;
  validTo: string | null;
  url: string | null;
  source: string;
  fetchedAt: number;
};

export type DealView = Deal & {
  match: { key: string; name: string; kind: "have" | "check"; target: number | null; list: string } | null;
  gotPurchaseId: string | null;
};

export const DEAL_COLUMNS =
  "id, household_id, item_key, item_name, store, channel, location, price, regular_price, unit, valid_from, valid_to, url, source, fetched_at, active";

export function todayInNewYork(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(String(v).replace(/[$,\s]/g, ""));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function rowToDeal(row: Record<string, unknown>): Deal {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    itemKey: row.item_key ? String(row.item_key) : null,
    itemName: String(row.item_name ?? ""),
    store: String(row.store ?? ""),
    channel: String(row.channel) === "online" ? "online" : "in_store",
    location: row.location ? String(row.location) : "",
    price: num(row.price),
    regularPrice: num(row.regular_price),
    unit: row.unit ? String(row.unit) : "",
    validFrom: row.valid_from ? String(row.valid_from) : null,
    validTo: row.valid_to ? String(row.valid_to) : null,
    url: row.url ? String(row.url) : null,
    source: row.source ? String(row.source) : "",
    fetchedAt: Number(row.fetched_at),
  };
}

export async function expireDeals(store: Store) {
  await store.run("UPDATE deals SET active = 0 WHERE active = 1 AND valid_to IS NOT NULL AND valid_to <> '' AND valid_to < ?", [todayInNewYork()]);
}

function resolve(deal: Deal, catalog: CatalogEntry[]): DealView["match"] {
  const entry = (deal.itemKey && catalog.find((e) => e.key === deal.itemKey)) || matchItem(catalog, deal.itemName, "unsure");
  return entry ? { key: entry.key, name: entry.name, kind: entry.kind, target: entry.target, list: entry.list } : null;
}

export async function listDeals(householdId: string): Promise<{ deals: DealView[]; updatedAt: number | null }> {
  const store = await getStore();
  await expireDeals(store);
  const rows = await store.all(`SELECT ${DEAL_COLUMNS} FROM deals WHERE household_id = ? AND active = 1 ORDER BY channel, store, item_name`, [householdId]);
  const got = await store.all(
    "SELECT id, deal_id FROM purchases WHERE household_id = ? AND deal_id IS NOT NULL ORDER BY purchased_at DESC",
    [householdId],
  );
  const gotMap = new Map<string, string>();
  for (const g of got) if (!gotMap.has(String(g.deal_id))) gotMap.set(String(g.deal_id), String(g.id));
  const latest = await store.get("SELECT MAX(fetched_at) AS t FROM deals WHERE household_id = ?", [householdId]);
  const bundle = await loadHouseholdBundle(householdId);
  const catalog = bundle ? buildCatalog(bundle).filter((e) => !e.excludeFromDeals) : [];
  const hidden = await hiddenKeySet(householdId).catch(() => new Set<string>());
  const deals = rows.map(rowToDeal).map((deal) => {
    const match = resolve(deal, catalog);
    // A "Don't need" item is never "On your list"
    return { ...deal, match: match && hidden.has(match.key) ? null : match, gotPurchaseId: gotMap.get(deal.id) ?? null };
  });
  return { deals, updatedAt: latest?.t ? Number(latest.t) : null };
}

export async function getDeal(householdId: string, id: string): Promise<DealView | null> {
  const store = await getStore();
  const row = await store.get(`SELECT ${DEAL_COLUMNS} FROM deals WHERE id = ? AND household_id = ?`, [id, householdId]);
  if (!row) return null;
  const bundle = await loadHouseholdBundle(householdId);
  const deal = rowToDeal(row);
  return { ...deal, match: resolve(deal, bundle ? buildCatalog(bundle) : []), gotPurchaseId: null };
}

export type DealInput = Record<string, unknown>;

export function normalizeDeal(householdId: string, input: DealInput, fetchedAt: number): { deal?: Deal; error?: string } {
  const itemName = String(input.item_name ?? "").trim();
  const store = String(input.store ?? "").trim();
  if (!itemName) return { error: "item_name is required" };
  if (!store) return { error: `store is required (${itemName})` };
  const channel = String(input.channel ?? "in_store") === "online" ? "online" : "in_store";
  const date = (v: unknown) => {
    const s = v ? String(v).slice(0, 10) : "";
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
  };
  const validFrom = date(input.valid_from);
  const validTo = date(input.valid_to);
  const location = String(input.location ?? "").trim().slice(0, 160);
  const id =
    typeof input.id === "string" && /^[\w-]{4,80}$/.test(input.id)
      ? `${householdId}-${input.id}`
      : createHash("sha1").update([householdId, store, location, itemName, channel, validFrom ?? ""].join("|").toLowerCase()).digest("hex").slice(0, 24);
  const url = typeof input.url === "string" && /^https?:\/\//.test(input.url) ? input.url.slice(0, 1000) : null;
  return {
    deal: {
      id,
      householdId,
      itemKey: typeof input.item_key === "string" && input.item_key ? input.item_key.slice(0, 80) : null,
      itemName: itemName.slice(0, 200),
      store: store.slice(0, 80),
      channel,
      location,
      price: num(input.price),
      regularPrice: num(input.regular_price),
      unit: String(input.unit ?? "").slice(0, 60),
      validFrom,
      validTo,
      url,
      source: String(input.source ?? "").slice(0, 300),
      fetchedAt,
    },
  };
}

export async function replaceDeals(householdId: string, deals: Deal[]) {
  const store = await getStore();
  await store.run("DELETE FROM deals WHERE household_id = ?", [householdId]);
  for (const d of deals) {
    await store.run(
      `INSERT OR REPLACE INTO deals (${DEAL_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [d.id, d.householdId, d.itemKey, d.itemName, d.store, d.channel, d.location, d.price, d.regularPrice, d.unit, d.validFrom, d.validTo, d.url, d.source, d.fetchedAt],
    );
  }
  await expireDeals(store);
}
