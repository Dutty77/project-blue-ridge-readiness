/**
 * Approximate stockpile volume for a household, computed from the current
 * food, health and gear lists. Package dimensions are almost never on the
 * lists, so typical retail sizes (PACKAGE_SIZES) are used. Treat totals as
 * ±25%. Pass already-personalized lists (loadHouseholdBundle). Conditional items stay
 * in the file only when they apply; do not re-filter them here with empty answers.
 */

export const PACKAGE_SIZES = {
  cuftPerGal: 1 / 7.48052,
  bucket5GalInternal: 5 / 7.48052, // 0.67 cu ft
  bucket5GalOccupied: 0.85, // ~12.5 in dia x 17 in with a gamma lid
  lbPerBucketRiceBeansWheat: 35, // site rule in plan.md
  lbPerBucketSugar: 30,
  lbPerBucketOatsPasta: 18,
  lbPerBucketSalt: 40,
  can10Occupied: 0.12,
  case6Number10: 1.05,
  can15ozOccupied: 0.027,
  can5ozTuna: 0.015,
  can12oz: 0.022,
  pouchMilk27oz: 0.06,
  case12MilkPouch: 0.8,
  nido56oz: 0.13,
  uht12pack: 0.3,
  crisco3lb: 0.1,
  oil1gal: 0.16,
  pb40oz: 0.08,
  honey1lbJar: 0.04,
  applesauce12pack: 0.2,
  fruitcup12pack: 0.22,
  ramen12pack: 0.2,
  tp36Mega: 3.0, // ~24 x 16 x 13.5 in
  bleach121oz: 0.16,
  vinegar4x1gal: 0.7,
  trashBags40ct: 0.3,
  bakingSoda13_5lb: 0.25,
  wipes90ct: 0.12,
  bottle32oz: 0.05,
  bottleSmall: 0.035,
  pedialyte1L: 0.04,
  aquaTainer7gal: 1.28, // Reliance 15.38 x 10.75 x 13.25 in
  drum55Occupied: 9.8,
  rainBarrel50: 10.0,
  jug1gal: 0.15,
  kibble50lbBag: 1.3, // a 50 lb bag does not fit in one 5-gal bucket
  kibble44lbBag: 1.15,
  dogCan13ozCase12: 0.35,
  dogCan22oz: 0.04,
  propane20lbTank: 1.2,
  propane16oz: 0.05,
  jackery300: 0.3,
  jackery1000: 0.65,
  panel100wFolded: 0.35,
  generator3500w: 5.5,
  cordFirewood: 128, // 4 x 4 x 8 ft, outdoor
  seedBankBox: 0.2,
  shelfUsableCuft: 28,
  bucketsPerUnit: 9, // 3 respaced shelves x 3 buckets on a 48 in shelf
  gearDefaultEach: 0.15,
} as const;

export const CLIMATE = "climate" as const;
export const NONCLIMATE = "nonclimate" as const;
export const OUTDOOR = "outdoor" as const;
export type Zone = typeof CLIMATE | typeof NONCLIMATE | typeof OUTDOOR;

type Item = Record<string, unknown>;

export type HouseFacts = {
  people: number;
  peopleNote: string;
  pets: string;
  petWeights: number[];
  region: "nc" | "va" | "tx" | "pa";
  senior: boolean;
  gearStatus: "full" | "partial" | "livestock" | "none";
  hasChild: boolean;
};

/** Example facts for the demo household. Real buyers' facts come from their profile answers. */
export const HOUSE_FACTS: Record<string, HouseFacts> = {
  demo: {
    people: 3,
    peopleNote: "two adults and one young child (example)",
    pets: "Buddy, a 40 lb mixed-breed dog (example)",
    petWeights: [40],
    region: "va",
    senior: false,
    gearStatus: "livestock",
    hasChild: true,
  },
};

/** Compact flags from the household profile. null means the question has not been answered. */
export type SpaceProfile = {
  hasCpap: boolean | null;
  hasPets: boolean | null;
  hasChild: boolean | null;
};

export function spaceProfileFromAnswers(
  answers: Record<string, unknown> | null | undefined,
  meta?: { hasDog?: boolean },
): SpaceProfile {
  const a = answers ?? {};
  let hasCpap: boolean | null = null;
  if (a.has_cpap === true) hasCpap = true;
  else if (a.has_cpap === false) hasCpap = false;
  if (Array.isArray(a.cpaps) && a.cpaps.length > 0) hasCpap = true;

  let hasPets: boolean | null = null;
  if (a.has_pets === true) hasPets = true;
  else if (a.has_pets === false) hasPets = false;
  if (Array.isArray(a.pets) && a.pets.length > 0) hasPets = true;
  if (hasPets == null && meta?.hasDog) hasPets = true;

  let hasChild: boolean | null = null;
  if (Array.isArray(a.members)) {
    const kids = a.members.some((row) => {
      if (!row || typeof row !== "object") return false;
      const m = row as Record<string, unknown>;
      if (m.member_is_child === true) return true;
      const age = Number(m.member_age ?? m.age);
      return Number.isFinite(age) && age >= 0 && age < 18;
    });
    if (kids) hasChild = true;
    else if (a.members.length) hasChild = false;
  }
  return { hasCpap, hasPets, hasChild };
}

const CPAP_GEAR_KEYS = new Set(["p055", "p056", "p057", "p058", "p059", "p060"]);

function isCpapItem(it: Item): boolean {
  const key = str(it.key);
  if (key === "cpap_water" || key.startsWith("cpap_") || CPAP_GEAR_KEYS.has(key)) return true;
  return /cpap/i.test(str(it.name) + " " + str(it.clean_pick) + " " + str(it.pick));
}

