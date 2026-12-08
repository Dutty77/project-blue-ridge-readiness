import { GARDEN_COMPOST_QUESTION } from "@/lib/bathroom-compost";
import { resolveLocation, type ResolvedLocation } from "@/lib/location";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Garden Seed Bank. One shared catalog (data/shared/seed-bank.json) with per-region lists.
 * Keys on the checklist are `seedbank:<id>`. A household sees the crops that fit its region
 * and that it checked in the profile questions crops_we_eat / plants_we_want. While a question
 * is unanswered (null/undefined) every crop for the region shows; an empty list means none.
 */

type Src = { title: string; url: string };
type RawRegion = { label: string; zone: string; households: string[]; frost: string; note: string; sources: string[] };
type RawVariety = { name: string; why?: string };
type RawCropRegion = { window: string | null; varieties: RawVariety[]; note: string; fit: string; sources: string[] };
type RawCrop = {
  id: string; name: string; category: string; form: string; viability_years: number | null; viability_source: string | null;
  qty: Record<string, number>; regions: Record<string, RawCropRegion>;
  price: { amount: number; per: string; vendor: string; source: string; checked: string; note: string } | null;
};
type RawPlantRegion = {
  why: string; varieties: RawVariety[]; years_to_first_harvest: string | null; pollination: string | null; mature_size: string | null;
  sun: string | null; chill_hours: string | null; buy_as: Array<{ form: string; size: string; note: string }>; note: string;
  medicinal_note: string | null; sources: string[]; qty: number; fit: string;
};
type RawPlant = { id: string; name: string; category: string; kind: string; regions: Record<string, RawPlantRegion> };
type RawCannabis = { id: string; name: string; regions: Record<string, { status: string; short: string; sources: string[] }>; note: string };
export type SeedBankFile = {
  version: number; updated: string; household_region: Record<string, string>; regions: Record<string, RawRegion>;
  categories: Array<{ id: string; label: string; question: string | null }>; sources: Record<string, Src>;
  viability_note: string; buying_larger_plants: string; crops: RawCrop[]; plants: RawPlant[]; cannabis: RawCannabis;
};

let cache: SeedBankFile | null | undefined;
export function readSeedBank(): SeedBankFile | null {
  if (cache !== undefined) return cache;
  const file = path.join(process.cwd(), "data", "shared", "seed-bank.json");
  try {
    cache = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as SeedBankFile) : null;
  } catch {
    cache = null;
  }
  return cache;
}

export type SeedItem = {
  key: string;
  id: string;
  kind: "seed" | "plant" | "cannabis";
  name: string;
  category: string;
  form?: string;
  qty?: number;
  fit?: string;
  window?: string | null;
  varieties: RawVariety[];
  note?: string;
  viabilityYears?: number | null;
  viabilitySource?: Src | null;
  price?: { amount: number; per: string; vendor: string; checked: string; note: string; url: string } | null;
  priceMeta?: { source: "verified"; vendorCount: number; stale: boolean; others: Array<{ vendor: string; amount: number; per: string; checked: string; url: string }> };
  tips?: {
    why: string; years: string | null; pollination: string | null; size: string | null; sun: string | null; chill: string | null;
    buy: Array<{ form: string; size: string; note: string }>; med: string | null;
  };
  state?: { status: string; short: string };
  sources: Src[];
};

export type SeedBankView = {
  regionId: string;
  region: { label: string; zone: string; frost: string; note: string; sources: Src[] };
  categories: Array<{ id: string; label: string; items: SeedItem[] }>;
  total: number;
  shown: number;
  hiddenByProfile: number;
  cropsAnswered: boolean;
  plantsAnswered: boolean;
  viabilityNote: string;
  buyingLarger: string;
  locationNote?: string | null;
  cannabisPendingNote?: string | null;
};

export function regionFor(householdId: string, bank = readSeedBank(), loc?: Pick<ResolvedLocation, "seedRegion"> | null): string | null {
  if (loc && "seedRegion" in loc) return loc.seedRegion ?? null;
  return bank?.household_region?.[householdId] ?? null;
}

