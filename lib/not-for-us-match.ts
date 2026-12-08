/**
 * Pure "Not for us" helpers shared by the server routes and the browser components.
 * No database or Node imports here, so client components can use it.
 */
export type NotForUsEntry = {
  id: string;
  household: string;
  itemKey: string | null;
  productName: string;
  brand: string | null;
  store: string | null;
  url: string | null;
  reason: string | null;
  who: string | null;
  at: number;
  date: string;
  source: "deal" | "list" | "routine" | null;
};

export type NotForUsInput = {
  itemKey?: unknown;
  productName?: unknown;
  brand?: unknown;
  store?: unknown;
  url?: unknown;
  reason?: unknown;
  who?: unknown;
  source?: unknown;
};

export const ITEM_KEY_RE = /^(food|health|gear|power|defense|livestock|seedbank|dogfood|doghealth)(-dog)?:[\w.:-]{1,80}$/;

/** Map a weekly or dog-weekly marks key to the base list key, so week 3 rice and the rice plan line match. */
export function baseItemKey(key: string): string {
  let m = key.match(/^(food|health):\d+:(.+)$/);
  if (m) return `${m[1]}:${m[2]}`;
  m = key.match(/^(food|health)-dog:\d+:(.+)$/);
  if (m) return `${m[1] === "food" ? "dogfood" : "doghealth"}:${m[2]}`;
  m = key.match(/^pre:(gear|health):(.+)$/);
  if (m) return `${m[1]}:${m[2]}`;
  return key;
}

/**
 * Normalize a product name for matching: lower case, no accents or punctuation, and drop ad filler such as
 * "select", "assorted" or "select sizes". Size words and pack counts are kept, so "Rice 20 lb" and "Rice 5 lb"
 * stay different on the site. The daily routine may treat those as close equivalents; see docs/not-for-us-api.md.
 */
export function normalizeProductName(name: string): string {
  return String(name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'`]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9%]+/g, " ")
    .replace(/\b(select|assorted|variety|varieties|sizes|size|packs|pack of|each|ea)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}


/**
 * Does a deal match a not-for-us entry?
 * - Same product name (normalized), always.
 * - Same item key, only when the entry came from a list item (the household turned down the whole plan line).
 *   A deal for one brand (Colgate) that maps to a plan line (Toothpaste) does not hide other brands (Crest).
 */
export function dealMatchesNotForUs(
  deal: { itemKey?: string | null; itemName: string; matchKey?: string | null },
  entries: Array<Pick<NotForUsEntry, "itemKey" | "productName" | "source">>,
): boolean {
  const name = normalizeProductName(deal.itemName);
  const dealKeys = [deal.itemKey, deal.matchKey].filter((k): k is string => Boolean(k)).map(baseItemKey);
  return entries.some((e) => {
    if (name && normalizeProductName(e.productName) === name) return true;
    if (e.source === "list" && e.itemKey && dealKeys.includes(baseItemKey(e.itemKey))) return true;
    return false;
  });
}