const BUCKET_LB: Record<string, number> = {
  rice: PACKAGE_SIZES.lbPerBucketRiceBeansWheat,
  wheat_bag: PACKAGE_SIZES.lbPerBucketRiceBeansWheat,
  beans: PACKAGE_SIZES.lbPerBucketRiceBeansWheat,
  pinto: PACKAGE_SIZES.lbPerBucketRiceBeansWheat,
  lentils: PACKAGE_SIZES.lbPerBucketRiceBeansWheat,
  pasta: PACKAGE_SIZES.lbPerBucketOatsPasta,
  oats_conv: PACKAGE_SIZES.lbPerBucketOatsPasta,
  oats_org: PACKAGE_SIZES.lbPerBucketOatsPasta,
  quinoa: PACKAGE_SIZES.lbPerBucketRiceBeansWheat,
  sugar: PACKAGE_SIZES.lbPerBucketSugar,
  salt: PACKAGE_SIZES.lbPerBucketSalt,
  popcorn: PACKAGE_SIZES.lbPerBucketRiceBeansWheat,
  cornmeal: PACKAGE_SIZES.lbPerBucketOatsPasta,
  dried_fruit: 20,
  nuts: 25,
};

type GearVol = { each: number; zone: Zone; caveat?: string; lineTotal?: boolean };

const GEAR_VOL: Record<string, GearVol> = {
  p000: { each: 0.05, zone: CLIMATE },
  p001: { each: PACKAGE_SIZES.aquaTainer7gal, zone: NONCLIMATE, caveat: "water" },
  p002: { each: 0.04, zone: CLIMATE },
  p003: { each: PACKAGE_SIZES.drum55Occupied, zone: NONCLIMATE, caveat: "water" },
  p004: { each: PACKAGE_SIZES.rainBarrel50, zone: OUTDOOR, caveat: "water" },
  p005: { each: 0.4, zone: CLIMATE },
  sw01: { each: 0.28, zone: NONCLIMATE, caveat: "water" },
  sw02: { each: 1.5, zone: NONCLIMATE },
  sw03: { each: 0.4, zone: NONCLIMATE },
  p006: { each: 1.3, zone: NONCLIMATE },
  p007: { each: 0.67, zone: NONCLIMATE },
  p008: { each: 0.05, zone: CLIMATE },
  p009: { each: 0.05, zone: CLIMATE },
  p010: { each: 1.4, zone: CLIMATE },
  p011: { each: 0.35, zone: CLIMATE },
  p012: { each: 0.4, zone: NONCLIMATE },
  p013: { each: 0.5, zone: NONCLIMATE },
  p014: { each: 0, zone: OUTDOOR, caveat: "structure" },
  p015: { each: 0.4, zone: NONCLIMATE },
  fp_mylar_small: { each: 0.25, zone: CLIMATE, lineTotal: true },
  fp_abs_small: { each: 0.08, zone: CLIMATE, lineTotal: true },
  fp_abs_spare: { each: 0.08, zone: CLIMATE, lineTotal: true },
  fp_log: { each: 0.02, zone: CLIMATE },
  fp_vac_bags: { each: 0.15, zone: CLIMATE, lineTotal: true },
  fp_jar_sealer: { each: 0.05, zone: CLIMATE },
  fp_waterbath: { each: 1.2, zone: NONCLIMATE },
  fp_pints: { each: 0.5, zone: NONCLIMATE },
  fp_lifter: { each: 0.05, zone: NONCLIMATE },
  fp_funnel: { each: 0.03, zone: NONCLIMATE },
  fp_gasket: { each: 0.02, zone: CLIMATE },
  fp_cure1: { each: 0.03, zone: CLIMATE, lineTotal: true },
  fp_cure2: { each: 0.03, zone: CLIMATE, lineTotal: true },
  fp_kosher: { each: 0.2, zone: CLIMATE, lineTotal: true },
  fp_hygro: { each: 0.03, zone: CLIMATE },
  fp_smoker: { each: 6, zone: OUTDOOR },
  fp_chips: { each: 0.5, zone: NONCLIMATE, lineTotal: true },
  fp_meat_therm: { each: 0.02, zone: CLIMATE },
  fp_butcher: { each: 0.15, zone: NONCLIMATE, lineTotal: true },
  fp_solar: { each: 4, zone: OUTDOOR },
  fp_crock: { each: 0.4, zone: CLIMATE },
  fp_weights: { each: 0.02, zone: CLIMATE },
  fp_vinegar: { each: PACKAGE_SIZES.oil1gal, zone: NONCLIMATE, caveat: "water" },
  fp_quarts: { each: 0.67, zone: NONCLIMATE },
  fp_lids: { each: 0.05, zone: CLIMATE },
  p016: { each: 2, zone: NONCLIMATE },
  p017: { each: PACKAGE_SIZES.propane20lbTank, zone: OUTDOOR, caveat: "fuel" },
  p018: { each: 0.3, zone: NONCLIMATE },
  p019: { each: 0.5, zone: NONCLIMATE },
  p020: { each: 0.8, zone: NONCLIMATE },
  p021: { each: 0.03, zone: NONCLIMATE },
  p022: { each: 0.02, zone: CLIMATE },
  p023: { each: 0.02, zone: CLIMATE },
  p024: { each: PACKAGE_SIZES.jackery300, zone: CLIMATE, caveat: "battery" },
  p025: { each: PACKAGE_SIZES.jackery1000, zone: CLIMATE, caveat: "battery" },
  p026: { each: PACKAGE_SIZES.panel100wFolded, zone: NONCLIMATE },
  p027: { each: 0.08, zone: CLIMATE, caveat: "battery" },
  p028: { each: 0.08, zone: CLIMATE, caveat: "battery" },
  p029: { each: 0.08, zone: CLIMATE, caveat: "battery" },
  p030: { each: 0.04, zone: CLIMATE, caveat: "battery" },
  p031: { each: PACKAGE_SIZES.generator3500w, zone: OUTDOOR, caveat: "fuel" },
  p032: { each: 0.6, zone: CLIMATE },
  p033: { each: 0.4, zone: CLIMATE },
  p034: { each: 0.5, zone: CLIMATE },
  p035: { each: 0.8, zone: CLIMATE },
  p036: { each: PACKAGE_SIZES.propane16oz, zone: OUTDOOR, caveat: "fuel" },
  p037: { each: 0, zone: OUTDOOR, caveat: "installed" },
  p038: { each: PACKAGE_SIZES.cordFirewood, zone: OUTDOOR },
  p039: { each: 0.3, zone: NONCLIMATE },
  p040: { each: 0.4, zone: NONCLIMATE },
  p041: { each: 0.4, zone: NONCLIMATE },
  p042: { each: 0.15, zone: CLIMATE },
  p043: { each: 0.15, zone: CLIMATE, caveat: "battery" },
  p044: { each: 0.03, zone: CLIMATE },
  p045: { each: 0.12, zone: CLIMATE },
  p055: { each: 0.25, zone: CLIMATE, caveat: "battery" },
  p128: { each: 0, zone: OUTDOOR, caveat: "structure" },
  p129: { each: 1.2, zone: NONCLIMATE, caveat: "rodent" },
  bath_outhouse_lime: { each: 1.2, zone: NONCLIMATE },
  bath_outhouse_shavings: { each: 2.5, zone: NONCLIMATE },
  bath_outhouse_seat: { each: 0.3, zone: NONCLIMATE },
  bath_outhouse_handwash: { each: 0.4, zone: NONCLIMATE },
  bath_portable_bags: { each: 0.2, zone: NONCLIMATE, lineTotal: true },
  bath_portable_absorbent: { each: 0.7, zone: NONCLIMATE },
  bath_portable_seat: { each: 0.3, zone: NONCLIMATE },
  bath_portable_disinfectant: { each: 0.05, zone: CLIMATE },
  bath_compost_toilet_cover: { each: 0.4, zone: NONCLIMATE },
  garden_compost_bin: { each: 4, zone: OUTDOOR },
  garden_compost_pail: { each: 0.15, zone: CLIMATE },
  garden_compost_aerator: { each: 0.2, zone: NONCLIMATE },
  garden_compost_thermometer: { each: 0.02, zone: CLIMATE },
  garden_worm_bin: { each: 2, zone: NONCLIMATE },
  garden_compost_supplies: { each: 0.4, zone: NONCLIMATE, lineTotal: true },
};

