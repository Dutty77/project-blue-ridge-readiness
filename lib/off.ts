/** Open Food Facts lookups (read-only, public, no key). Product photos and nutrition come from openfoodfacts.org (CC BY-SA). */
import { guessSub } from "@/lib/food-macros";

export type Grams = [number, number, number];

export type FoodCandidate = {
  name: string;
  brand: string;
  size: string;
  kcalEach: number;
  gramsEach: Grams;
  servingsEach: number | null;
  nutrition: "off" | "est" | "mine";
  photo: string | null;
  photoSource: string | null;
  upc: string | null;
  sub: string;
  /** Set when Open Food Facts has the product but the numbers look missing or wrong. */
  doubt?: string;
};

type OffProduct = {
  code?: string;
  product_name?: string;
  brands?: string | string[];
  quantity?: string;
  product_quantity?: number | string;
  serving_quantity?: number | string;
  image_front_small_url?: string;
  nutriments?: Record<string, number>;
};

const OFF_FIELDS = "code,product_name,brands,quantity,product_quantity,serving_quantity,image_front_small_url,nutriments";

function checkDigit(d: string) {
  let s = 0;
  [...d].reverse().forEach((ch, i) => (s += Number(ch) * (i % 2 === 0 ? 3 : 1)));
  return String((10 - (s % 10)) % 10);
}

/** The UPC as typed, plus the version with a recomputed check digit (receipts and labels sometimes differ). */
export function upcVariants(raw: string): string[] {
  const u = raw.replace(/\D/g, "");
  const out = [u];
  if (u.length === 12) out.push(u.slice(0, 11) + checkDigit(u.slice(0, 11)));
  if (u.length === 11) out.push(u + checkDigit(u));
  return [...new Set(out)].filter(Boolean);
}

const httpsOnly = (url: string | undefined) => (url && /^https:\/\//.test(url) ? url : null);

export function fromOff(p: OffProduct): FoodCandidate {
  const n = p.nutriments ?? {};
  const brand = Array.isArray(p.brands) ? p.brands.join(", ") : p.brands ?? "";
  const cleanBrand = brand.replace(/^xx:/, "").split(",")[0]?.trim() ?? "";
  const rawName = (p.product_name ?? "").trim();
  const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const tidy = (t: string) => (t === t.toUpperCase() ? t.toLowerCase().replace(/\b[a-z]/g, (ch) => ch.toUpperCase()) : t);
  const hasBrand = !cleanBrand || squash(rawName).includes(squash(cleanBrand));
  const name = tidy([hasBrand ? "" : cleanBrand, rawName].filter(Boolean).join(" ").trim()) || "Unnamed product";
  const grams = Number(p.product_quantity) || 0;
  const serving = Number(p.serving_quantity) || 0;
  const k100 = Number(n["energy-kcal_100g"]) || 0;
  let kcal = 0;
  let g: Grams = [0, 0, 0];
  let nutrition: "off" | "est" = "est";
  let perServing = false;
  if (grams && k100 && k100 < 900) {
    kcal = Math.round((k100 * grams) / 100);
    g = [((n.carbohydrates_100g ?? 0) * grams) / 100, ((n.proteins_100g ?? 0) * grams) / 100, ((n.fat_100g ?? 0) * grams) / 100];
    nutrition = "off";
  } else if (Number(n["energy-kcal_serving"])) {
    kcal = Math.round(Number(n["energy-kcal_serving"]));
    g = [n.carbohydrates_serving ?? 0, n.proteins_serving ?? 0, n.fat_serving ?? 0];
    nutrition = "off";
    perServing = true;
  }
  const perPack = grams && serving && serving <= grams ? Math.round((grams / serving) * 10) / 10 : null;
  return {
    name,
    brand: cleanBrand,
    size: p.quantity ? String(p.quantity) : perServing ? "1 serving" : "",
    kcalEach: kcal,
    gramsEach: g,
    servingsEach: perPack || (kcal ? 1 : null),
    nutrition,
    photo: httpsOnly(p.image_front_small_url),
    photoSource: p.code ? `https://world.openfoodfacts.org/product/${p.code}` : null,
    upc: p.code ?? null,
    sub: guessSub(`${name} ${p.quantity ?? ""}`),
    doubt: !kcal
      ? "Open Food Facts has no calories for this one. Add them from the label if you can."
      : k100 > 900
        ? "These calories look wrong (over 900 per 100 g)."
        : !grams
          ? "Open Food Facts doesn't list the package size, so this counts as one serving."
          : undefined,
  };
}

/** Looks up a barcode. Returns null when Open Food Facts doesn't have it. */
export async function lookupUpc(raw: string): Promise<{ found: FoodCandidate | null; code: string }> {
  const variants = upcVariants(raw);
  for (const code of variants) {
    try {
      const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`);
      if (!res.ok) continue;
      const data = (await res.json()) as { status?: number; product?: OffProduct };
      if (data.status === 1 && data.product) return { found: fromOff(data.product), code };
    } catch {
      break;
    }
  }
  return { found: null, code: variants[variants.length - 1] ?? raw };
}

/** Searches by brand and product name. Products with calories and a photo come first. */
export async function searchFood(q: string): Promise<FoodCandidate[]> {
  const res = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=8&fields=${OFF_FIELDS}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { hits?: OffProduct[] };
  const found = (data.hits ?? []).filter((hit) => hit.product_name).map(fromOff);
  const score = (c: FoodCandidate) => (c.kcalEach ? 2 : 0) + (c.photo ? 1 : 0);
  return found.sort((a, b) => score(b) - score(a));
}