const pickSources = (bank: SeedBankFile, ids: string[] | undefined): Src[] =>
  (ids ?? []).map((id) => bank.sources[id]).filter(Boolean);

function allItems(bank: SeedBankFile, regionId: string): SeedItem[] {
  const out: SeedItem[] = [];
  for (const c of bank.crops) {
    const r = c.regions[regionId];
    if (!r) continue;
    out.push({
      key: `seedbank:${c.id}`, id: c.id, kind: "seed", name: c.name, category: c.category, form: c.form,
      qty: c.qty?.[regionId] ?? 1, fit: r.fit, window: r.window, varieties: r.varieties, note: r.note,
      viabilityYears: c.viability_years,
      viabilitySource: c.viability_source ? bank.sources[c.viability_source] ?? null : null,
      price: c.price ? { amount: c.price.amount, per: c.price.per, vendor: c.price.vendor, checked: c.price.checked, note: c.price.note, url: bank.sources[c.price.source]?.url ?? "" } : null,
      sources: pickSources(bank, r.sources),
    });
  }
  for (const p of bank.plants) {
    const r = p.regions[regionId];
    if (!r) continue;
    out.push({
      key: `seedbank:${p.id}`, id: p.id, kind: "plant", name: p.name, category: p.category, form: p.kind, qty: r.qty ?? 1, fit: r.fit,
      varieties: r.varieties, note: r.note,
      tips: { why: r.why, years: r.years_to_first_harvest, pollination: r.pollination, size: r.mature_size, sun: r.sun, chill: r.chill_hours, buy: r.buy_as, med: r.medicinal_note },
      sources: pickSources(bank, r.sources),
    });
  }
  const cn = bank.cannabis?.regions?.[regionId];
  if (cn) {
    out.push({
      key: `seedbank:${bank.cannabis.id}`, id: bank.cannabis.id, kind: "cannabis", name: bank.cannabis.name, category: "cannabis",
      form: "seed", varieties: [], note: bank.cannabis.note, state: { status: cn.status, short: cn.short }, sources: pickSources(bank, cn.sources),
    });
  }
  return out;
}

/** Every checklist entry a household could see, ignoring profile answers. Used by the catalog (purchases, inventory sheet, hide). */
export function seedBankCatalogRows(householdId: string, answers?: Record<string, unknown>): Array<{ key: string; name: string; extra: string; section: string; target: number | null }> {
  const bank = readSeedBank();
  const loc = answers ? resolveLocation(householdId, answers) : null;
  const regionId = bank ? regionFor(householdId, bank, loc) : null;
  if (!bank || !regionId) return [];
  const label = new Map(bank.categories.map((c) => [c.id, c.label]));
  return allItems(bank, regionId).map((i) => ({
    key: i.key, name: i.name, extra: i.varieties.map((v) => v.name).join(" "), section: label.get(i.category) ?? i.category, target: i.kind === "seed" ? i.qty ?? null : null,
  }));
}

const isAnswered = (v: unknown) => Array.isArray(v);

function pendingCannabis(loc: ResolvedLocation | null): SeedItem | null {
  if (!loc || loc.lawChecked) return null;
  return {
    key: "seedbank:cannabis-pending",
    id: "cannabis",
    kind: "cannabis",
    name: "Cannabis",
    category: "cannabis",
    varieties: [],
    note: loc.cannabisNote,
    state: { status: "pending", short: loc.cannabisNote || `We have not yet checked the rules for growing cannabis in ${loc.stateName}.` },
    sources: [],
  };
}