const SKIP_PRESERVATION = new Set([
  "g_buckets", "g_mylar", "g_sealer", "g_misc", "p010", "p006", "p015",
]);
const PRESERVATION_KEYS = new Set([
  "fp_pints", "p007", "fp_quarts", "fp_crock", "fp_vinegar", "fp_smoker",
  "fp_solar", "fp_waterbath", "fp_chips", "fp_kosher", "fp_cure1", "fp_cure2", "fp_weights",
]);


export function itemQty(it: Item): number | null {
  for (const k of ["year_qty", "qty", "year_qty_for_2"] as const) {
    const v = it[k];
    if (v == null) continue;
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function str(v: unknown): string {
  return v == null ? "" : String(v);
}

function ceilDiv(n: number, d: number): number {
  if (n <= 0) return 0;
  return Math.ceil(n / d);
}

type Line = { zone: Zone; cat: string; cuft: number; label: string };

function foodItemVolume(it: Item): { cuft: number; zone: Zone; buckets: number; note: string } {
  const key = str(it.key);
  const pack = str(it.pack).toLowerCase();
  const unit = str(it.unit).toLowerCase();
  const qty = itemQty(it) ?? 0;
  const packs = it.packs_needed != null ? Number(it.packs_needed) : null;
  const S = PACKAGE_SIZES;

  if (key === "wheat" && pack.includes("#10")) {
    const nCases = packs ?? ceilDiv(qty, 33);
    return { cuft: nCases * S.case6Number10, zone: CLIMATE, buckets: 0, note: "wheat in #10 cases" };
  }
  if (unit.includes("#10") || (pack.includes("#10") && ["potato", "dehydveg", "dehyd_onion", "dehyd_carrot"].includes(key))) {
    if (packs && pack.includes("#10") && pack.includes("case")) {
      return { cuft: packs * S.case6Number10, zone: CLIMATE, buckets: 0, note: "HSC #10 cases" };
    }
    const pu = Number(it.pack_units ?? 3) || 3;
    const n = packs ?? ceilDiv(qty, pu);
    return { cuft: n * S.can10Occupied, zone: CLIMATE, buckets: 0, note: "#10 cans" };
  }

  const bucketKey = key === "wheat" ? "wheat_bag" : key;
  if (BUCKET_LB[bucketKey] && !unit.includes("can")) {
    const per = BUCKET_LB[bucketKey];
    const nB = qty / per;
    return { cuft: nB * S.bucket5GalOccupied, zone: CLIMATE, buckets: nB, note: `${qty} lb in 5-gal buckets` };
  }
  if (key === "honey") {
    const n = packs ?? qty;
    return { cuft: n * S.honey1lbJar, zone: CLIMATE, buckets: 0, note: "1-lb honey jars" };
  }
  if (key === "milk") {
    if (packs && (pack.includes("case of 12") || Number(it.pack_units ?? 0) > 10)) {
      return { cuft: packs * S.case12MilkPouch, zone: CLIMATE, buckets: 0, note: "HSC dry-milk cases" };
    }
    const n = packs ?? ceilDiv(qty, 1.6875);
    return { cuft: n * S.pouchMilk27oz, zone: CLIMATE, buckets: 0, note: "27 oz dry-milk pouches" };
  }
  if (key === "wholemilk") {
    const n = packs ?? ceilDiv(qty, 3.525);
    return { cuft: n * S.nido56oz, zone: CLIMATE, buckets: 0, note: "Nido canisters" };
  }
  if (key === "uhtmilk") {
    const n = packs ?? qty;
    return { cuft: n * S.uht12pack, zone: CLIMATE, buckets: 0, note: "UHT 12-packs" };
  }
  if (key === "shortening") {
    const n = packs ?? ceilDiv(qty, 3);
    return { cuft: n * S.crisco3lb, zone: CLIMATE, buckets: 0, note: "3 lb shortening cans" };
  }
  if (key === "oil") {
    const n = packs ?? qty;
    return { cuft: n * S.oil1gal, zone: CLIMATE, buckets: 0, note: "1-gal oil bottles" };
  }
  if (key === "pb") {
    const n = packs ?? ceilDiv(qty, 2.5);
    return { cuft: n * S.pb40oz, zone: CLIMATE, buckets: 0, note: "40 oz peanut-butter jars" };
  }
  if (key === "tuna") {
    const n = packs ?? qty;
    return { cuft: n * S.can5ozTuna, zone: CLIMATE, buckets: 0, note: "5 oz tuna cans" };
  }
  if (key === "chicken" || key === "spam" || key === "vienna") {
    const n = unit.includes("can") ? qty : (packs ?? qty);
    const size = key === "chicken" ? 0.025 : S.can12oz;
    return { cuft: n * size, zone: CLIMATE, buckets: 0, note: "canned meat" };
  }
  if (["veg", "veg_conv", "veg_org", "tomato", "soup", "rte", "rte_pasta", "rte_chili"].includes(key)) {
    const n = packs ?? qty;
    return { cuft: n * S.can15ozOccupied, zone: CLIMATE, buckets: 0, note: "14.5–15 oz cans" };
  }
  if (key === "applesauce") {
    const n = packs ?? ceilDiv(qty, 12);
    const per = Number(it.pack_units ?? 12) >= 12 ? S.applesauce12pack : S.applesauce12pack * 0.55;
    return { cuft: n * per, zone: CLIMATE, buckets: 0, note: "applesauce multipacks" };
  }
  if (key === "fruitcups") {
    const n = packs ?? ceilDiv(qty, 12);
    return { cuft: n * S.fruitcup12pack, zone: CLIMATE, buckets: 0, note: "fruit-cup 12-packs" };
  }
  if (key === "ramen") {
    const n = packs ?? ceilDiv(qty, 12);
    return { cuft: n * S.ramen12pack, zone: CLIMATE, buckets: 0, note: "ramen 12-packs" };
  }
  if (["coffee", "sweets", "flavored_rice", "condiments", "spices", "bakingpowder", "yeast"].includes(key)) {
    const n = packs ?? Math.max(qty, 1);
    return { cuft: n * 0.08, zone: CLIMATE, buckets: 0, note: "small pantry packs" };
  }
  if (key === "dog_kibble") {
    const pu = Number(it.pack_units ?? 50) || 50;
    const n = packs ?? ceilDiv(qty, pu);
    const each = pu >= 50 ? S.kibble50lbBag : S.kibble44lbBag;
    return { cuft: n * each, zone: CLIMATE, buckets: 0, note: `${n} kibble bags` };
  }
  if (key === "dog_canned") {
    if (packs && Number(it.pack_units ?? 1) >= 12) {
      return { cuft: packs * S.dogCan13ozCase12, zone: CLIMATE, buckets: 0, note: "canned dog food 12-packs" };
    }
    const n = packs ?? qty;
    return { cuft: n * S.dogCan22oz, zone: CLIMATE, buckets: 0, note: "22 oz dog-food cans" };
  }
  if (packs) return { cuft: packs * 0.08, zone: CLIMATE, buckets: 0, note: "typical grocery pack" };
  if (qty) return { cuft: qty * 0.05, zone: CLIMATE, buckets: 0, note: "fallback" };
  return { cuft: 0, zone: CLIMATE, buckets: 0, note: "no quantity" };
}

function healthItemVolume(it: Item): { cuft: number; zone: Zone; note: string } {
  const key = str(it.key);
  const pick = (str(it.clean_pick) + " " + str(it.pack) + " " + str(it.name) + " " + key).toLowerCase();
  const qty = itemQty(it) ?? 0;
  if (qty <= 0) return { cuft: 0, zone: CLIMATE, note: "qty 0" };
  const S = PACKAGE_SIZES;
  if (pick.includes("toilet paper") || pick.includes("36 mega")) {
    return { cuft: qty * S.tp36Mega, zone: CLIMATE, note: "36 mega-roll packs" };
  }
  if (pick.includes("bleach")) return { cuft: qty * S.bleach121oz, zone: CLIMATE, note: "bleach jugs" };
  if (pick.includes("vinegar") && (pick.includes("4") || pick.includes("gal"))) {
    return { cuft: qty * S.vinegar4x1gal, zone: NONCLIMATE, note: "4 x 1-gal vinegar" };
  }
  if (pick.includes("trash bag") || pick.includes("contractor")) {
    return { cuft: qty * S.trashBags40ct, zone: NONCLIMATE, note: "contractor bags" };
  }
  if (pick.includes("baking soda") || pick.includes("13.5")) {
    return { cuft: qty * S.bakingSoda13_5lb, zone: CLIMATE, note: "baking soda" };
  }
  if (pick.includes("wipes")) return { cuft: qty * S.wipes90ct, zone: CLIMATE, note: "wipes" };
  if (pick.includes("hydrogen peroxide") || pick.includes("isopropyl") || pick.includes("32 oz")) {
    return { cuft: qty * S.bottle32oz, zone: CLIMATE, note: "32 oz bottle" };
  }
  if (pick.includes("pedialyte") || pick.includes("rehydration") || pick.includes("1 l")) {
    return { cuft: qty * S.pedialyte1L, zone: CLIMATE, note: "electrolyte bottles" };
  }
  if (pick.includes("castile") || (pick.includes("dr. bronner") && pick.includes("32 oz"))) {
    return { cuft: qty * S.bottle32oz, zone: CLIMATE, note: "castile soap" };
  }
  if (pick.includes("stool") || pick.includes("shower chair")) {
    return { cuft: qty * 0.8, zone: NONCLIMATE, note: "folding stool" };
  }
  if (pick.includes("bath") && pick.includes("mat")) {
    return { cuft: qty * 0.2, zone: NONCLIMATE, note: "bath mats" };
  }
  if (pick.includes("distilled")) return { cuft: qty * S.jug1gal, zone: CLIMATE, note: "distilled water" };
  if (pick.includes("bucket") && !pick.includes("opener")) {
    return { cuft: 0, zone: CLIMATE, note: "buckets counted with packing kit" };
  }
  if (pick.includes("mylar")) return { cuft: 0.4, zone: CLIMATE, note: "mylar kit" };
  if (pick.includes("sealer") || pick.includes("lid opener")) {
    return { cuft: 0.15, zone: CLIMATE, note: "packing tool" };
  }
  return { cuft: qty * S.bottleSmall, zone: CLIMATE, note: "small bottle or box" };
}

function gearItemVolume(it: Item): { cuft: number; zone: Zone; caveat?: string; note: string } {
  const key = str(it.key);
  const qty = itemQty(it) ?? 1;
  const name = str(it.name).toLowerCase();
  const spec = GEAR_VOL[key];
  if (spec) {
    if (spec.caveat === "structure" || spec.caveat === "installed") {
      return { cuft: 0, zone: spec.zone, caveat: spec.caveat, note: spec.caveat };
    }
    if (spec.lineTotal) return { cuft: spec.each, zone: spec.zone, caveat: spec.caveat, note: "listed pack" };
    return { cuft: qty * spec.each, zone: spec.zone, caveat: spec.caveat, note: "typical size" };
  }
  if (name.includes("night light")) return { cuft: qty * 0.04, zone: CLIMATE, caveat: "battery", note: "night light" };
  if (name.includes("hand truck") || name.includes("cart")) return { cuft: qty * 1.5, zone: NONCLIMATE, note: "hand truck" };
  if (name.includes("sleeping")) return { cuft: qty * 0.5, zone: CLIMATE, note: "sleeping bag" };
  if (name.includes("blanket")) return { cuft: qty * 0.5, zone: CLIMATE, note: "blanket" };
  if (name.includes("boot") || name.includes("jacket") || name.includes("coat")) {
    return { cuft: qty * 0.3, zone: NONCLIMATE, note: "footwear or coat" };
  }
  if (name.includes("tarp")) return { cuft: qty * 0.4, zone: NONCLIMATE, note: "tarp" };
  if (name.includes("axe") || name.includes("shovel") || name.includes("tool")) {
    return { cuft: qty * 0.25, zone: NONCLIMATE, note: "hand tool" };
  }
  if (name.includes("book") || name.includes("manual") || name.includes("guide")) {
    return { cuft: qty * 0.06, zone: CLIMATE, note: "book" };
  }
  if (name.includes("first aid") || name.includes("kit")) return { cuft: qty * 0.2, zone: CLIMATE, note: "kit" };
  return { cuft: qty * PACKAGE_SIZES.gearDefaultEach, zone: NONCLIMATE, note: "default gear size" };
}

function cats(list: unknown): Array<{ category?: string; items?: Item[] }> {
  if (!list || typeof list !== "object") return [];
  const c = (list as { categories?: unknown }).categories;
  return Array.isArray(c) ? (c as Array<{ category?: string; items?: Item[] }>) : [];
}

function bucketCountFrom(list: Item[] | undefined): number {
  let n = 0;
  for (const it of list ?? []) {
    const name = str(it.name).toLowerCase();
    const key = str(it.key);
    if ((key.includes("bucket") || name.includes("bucket")) && !name.includes("opener")) {
      n = Math.max(n, Math.trunc(itemQty(it) ?? 0));
    }
  }
  return n;
}

export type SpaceCats = {
  food: number; water: number; health: number; pet: number;
  gear: number; jars: number; seeds: number; firewood: number;
};

export type SpaceEstimate = {
  id: string;
  facts: HouseFacts;
  climate: number;
  nonclimate: number;
  outdoor: number;
  firewood: number;
  totalExWood: number;
  cats: SpaceCats;
  bucketEquiv: number;
  listedBuckets: number;
  bucketUnits: number;
  restUnits: number;
  restCu: number;
  shelfUnits: number;
  waterInferred: boolean;
  inferredGallons: number | null;
  hasFirewood: boolean;
  hasPowerKit: boolean;
  hasGearFile: boolean;
  hasCpapUser: boolean;
  hasChild: boolean;
  hasPets: boolean;
  hasSmoker: boolean;
  hasLivestock: boolean;
  cpapWaterGal: number;
  flags: string[];
  notes: string[];
  top: Array<{ cuft: number; label: string; cat: string }>;
  floor: {
    jugs7: number;
    drums: number;
    rain: number;
    generator: boolean;
    propaneTanks: number;
    firewoodCords: number;
  };
};

function emptyCats(): Record<Zone, SpaceCats> {
  const z = (): SpaceCats => ({ food: 0, water: 0, health: 0, pet: 0, gear: 0, jars: 0, seeds: 0, firewood: 0 });
  return { climate: z(), nonclimate: z(), outdoor: z() };
}

export function estimateHouseholdSpace(
  id: string,
  food: unknown,
  health: unknown,
  gear: unknown,
  meta?: {
    people?: string; pets?: string; hasDog?: boolean; place?: string;
  } & Partial<SpaceProfile>,
): SpaceEstimate {
  const facts = HOUSE_FACTS[id] ?? {
    people: 2, peopleNote: "this household", pets: "not listed", petWeights: [],
    region: "nc" as const, senior: false, gearStatus: "none" as const, hasChild: false,
  };
  const profileCpap = meta?.hasCpap;
  const skipCpap = profileCpap === false;
  const byZone = emptyCats();
  const lines: Line[] = [];
  const notes: string[] = [];
  const flags: string[] = [];
  let bucketEquiv = 0;
  let cpapWaterGal = 0;
  let cpapItemSeen = false;
  let hasSmoker = false;

  const add = (zone: Zone, cat: keyof SpaceCats, cuft: number, label: string) => {
    if (cuft <= 0) return;
    byZone[zone][cat] += cuft;
    lines.push({ zone, cat, cuft, label });
  };

  const foodObj = (food ?? {}) as Item;
  const healthObj = (health ?? {}) as Item;

  for (const c of cats(foodObj)) {
    const isPet = /dog|pet/i.test(c.category ?? "");
    for (const it of c.items ?? []) {
      const { cuft, zone, buckets, note } = foodItemVolume(it);
      bucketEquiv += buckets;
      add(zone, isPet ? "pet" : "food", cuft, `food:${str(it.key)} ${str(it.name)} (${note})`);
    }
  }

  let listedBuckets = bucketCountFrom((foodObj.gear as Item[]) ?? []);
  listedBuckets = Math.max(listedBuckets, bucketCountFrom((healthObj.pantry_gear as Item[]) ?? []));
  const neededBuckets = bucketEquiv > 0 ? Math.ceil(bucketEquiv - 1e-9) : 0;
  if (listedBuckets && neededBuckets > listedBuckets) {
    notes.push(
      `Dry staples come to about ${bucketEquiv.toFixed(1)} five-gallon buckets by the plan's 35-pound rule, but the packing kit lists ${listedBuckets}. The volume uses the food itself; you may need more buckets, or some staples will sit in bags.`,
    );
  } else if (listedBuckets && listedBuckets > neededBuckets) {
    const extra = (listedBuckets - neededBuckets) * PACKAGE_SIZES.bucket5GalOccupied;
    add(CLIMATE, "food", extra, `${listedBuckets - neededBuckets} extra empty 5-gal buckets from the packing kit`);
  }

  add(CLIMATE, "jars", 0.4, "mylar and oxygen-absorber kit");

  const jarCounted = new Set<string>();
  const pres = (foodObj.preservation as { items?: Item[] } | undefined)?.items ?? [];
  for (const it of pres) {
    const key = str(it.key);
    if (it.already_listed || SKIP_PRESERVATION.has(key)) continue;
    if (key === "fp_pints" || key === "p007" || key === "fp_quarts") {
      const g = gearItemVolume(it);
      add(g.zone, "jars", g.cuft, `jars:${str(it.name)}`);
      jarCounted.add(key);
    } else if (PRESERVATION_KEYS.has(key) || key.startsWith("fp_")) {
      const g = gearItemVolume(it);
      const dest: keyof SpaceCats = /jar|vinegar|cure|kosher|crock/.test(key) ? "jars" : "gear";
      add(g.zone, dest, g.cuft, `preservation:${str(it.name)}`);
      jarCounted.add(key);
    }
  }

  for (const c of cats(healthObj)) {
    for (const it of c.items ?? []) {
      const h = healthItemVolume(it);
      add(h.zone, "health", h.cuft, `health:${str(it.key)} ${str(it.name)}`);
    }
  }
  const rx = (healthObj.prescriptions_and_cpap as Item | undefined) ?? {};
  const counted = rx.counted_in_totals === true || rx.counted_in_totals === "true";
  for (const it of (rx.cpap_items as Item[] | undefined) ?? []) {
    if (skipCpap) continue;
    // When the profile has not answered, only count items already marked in this house's totals.
    // When the profile says someone uses a CPAP, count them even if that flag was left off.
    if (profileCpap !== true && !counted) continue;
    cpapItemSeen = true;
    const h = healthItemVolume(it);
    add(h.zone, "health", h.cuft, `cpap:${str(it.name)}`);
    if (str(it.key) === "cpap_water" || /distilled water/i.test(str(it.name))) {
      cpapWaterGal += itemQty(it) ?? 0;
    }
  }
  for (const it of ((healthObj.dog as { items?: Item[] } | undefined)?.items) ?? []) {
    const h = healthItemVolume(it);
    add(h.zone, "pet", h.cuft, `dog-health:${str(it.name)}`);
  }

  const gearObj = gear && typeof gear === "object" ? (gear as Item) : null;
  const hasGearFile = Boolean(gearObj && Array.isArray(gearObj.categories));
  let hasPowerKit = false;
  let hasFirewood = false;
  let firewoodCu = 0;
  if (gearObj) {
    for (const c of cats(gearObj)) {
      for (const it of c.items ?? []) {
        const key = str(it.key);
        if (jarCounted.has(key) && PRESERVATION_KEYS.has(key)) continue;
        if (/smoker/i.test(str(it.name))) hasSmoker = true;
        if (skipCpap && isCpapItem(it)) continue;
        const g = gearItemVolume(it);
        if (key === "p038") {
          hasFirewood = g.cuft > 0;
          firewoodCu += g.cuft;
          add(OUTDOOR, "firewood", g.cuft, `gear:${str(it.name)}`);
        } else if (["p001", "p003", "p004", "sw01", "sw02", "sw03"].includes(key)) {
          add(g.zone, "water", g.cuft, `gear:${str(it.name)} x${itemQty(it) ?? 0}`);
        } else {
          add(g.zone, "gear", g.cuft, `gear:${str(it.name)}`);
        }
        if (["p024", "p025", "p026", "p031"].includes(key)) hasPowerKit = true;
      }
    }
    if (facts.gearStatus === "livestock") {
      notes.push("A general gear list (water containers, a generator, fuel and most tools) has not been written for this house yet. Only livestock supplies and a CPAP battery are on the gear list.");
      flags.push("thin_gear");
    }
  } else {
    notes.push("This house does not have a gear list yet, so no generator, fuel tanks or listed water containers are counted.");
    flags.push("thin_gear");
  }

  const hasListedWater = lines.some((l) => l.cat === "water");
  let waterInferred = false;
  let inferredGallons: number | null = null;
  if (!hasListedWater) {
    const days = 14;
    let gal = facts.people * 1 * days;
    for (const w of facts.petWeights) gal += Math.max(0.25, w / 128) * days;
    inferredGallons = gal;
    const jugs = facts.senior ? ceilDiv(gal, 3.5) : ceilDiv(gal, 7);
    const vol = jugs * PACKAGE_SIZES.aquaTainer7gal;
    add(NONCLIMATE, "water", vol, `INFERRED water: ${Math.round(gal)} gal in ${jugs} x 7-gal jugs`);
    waterInferred = true;
    flags.push("water_inferred");
    notes.push(
      `Stored water is not on this house's list yet. The figure uses the site's usual rule: about one gallon per person per day, plus pets, for two weeks — about ${Math.round(gal)} gallons in ${jugs} seven-gallon jugs. No 55-gallon drums or rain barrels are assumed.`,
    );
  }

  add(CLIMATE, "seeds", PACKAGE_SIZES.seedBankBox, "seed-bank packets (a shoebox)");

  if (facts.gearStatus === "partial") {
    notes.push("This gear list has no power station, solar panels, generator or propane tanks, even though a propane camp stove is listed. If you later add a power kit, plan on about one cubic foot indoors for batteries and about 6 to 9 cubic feet outdoors for a generator and tanks.");
    flags.push("no_power_kit");
  }
  if (facts.petWeights.length === 0 && meta?.hasPets !== true && meta?.hasPets !== false) {
    notes.push("Pets are not on the profile yet, so pet food, pet water and pet gear are not counted. Those will add space once you answer.");
    flags.push("pets_unknown");
  }
  if (!skipCpap && cpapWaterGal > 0) {
    notes.push(
      `The CPAP list includes ${cpapWaterGal} gallons of distilled water if a full year is bought at once. That belongs inside, above freezing. Buying a few gallons at a time cuts the standing pile to a couple of jugs.`,
    );
  }

  const sumZone = (z: Zone) => Object.values(byZone[z]).reduce((a, b) => a + b, 0);
  const climate = sumZone(CLIMATE);
  const nonclimate = sumZone(NONCLIMATE);
  const outdoor = sumZone(OUTDOOR);
  const catSum = (k: keyof SpaceCats) => byZone.climate[k] + byZone.nonclimate[k] + byZone.outdoor[k];
  const totals: SpaceCats = {
    food: catSum("food"), water: catSum("water"), health: catSum("health"), pet: catSum("pet"),
    gear: catSum("gear"), jars: catSum("jars"), seeds: catSum("seeds"), firewood: catSum("firewood"),
  };

  const bucketUnits = bucketEquiv ? ceilDiv(Math.ceil(bucketEquiv), PACKAGE_SIZES.bucketsPerUnit) : 0;
  const bucketVol = bucketEquiv ? Math.ceil(bucketEquiv) * PACKAGE_SIZES.bucket5GalOccupied : 0;
  const restCu = Math.max(0, climate - bucketVol);
  const restUnits = restCu ? ceilDiv(restCu, PACKAGE_SIZES.shelfUsableCuft) : 0;

  let jugs7 = 0, drums = 0, rain = 0, generator = false, propaneTanks = 0;
  for (const l of lines) {
    const t = l.label.toLowerCase();
    if (t.includes("55-gal") || t.includes("drum")) drums += Math.max(1, Math.round(l.cuft / PACKAGE_SIZES.drum55Occupied));
    else if (t.includes("rain barrel")) rain += Math.max(1, Math.round(l.cuft / PACKAGE_SIZES.rainBarrel50));
    else if (t.includes("inferred water") || t.includes("7-gal") || t.includes("aqua-tainer")) {
      jugs7 += Math.max(1, Math.round(l.cuft / PACKAGE_SIZES.aquaTainer7gal));
    }
    if (t.includes("dual-fuel generator") || t.includes("generator for freezer")) generator = true;
    if (t.includes("20-lb propane")) propaneTanks += Math.max(1, Math.round(l.cuft / PACKAGE_SIZES.propane20lbTank));
  }

  const top = [...lines].sort((a, b) => b.cuft - a.cuft).slice(0, 10).map((l) => ({
    cuft: l.cuft, label: l.label, cat: l.cat,
  }));

  return {
    id, facts, climate, nonclimate, outdoor, firewood: firewoodCu,
    totalExWood: climate + nonclimate + outdoor - firewoodCu,
    cats: totals, bucketEquiv, listedBuckets, bucketUnits, restUnits, restCu,
    shelfUnits: bucketUnits + restUnits, waterInferred, inferredGallons,
    hasFirewood, hasPowerKit, hasGearFile,
    hasCpapUser: !skipCpap && (profileCpap === true || cpapItemSeen || cpapWaterGal > 0),
    hasChild: meta?.hasChild === true || (meta?.hasChild !== false && facts.hasChild),
    hasPets: meta?.hasPets === true || (meta?.hasPets !== false && (facts.petWeights.length > 0 || Boolean(meta?.hasDog))),
    hasSmoker,
    hasLivestock: facts.gearStatus === "livestock",
    cpapWaterGal: skipCpap ? 0 : cpapWaterGal, flags, notes, top,
    floor: {
      jugs7, drums, rain, generator, propaneTanks,
      firewoodCords: hasFirewood ? Math.round(firewoodCu / PACKAGE_SIZES.cordFirewood) : 0,
    },
  };
}

export function fmtCu(n: number): string {
  if (Math.abs(n) < 0.5) return "0";
  if (n >= 20) return String(Math.round(n));
  return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, "");
}

function numWord(n: number): string {
  const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
  return words[n] ?? String(n);
}

export type SpaceCopy = {
  title: string;
  lead: string;
  indoor: string;
  garage: string;
  outdoor: string;
  firewood: string | null;
  stayInside: string;
  canGoGarage: string;
  goOutdoors: string;
  climateWarning: string;
  hogs: string;
  tips: string;
  thin: string | null;
  livestock: string | null;
  plain: string;
};

const WARN: Record<HouseFacts["region"], string> = {
  nc: "Winters here still freeze often enough to burst water jugs in an unheated garage. Summers are hot and humid, so a closed garage is a poor pantry: heat cuts dry-food shelf life by about half for every 18°F above 70°F. Keep food, medicine and batteries indoors.",
  va: "Winters in the mountains are colder than in the Piedmont. An unheated shed will freeze water, liquids and many batteries. Summers are still hot enough that food should not live in a garage. Heat cuts dry-food shelf life by about half for every 18°F above 70°F.",
  tx: "A closed garage here commonly runs 90–110°F in summer. Food, medicine, batteries and seeds stored there will lose shelf life very fast — about half the life for every 18°F above 70°F. Plan on an air-conditioned closet or spare room, not the garage. Freezing is rarely the issue; heat, humidity and flood are. Keep water and food up off a slab.",
  pa: "Winters are colder and longer than in North Carolina. Unheated garages and sheds freeze. Water, liquids, batteries and some medicines cannot winter in a cold outbuilding. Summers are milder than in Texas, but a hot attic is still a bad pantry. Heat cuts dry-food shelf life by about half for every 18°F above 70°F.",
};

export function spaceBlurb(est: SpaceEstimate): SpaceCopy {
  const units = est.shelfUnits;
  const unitPhrase = `${numWord(units)} of the usual 48-by-18-by-72-inch shelf units`;
  const lead = `A year of food, health supplies, water and listed gear for this house takes about ${fmtCu(est.totalExWood)} cubic feet, not counting firewood. That is an estimate, within about 25 percent, and it will grow as your lists fill in.`;
  const indoor = `Indoors, plan on about ${fmtCu(est.climate)} cubic feet of climate-controlled space — a spare room or closet that stays roughly 50–70°F, dry and dark. That is about ${unitPhrase}, with the shelves respaced so five-gallon buckets will fit (they are too tall for ordinary shelf spacing). You can also stack the buckets two-high on the floor.`;
  const garage = `A garage or shed can hold about ${fmtCu(est.nonclimate)} cubic feet: empty jars, tools, and water if it will not freeze or sit in the sun. Keep water off bare concrete.`;
  const outBits: string[] = [];
  const outdoorOnly = est.outdoor - est.firewood;
  const listAnd = (parts: string[]) => {
    if (parts.length <= 1) return parts[0] ?? "";
    if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
    return `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
  };
  if (outdoorOnly >= 0.5) {
    const parts: string[] = [];
    if (est.floor.rain) parts.push(est.floor.rain === 1 ? "a rain barrel" : `${numWord(est.floor.rain)} rain barrels`);
    if (est.floor.generator) parts.push("a generator");
    if (est.floor.propaneTanks) parts.push("propane tanks");
    if (!parts.length) parts.push("a few outdoor items already on the list, such as a smoker or a solar dryer");
    let sentence = `Outdoors, plan on about ${fmtCu(outdoorOnly)} cubic feet for ${listAnd(parts)}.`;
    if (est.floor.generator) sentence += " A generator should sit at least 20 feet from the house, with the exhaust pointed away.";
    outBits.push(sentence);
  } else {
    outBits.push("This list does not yet add much outdoor volume. No rain barrels, generator, or propane tanks are counted.");
  }
  const outdoor = outBits.join(" ");
  const firewood = est.hasFirewood
    ? `The list also includes ${est.floor.firewoodCords <= 12 ? numWord(est.floor.firewoodCords) : String(est.floor.firewoodCords)} cords of firewood, bought a year ahead so it can dry. That is about ${fmtCu(est.firewood)} cubic feet in the yard — leave it outdoors, off the ground and covered on top. Do not plan indoor space for it.`
    : null;

  const insideBits = ["food", "medicine"];
  if (est.hasChild) insideBits.push("baby or child items");
  insideBits.push("batteries and power stations", "seed packets", "filled canning jars");
  if (est.hasPets) insideBits.push("pet food");
  const stayInside = `What must stay inside: ${listAnd(insideBits)}. Lithium batteries and power stations hate both heat and freezing.`;
  const garageBits = ["empty jars and canners", "tools", "tarps"];
  if (est.hasLivestock) garageBits.push("livestock feed in sealed metal cans");
  const canGoGarage = `What can go in a garage or shed, with care: ${listAnd(garageBits)}. Water may go there only if it will not freeze or bake in the sun. Fuel does not belong in the living space.`;
  const outList: string[] = ["propane tanks", "a generator", "rain barrels"];
  if (est.hasSmoker) outList.push("a smoker");
  if (est.hasFirewood) outList.push("firewood");
  const goOutdoors = `What belongs outdoors: ${listAnd(outList)}. Never store gasoline or propane in the house.`;

  let climateWarning = WARN[est.facts.region];
  if (est.hasCpapUser) {
    climateWarning += est.cpapWaterGal > 0
      ? ` Distilled water for a CPAP (${est.cpapWaterGal} gallons if you buy a full year at once) stays inside, above freezing.`
      : " Distilled water for a CPAP stays inside, above freezing.";
  }

  const hogBits: string[] = [];
  if (est.bucketEquiv >= 10) {
    hogBits.push(`the dry staple buckets (rice, wheat, beans, oats, pasta and sugar — about ${Math.ceil(est.bucketEquiv)} five-gallon buckets${est.listedBuckets ? `, which may be more than the ${est.listedBuckets} in the packing kit` : ""})`);
  }
  if (est.cats.health >= 5) hogBits.push("two big packs of toilet paper");
  if (est.cats.pet >= 5) hogBits.push("pet food if a whole year is on the floor at once (you can rotate bags instead)");
  if (est.cats.water >= 8) {
    hogBits.push(est.waterInferred
      ? "a two-week water store (inferred, because water containers are not on this list yet)"
      : "the two-week water store — the jugs and, if listed, 55-gallon drums still need floor space");
  }
  if (est.cpapWaterGal >= 12) hogBits.push(`${est.cpapWaterGal} gallons of distilled water for a CPAP if bought all at once`);
  let hogList = "";
  if (hogBits.length === 1) hogList = hogBits[0];
  else if (hogBits.length === 2) hogList = `${hogBits[0]} and ${hogBits[1]}`;
  else if (hogBits.length > 2) hogList = `${hogBits.slice(0, -1).join("; ")}; and ${hogBits[hogBits.length - 1]}`;
  const hogs = hogBits.length
    ? `The biggest space users are ${hogList}. A year of drinking water is not on these lists and is not included.`
    : "There is no single huge indoor pile on this list yet, aside from the usual pantry and health supplies.";

  let tips = "Space-saving tips: pack staples in buckets with tight lids; store water in jugs or drums, not cases of bottles; a bathtub bladder holds a lot of water during an event and takes almost no standing space the rest of the year.";
  if (est.hasPets) tips += " Rotate short-life items such as kibble instead of parking a full year at once.";
  tips += " Empty jars can live in the garage; filled jars stay inside.";
  if (est.hasFirewood) tips += " Leave firewood in the yard.";

  const thinParts = est.notes.filter((n) =>
    /not on|not been written|does not have a gear list|not confirmed|not on the profile|starter set|no power station/i.test(n),
  );
  const thin = thinParts.length ? thinParts.join(" ") : null;

  const livestock = est.hasLivestock
    ? "Chicken and bee supplies are extra shed space and are not in the numbers above. Three metal feed cans are enough if you refill them. Keep only a couple of bags of shavings on hand; a full year of bags would fill a surprising amount of shed."
    : null;

  const paragraphs = [lead, indoor, garage, outdoor, firewood, stayInside, canGoGarage, goOutdoors, climateWarning, hogs, tips, livestock, thin].filter(Boolean) as string[];
  return {
    title: "How much space you'll need",
    lead, indoor, garage, outdoor, firewood, stayInside, canGoGarage, goOutdoors,
    climateWarning, hogs, tips, thin, livestock,
    plain: paragraphs.join("\n\n"),
  };
}
