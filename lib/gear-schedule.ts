export type GearItem = {
  key: string;
  name: string;
  pick?: string;
  rating?: string;
  year_qty?: number;
  add_more?: string;
  add_per_extra_adult?: string;
  unit?: string;
  price?: number | null;
  est_cost?: number | null;
  best_store?: string;
  url?: string | null;
  price_status?: string;
  price_checked?: string;
  sale?: {
    sale_price?: number;
    was_price?: number;
    savings?: number;
    url?: string;
    seller?: string;
    promo?: string | null;
    checked?: string;
    notes?: string;
    price?: number;
    was?: number;
    ends?: string;
  };
  tier?: string;
  scenario?: string;
  season?: string;
  already_have?: boolean;
  notes?: string;
  category?: string;
};

export type GearMonth = {
  month: number;
  theme: string;
  items: GearItem[];
  cost: number;
};

export function catalogItems(gear: Record<string, unknown>): GearItem[] {
  const categories = Array.isArray(gear.categories) ? gear.categories : [];
  const items: GearItem[] = [];
  for (const category of categories) {
    if (!category || typeof category !== "object") continue;
    const name = String((category as { category?: string }).category ?? "");
    const list = (category as { items?: GearItem[] }).items ?? [];
    for (const item of list) items.push({ ...item, category: name });
  }
  return items;
}

export function monthSchedule(
  gear: Record<string, unknown>,
  budgetOverride?: number,
): { months: GearMonth[]; derived: boolean } {
  const raw = budgetOverride ? null : gear.schedule ?? gear.months;
  if (Array.isArray(raw) && raw.length > 0) {
    const byKey = new Map(catalogItems(gear).map((item) => [item.key, item]));
    const months = raw.map((entry, index) => {
      const row = entry as { month?: number; theme?: string; items?: unknown[]; cost?: number };
      const items = (Array.isArray(row.items) ? row.items : [])
        .map((item) => resolveGearItem(item, byKey))
        .filter((item): item is GearItem => Boolean(item));
      const cost =
        typeof row.cost === "number"
          ? row.cost
          : items.reduce((sum, item) => sum + (Number(item.est_cost ?? item.price) || 0), 0);
      return {
        month: row.month ?? index + 1,
        theme: row.theme ?? `Month ${row.month ?? index + 1}`,
        items,
        cost,
      };
    });
    return { months, derived: false };
  }
  const budget = budgetOverride || Number(gear.budget_usd_per_month ?? gear.budget_monthly ?? 0) || 350;
  const rank: Record<string, number> = { essential: 0, next_tier: 1, full_self_sufficiency: 2 };
  const queue = catalogItems(gear)
    .filter((item) => !item.already_have && item.price_status !== "not_priced" && item.price != null)
    .sort((a, b) => (rank[a.tier ?? ""] ?? 9) - (rank[b.tier ?? ""] ?? 9));
  const months: GearMonth[] = [];
  let current: GearMonth = { month: 1, theme: "Priced lines at the file's monthly budget", items: [], cost: 0 };
  for (const item of queue) {
    const cost = Number(item.est_cost ?? item.price) || 0;
    if (current.items.length && current.cost + cost > budget) {
      months.push(current);
      current = {
        month: months.length + 1,
        theme: "Priced lines at the file's monthly budget",
        items: [],
        cost: 0,
      };
    }
    current.items.push(item);
    current.cost = Math.round((current.cost + cost) * 100) / 100;
  }
  if (current.items.length) months.push(current);
  return { months, derived: true };
}

function resolveGearItem(entry: unknown, byKey: Map<string, GearItem>): GearItem | undefined {
  if (typeof entry === "string") return byKey.get(entry);
  if (!entry || typeof entry !== "object") return undefined;
  const item = entry as GearItem;
  if (item.key && !item.name) return byKey.get(item.key) ?? item;
  return item;
}