export function buildSeedBankView(householdId: string, answers: Record<string, unknown>): SeedBankView | null {
  const bank = readSeedBank();
  const loc = resolveLocation(householdId, answers);
  const regionId = bank ? regionFor(householdId, bank, loc) : null;
  if (!bank || !regionId) {
    const cannabis = pendingCannabis(loc);
    return {
      regionId: "",
      region: {
        label: loc.place || "New area",
        zone: "pending",
        frost: "",
        note: loc.seedNote || "We do not yet have a garden list written for this area. It will appear here once we gather one.",
        sources: [],
      },
      categories: cannabis ? [{ id: "cannabis", label: "Cannabis (not checked yet)", items: [cannabis] }] : [],
      total: cannabis ? 1 : 0,
      shown: cannabis ? 1 : 0,
      hiddenByProfile: 0,
      cropsAnswered: false,
      plantsAnswered: false,
      viabilityNote: bank?.viability_note ?? "",
      buyingLarger: bank?.buying_larger_plants ?? "",
      locationNote: loc.seedNote,
      cannabisPendingNote: loc.cannabisNote || null,
    };
  }
  const cropsAnswer = answers["crops_we_eat"];
  const plantsAnswer = answers["plants_we_want"];
  const items = allItems(bank, regionId);
  const pending = pendingCannabis(loc);
  if (pending && !items.some((i) => i.kind === "cannabis")) items.push(pending);

  const wanted = (i: SeedItem) => {
    if (i.kind === "cannabis") return true;
    const a = i.kind === "seed" ? cropsAnswer : plantsAnswer;
    return !isAnswered(a) || (a as unknown[]).map(String).includes(i.id);
  };
  const shownItems = items.filter(wanted);
  const categories = bank.categories
    .map((c) => ({ id: c.id, label: c.label, items: shownItems.filter((i) => i.category === c.id) }))
    .filter((c) => c.items.length);
  const reg = bank.regions[regionId];
  return {
    regionId,
    region: { label: reg.label, zone: reg.zone, frost: reg.frost, note: reg.note, sources: pickSources(bank, reg.sources) },
    categories,
    total: items.length,
    shown: shownItems.length,
    hiddenByProfile: items.length - shownItems.length,
    cropsAnswered: isAnswered(cropsAnswer),
    plantsAnswered: isAnswered(plantsAnswer),
    viabilityNote: bank.viability_note,
    buyingLarger: bank.buying_larger_plants,
    locationNote: loc.seedNote,
    cannabisPendingNote: loc.lawChecked ? null : loc.cannabisNote,
  };
}

/** Profile questions for the household's region, built from the catalog so they never drift from it. */
export function seedBankQuestionSection(householdId: string, loc?: Pick<ResolvedLocation, "seedRegion"> | null) {
  const bank = readSeedBank();
  const regionId = bank ? regionFor(householdId, bank, loc) : null;
  if (!bank || !regionId) return null;
  const label = new Map(bank.categories.map((c) => [c.id, c.label]));
  const crops = bank.crops.filter((c) => c.regions[regionId]).map((c) => ({ value: c.id, label: c.name, group: label.get(c.category) ?? c.category }));
  const plants = bank.plants.filter((p) => p.regions[regionId]).map((p) => ({ value: p.id, label: p.name, group: label.get(p.category) ?? p.category }));
  return {
    id: "garden_seeds",
    title: "Garden seeds and plants",
    questions: [
      {
        id: "crops_we_eat",
        label: "Which of these crops does your family actually eat?",
        help: "Check the ones you eat and want seeds for. The Seed Bank list shows only the crops you check. Until you save an answer, the list shows every crop that grows well in your region.",
        type: "multiselect" as const,
        options: crops,
        default_when_unanswered: "show_all" as const,
      },
      {
        id: "plants_we_want",
        label: "Which trees, bushes and perennials would you like tips on?",
        help: "Fruit and nut trees, berries, and edible or medicinal perennials. You can buy started plants or grow from seed. Until you save an answer, the list shows every plant that suits your region.",
        type: "multiselect" as const,
        options: plants,
        default_when_unanswered: "show_all" as const,
      },
      GARDEN_COMPOST_QUESTION,
    ],
  };
}
