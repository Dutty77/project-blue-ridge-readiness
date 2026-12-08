import { getStore } from "@/lib/db";
import { readSeedBank, type SeedBankFile, type SeedBankView } from "@/lib/seed-bank";

/**
 * Verified seed and plant prices kept in the database, so a weekly routine can update them
 * without a redeploy. One row per (item, region, vendor). The Seed Bank page shows the cheapest
 * verified vendor and falls back to the JSON price, then to the "check a seed company" text.
 */

export type SeedPriceRow = { item_id: string; region: string; vendor: string; price: number; unit: string; url: string; checked_at: string; note: string | null };

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

export function itemExists(bank: SeedBankFile, itemId: string, region: string): { ok: boolean; reason?: string } {
  if (!bank.regions[region]) return { ok: false, reason: `unknown region "${region}" (use ${Object.keys(bank.regions).join(", ")})` };
  if (itemId === bank.cannabis?.id) return { ok: false, reason: "cannabis seeds are never priced here" };
  const inCrops = bank.crops.some((c) => c.id === itemId && c.regions[region]);
  const inPlants = bank.plants.some((p) => p.id === itemId && p.regions[region]);
  return inCrops || inPlants ? { ok: true } : { ok: false, reason: `"${itemId}" is not on the ${region} list` };
}

function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/** Validate one price entry. Returns a row or an error message. */
export function normalizeSeedPrice(input: Record<string, unknown>, bank: SeedBankFile): { row?: SeedPriceRow; error?: string } {
  const rawItem = text(input.item_id ?? input.item_key ?? input.item, 80);
  const itemId = rawItem.replace(/^seedbank:/, "");
  let region = text(input.region, 40);
  if (!region && typeof input.household_id === "string") region = bank.household_region[input.household_id] ?? "";
  if (!itemId) return { error: "item_id is required (e.g. \"tomato\" or \"seedbank:tomato\")" };
  const label = `${itemId}/${region || "?"}`;
  const exists = itemExists(bank, itemId, region);
  if (!exists.ok) return { error: `${label}: ${exists.reason}` };
  const amount = typeof input.price === "string" ? Number(input.price.replace(/[$,\s]/g, "")) : Number(input.price);
  if (!Number.isFinite(amount) || amount <= 0 || amount >= 10000) return { error: `${label}: price must be a number above 0` };
  const vendor = text(input.vendor, 80);
  if (!vendor) return { error: `${label}: vendor is required` };
  const unit = text(input.unit ?? input.pack, 120);
  if (!unit) return { error: `${label}: unit (pack size, e.g. "packet, about 30 seeds") is required` };
  const url = text(input.url ?? input.link, 500);
  if (!/^https?:\/\/[^\s]+$/i.test(url)) return { error: `${label}: url must be an http(s) link to the listing` };
  const checked = text(input.checked_at ?? input.checked ?? input.date_checked, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(checked) || Number.isNaN(Date.parse(checked))) return { error: `${label}: checked_at must be YYYY-MM-DD` };
  if (checked > new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10)) return { error: `${label}: checked_at is in the future` };
  const note = text(input.note, 200) || null;
  return { row: { item_id: itemId, region, vendor, price: Math.round(amount * 100) / 100, unit, url, checked_at: checked, note } };
}

export async function upsertSeedPrices(rows: SeedPriceRow[], replaceRegions: string[] = []): Promise<void> {
  const store = await getStore();
  for (const region of replaceRegions) await store.run("DELETE FROM seed_prices WHERE region = ?", [region]);
  const now = Date.now();
  for (const r of rows) {
    await store.run(
      `INSERT INTO seed_prices (item_id, region, vendor, price, unit, url, checked_at, note, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (item_id, region, vendor) DO UPDATE SET price = excluded.price, unit = excluded.unit, url = excluded.url, checked_at = excluded.checked_at, note = excluded.note, updated_at = excluded.updated_at`,
      [r.item_id, r.region, r.vendor, r.price, r.unit, r.url, r.checked_at, r.note, now],
    );
  }
}

export async function listSeedPrices(filter: { region?: string; item?: string } = {}): Promise<SeedPriceRow[]> {
  const store = await getStore();
  const where: string[] = [];
  const args: string[] = [];
  if (filter.region) { where.push("region = ?"); args.push(filter.region); }
  if (filter.item) { where.push("item_id = ?"); args.push(filter.item.replace(/^seedbank:/, "")); }
  const rows = await store.all(
    `SELECT item_id, region, vendor, price, unit, url, checked_at, note FROM seed_prices ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY region, item_id, price, vendor`,
    args,
  );
  return rows.map((r) => ({
    item_id: String(r.item_id), region: String(r.region), vendor: String(r.vendor), price: Number(r.price), unit: String(r.unit),
    url: String(r.url), checked_at: String(r.checked_at), note: r.note == null ? null : String(r.note),
  }));
}

export async function deleteSeedPrices(opts: { region: string; item?: string; vendor?: string }): Promise<void> {
  const store = await getStore();
  const where = ["region = ?"];
  const args: string[] = [opts.region];
  if (opts.item) { where.push("item_id = ?"); args.push(opts.item.replace(/^seedbank:/, "")); }
  if (opts.vendor) { where.push("vendor = ?"); args.push(opts.vendor); }
  await store.run(`DELETE FROM seed_prices WHERE ${where.join(" AND ")}`, args);
}

const STALE_DAYS = 45;

/** Merge database prices over the JSON prices on a built view. Cheapest verified vendor wins. */
export async function withDbSeedPrices(view: SeedBankView): Promise<SeedBankView> {
  let rows: SeedPriceRow[] = [];
  try {
    rows = await listSeedPrices({ region: view.regionId });
  } catch {
    return view;
  }
  if (!rows.length) return view;
  const by = new Map<string, SeedPriceRow[]>();
  for (const r of rows) by.set(r.item_id, [...(by.get(r.item_id) ?? []), r]);
  const todayMs = Date.parse(today());
  return {
    ...view,
    categories: view.categories.map((c) => ({
      ...c,
      items: c.items.map((i) => {
        const list = by.get(i.id);
        if (!list?.length || i.kind === "cannabis") return i;
        const best = [...list].sort((a, b) => a.price - b.price || b.checked_at.localeCompare(a.checked_at))[0];
        const ageDays = Math.floor((todayMs - Date.parse(best.checked_at)) / 86400000);
        return {
          ...i,
          price: { amount: best.price, per: best.unit, vendor: best.vendor, checked: best.checked_at, note: best.note ?? "", url: best.url },
          priceMeta: {
            source: "verified" as const,
            vendorCount: list.length,
            stale: ageDays > STALE_DAYS,
            others: list.filter((r) => r !== best).map((r) => ({ vendor: r.vendor, amount: r.price, per: r.unit, checked: r.checked_at, url: r.url })),
          },
        };
      }),
    })),
  };
}

export function seedCatalogForPrices(bank: SeedBankFile) {
  const out: Array<{ region: string; item_id: string; name: string; kind: "seed" | "plant"; json_price: { amount: number; per: string; vendor: string; checked: string } | null }> = [];
  for (const region of Object.keys(bank.regions)) {
    for (const c of bank.crops) if (c.regions[region]) out.push({ region, item_id: c.id, name: c.name, kind: "seed", json_price: c.price ? { amount: c.price.amount, per: c.price.per, vendor: c.price.vendor, checked: c.price.checked } : null });
    for (const p of bank.plants) if (p.regions[region]) out.push({ region, item_id: p.id, name: p.name, kind: "plant", json_price: null });
  }
  return out;
}

export { readSeedBank };
