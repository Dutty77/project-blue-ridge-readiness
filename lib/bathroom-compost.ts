// Bathroom-setup and garden-compost profile answers reshape the health and gear
// lists immediately (same idea as heating answers driving the Power page). Unanswered
// questions leave the lists unchanged. Items use stable keys so daily deals can match them.
type Question = {
  id: string;
  label: string;
  help?: string;
  type: "text" | "number" | "select" | "multiselect" | "boolean" | "slider" | "repeater" | "photo";
  options?: Array<string | { value: string; label: string; group?: string }>;
  drives?: string | string[];
  show_if?: Record<string, unknown>;
};
type QuestionSection = { id: string; title: string; questions: Question[] };
type QuestionSchema = { sections: QuestionSection[]; [key: string]: unknown };

type Answers = Record<string, unknown>;
type Obj = Record<string, unknown>;

export const BATHROOM_SETUP_ID = "bathroom_setup";
export const TOILET_PAPER_HABIT_ID = "toilet_paper_with_bidet";
export const GARDEN_COMPOST_ID = "garden_compost";

export const BIDET_VALUES = ["bidet_seat", "bidet_handheld"] as const;
export const TP_KEYS = new Set(["t34", "h31"]);
export const TRASH_BAG_KEYS = new Set(["t39", "h36"]);
export const BUCKET_SEAT_KEY = "p061";
export const BUCKET_COVER_KEY = "p062";
export const COMPOST_BIN_GENERIC_KEY = "p073";
export const DIGGING_FORK_KEY = "p070";

// Stable keys for new lines (daily deals match on these).
export const KEYS = {
  periBottle: "bath_peri_bottle",
  outhouseLime: "bath_outhouse_lime",
  outhouseShavings: "bath_outhouse_shavings",
  outhouseSeat: "bath_outhouse_seat",
  outhouseHandwash: "bath_outhouse_handwash",
  portableBags: "bath_portable_bags",
  portableAbsorbent: "bath_portable_absorbent",
  portableSeat: "bath_portable_seat",
  portableDisinfectant: "bath_portable_disinfectant",
  compostToiletCover: "bath_compost_toilet_cover",
  gardenBin: "garden_compost_bin",
  gardenPail: "garden_compost_pail",
  gardenAerator: "garden_compost_aerator",
  gardenThermometer: "garden_compost_thermometer",
  gardenWormBin: "garden_worm_bin",
  gardenSupplies: "garden_compost_supplies",
} as const;

const PRICE_CHECKED = "Price checked December 6, 2026";

export const BATHROOM_SETUP_QUESTION: Question = {
  id: BATHROOM_SETUP_ID,
  label: "What bathroom setup do you have or plan to have?",
  help: "Check every option that applies. A regular flush toilet can sit alongside a bidet, and an outhouse or portable toilet is useful when the water or septic system is out. Leave this unanswered to keep your lists as they are.",
  type: "multiselect",
  options: [
    { value: "flush", label: "Regular flush toilet" },
    { value: "bidet_seat", label: "Bidet (seat or attachment)" },
    { value: "bidet_handheld", label: "Handheld bidet sprayer" },
    { value: "outhouse", label: "Outhouse" },
    { value: "portable", label: "Portable, camping, or bucket toilet (for example a Luggable Loo)" },
    { value: "composting_toilet", label: "Composting toilet" },
  ],
  drives: ["health.hygiene", "gear.sanitation", "health.qty"],
};

export const TOILET_PAPER_HABIT_QUESTION: Question = {
  id: TOILET_PAPER_HABIT_ID,
  label: "How much do you still use toilet paper?",
  help: "A bidet cuts toilet paper use, but most families still keep a backup for drying and for days when the water is out.",
  type: "select",
  options: [
    { value: "mostly_drying", label: "Mostly for drying" },
    { value: "about_half", label: "About half as much as before" },
    { value: "not_sure", label: "Not sure" },
  ],
  show_if: { question: BATHROOM_SETUP_ID, includes_any: [...BIDET_VALUES] },
  drives: ["health.hygiene", "health.qty"],
};

export const GARDEN_COMPOST_QUESTION: Question = {
  id: GARDEN_COMPOST_ID,
  label: "Do you compost?",
  help: "This shapes the garden gear list and the Seed Bank notes. Kitchen scraps and yard waste belong in a pile, bin, tumbler, or worm bin. Keep pet waste and human waste out of compost you will put on a food garden, unless you are following proper hot-composting guidance for humanure.",
  type: "select",
  options: [
    { value: "no", label: "No" },
    { value: "want_to_start", label: "Want to start" },
    { value: "pile_or_bin", label: "Have a pile or bin" },
    { value: "tumbler", label: "Have a tumbler" },
    { value: "worm_bin", label: "Have a worm bin" },
  ],
  drives: ["gear.garden", "seedbank.compost"],
};

export const COMPOST_HOWTO =
  "How to compost: mix greens (kitchen scraps, fresh grass) with browns (dry leaves, torn cardboard, shredded paper). Keep the pile as damp as a wrung-out sponge, and turn it now and then. Do not compost meat, dairy, oily food, or diseased plants. Keep pet waste and human waste out of compost you will use on a food garden unless you are following proper hot-composting guidance for humanure.";

// County-specific siting links were removed in the public copy. Add a lookup by the buyer's state/county later.
const SITING_LINKS: Record<string, { label: string; url: string; extra: string }> = {};

export function outhouseSitingNote(householdId: string): string {
  const link = SITING_LINKS[householdId];
  const base =
    "Before you site an outhouse, check with your county health department about well and septic setbacks. Do not guess the distance; local rules differ, and we do not invent those numbers here.";
  if (!link) return `${base} Ask the county health department that covers your land.`;
  return `${base} ${link.extra} Start here: ${link.label} (${link.url}).`;
}

export function withBathroomAndCompostQuestions(schema: QuestionSchema): QuestionSchema {
  const sections = schema.sections.map((section) => {
    if (section.id === "home") {
      const have = new Set(section.questions.map((q) => q.id));
      if (have.has(BATHROOM_SETUP_ID)) return section;
      const questions = [...section.questions];
      const after = questions.findIndex((q) => q.id === "small_space_backup");
      const heat = questions.findIndex((q) => q.id === "wood_stove_or_fireplace");
      const at = after >= 0 ? after + 1 : heat >= 0 ? heat + 1 : questions.findIndex((q) => q.id === "water_source");
      const insertAt = at >= 0 ? at : questions.length;
      questions.splice(insertAt, 0, BATHROOM_SETUP_QUESTION, TOILET_PAPER_HABIT_QUESTION);
      return { ...section, questions };
    }
    if (section.id === "garden_seeds") {
      const have = new Set(section.questions.map((q) => q.id));
      if (have.has(GARDEN_COMPOST_ID)) return section;
      return { ...section, questions: [...section.questions, GARDEN_COMPOST_QUESTION] };
    }
    return section;
  });
  return { ...schema, sections };
}

export type BathroomSetup = {
  answered: boolean;
  flush: boolean;
  bidet: boolean;
  outhouse: boolean;
  portable: boolean;
  compostingToilet: boolean;
  values: string[];
  tpHabit: "mostly_drying" | "about_half" | "not_sure" | null;
};

export type GardenCompost = "no" | "want_to_start" | "pile_or_bin" | "tumbler" | "worm_bin" | null;

export function asStringList(value: unknown): string[] | null {
  if (value === undefined || value === null) return null;
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === "string" && value.trim() !== "") return [value];
  return null;
}

export function parseBathroom(answers: Answers): BathroomSetup {
  const values = asStringList(answers[BATHROOM_SETUP_ID]);
  const habitRaw = answers[TOILET_PAPER_HABIT_ID];
  const habit =
    habitRaw === "mostly_drying" || habitRaw === "about_half" || habitRaw === "not_sure" ? habitRaw : null;
  if (values === null) {
    return {
      answered: false,
      flush: false,
      bidet: false,
      outhouse: false,
      portable: false,
      compostingToilet: false,
      values: [],
      tpHabit: habit,
    };
  }
  const set = new Set(values);
  return {
    answered: true,
    flush: set.has("flush") || set.has("flush_only"),
    bidet: BIDET_VALUES.some((v) => set.has(v)),
    outhouse: set.has("outhouse"),
    portable: set.has("portable"),
    compostingToilet: set.has("composting_toilet"),
    values,
    tpHabit: habit,
  };
}

export function parseCompost(answers: Answers): GardenCompost {
  const v = answers[GARDEN_COMPOST_ID];
  if (v === "no" || v === "want_to_start" || v === "pile_or_bin" || v === "tumbler" || v === "worm_bin") return v;
  return null;
}

/** Fraction of the usual toilet-paper year quantity, or null when toilet paper should not be cut. */
export function toiletPaperFactor(answers: Answers): number | null {
  const bath = parseBathroom(answers);
  if (!bath.bidet) return null;
  if (bath.tpHabit === "about_half") return 0.5;
  return 0.3;
}

export function adjustedToiletPaperQty(base: number, factor: number): number {
  if (!(base > 0)) return base;
  return Math.max(1, Math.ceil(base * factor - 1e-9));
}

export function memberCount(answers: Answers): number {
  const members = answers.members;
  if (Array.isArray(members)) {
    const n = members.filter((row) => row && typeof row === "object").length;
    if (n > 0) return n;
  }
  return 2;
}

function cents(n: number): number {
  return Math.round(n * 100) / 100;
}

function isToiletPaperItem(item: Obj): boolean {
  const key = String(item.key ?? "");
  if (TP_KEYS.has(key)) return true;
  const name = String(item.name ?? item.item ?? item.clean_pick ?? "").toLowerCase();
  if (!name.includes("toilet paper")) return false;
  if (name.includes("seat") || name.includes("raised") || name.includes("commode")) return false;
  return true;
}

function itemQty(item: Obj): number | null {
  for (const k of ["year_qty", "year_qty_for_2", "year_qty_for_3", "qty"]) {
    const n = Number(item[k]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

function scaleToiletPaperItem(item: Obj, factor: number, habit: BathroomSetup["tpHabit"]): Obj {
  const base = itemQty(item);
  if (base === null) return item;
  const next = adjustedToiletPaperQty(base, factor);
  if (next === base) {
    return { ...item, notes: withNote(String(item.notes ?? ""), tpNote(habit, next, base)) };
  }
  const price = typeof item.price === "number" ? item.price : null;
  const out: Obj = { ...item };
  if ("year_qty" in item || !("year_qty_for_2" in item)) out.year_qty = next;
  if ("year_qty_for_2" in item) out.year_qty_for_2 = next;
  if ("year_qty_for_3" in item) out.year_qty_for_3 = next;
  if (typeof item.cash_qty === "number") out.cash_qty = next;
  if (price !== null) {
    const cost = cents(next * price);
    if ("est_year_cost" in item || price) out.est_year_cost = cost;
    if ("cash_cost" in item) out.cash_cost = cost;
  }
  out.notes = withNote(String(item.notes ?? ""), tpNote(habit, next, base));
  return out;
}

function tpNote(habit: BathroomSetup["tpHabit"], next: number, base: number): string {
  if (habit === "about_half") {
    return `Cut to about half the usual year (from ${trimNum(base)} pack${base === 1 ? "" : "s"} to ${trimNum(next)}) because this household uses a bidet. Keep a backup for drying and for when the water is out.`;
  }
  return `Cut to a backup supply (from ${trimNum(base)} pack${base === 1 ? "" : "s"} to ${trimNum(next)}) because this household uses a bidet. One 36-roll pack is the smallest practical backup from the usual two-pack year. Keep it for drying and for when the water is out.`;
}

function trimNum(n: number): string {
  return Number.isInteger(n) ? String(n) : String(cents(n));
}

function withNote(existing: string, added: string): string {
  if (!added) return existing;
  if (existing.includes(added)) return existing;
  return existing.trim() ? `${existing.trim()} ${added}` : added;
}

function walkItems(node: unknown, map: (item: Obj) => Obj, pred: (item: Obj) => boolean): unknown {
  if (Array.isArray(node)) return node.map((el) => walkItems(el, map, pred));
  if (node && typeof node === "object") {
    const o = node as Obj;
    if (typeof o.key === "string" && (o.name != null || o.item != null) && pred(o)) return map(o);
    const out: Obj = {};
    for (const [k, v] of Object.entries(o)) out[k] = walkItems(v, map, pred);
    return out;
  }
  return node;
}

function collectKeys(node: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(node)) {
    for (const el of node) collectKeys(el, into);
    return into;
  }
  if (node && typeof node === "object") {
    const o = node as Obj;
    if (typeof o.key === "string") into.add(o.key);
    for (const v of Object.values(o)) collectKeys(v, into);
  }
  return into;
}

function filterItems(node: unknown, drop: (item: Obj) => boolean): unknown {
  if (Array.isArray(node)) {
    const out: unknown[] = [];
    for (const el of node) {
      if (el && typeof el === "object" && !Array.isArray(el) && typeof (el as Obj).key === "string" && ((el as Obj).name != null || (el as Obj).item != null) && drop(el as Obj)) {
        continue;
      }
      out.push(filterItems(el, drop));
    }
    return out;
  }
  if (node && typeof node === "object") {
    const out: Obj = {};
    for (const [k, v] of Object.entries(node as Obj)) out[k] = filterItems(v, drop);
    return out;
  }
  return node;
}

function gearItem(partial: Obj): Obj {
  const price = typeof partial.price === "number" ? partial.price : null;
  const qty = typeof partial.year_qty === "number" ? partial.year_qty : 1;
  return {
    unit: "each",
    add_more: "shared",
    rating: null,
    rotation: false,
    ebt_eligible: false,
    already_have: false,
    tier: "essential",
    scenario: "both",
    season: "all_year",
    price_status: price === null ? "not_priced" : "verified",
    best_store: partial.best_store ?? null,
    url: partial.url ?? null,
    notes: "",
    ...partial,
    est_cost: price === null ? null : cents(qty * price),
  };
}

function healthItem(partial: Obj): Obj {
  const price = typeof partial.price === "number" ? partial.price : null;
  const qty = typeof partial.year_qty === "number" ? partial.year_qty : 1;
  const cost = price === null ? null : cents(qty * price);
  return {
    unit: "each",
    rotation: false,
    ebt_eligible: false,
    otc_benefits_card: "no",
    price_status: price === null ? "not_priced" : "verified",
    shelf_life: partial.shelf_life ?? "",
    storage: partial.storage ?? "Cool, dry, and indoors when it matters for the product",
    best_store: partial.best_store ?? "Walmart",
    url: partial.url ?? null,
    clean_notes: "",
    notes: "",
    count_in_totals: true,
    ...partial,
    year_qty: qty,
    est_year_cost: cost,
    cash_qty: qty,
    cash_cost: cost,
  };
}

function addToCategory(list: Obj, category: string, items: Obj[], note?: string): Obj {
  if (!items.length) return list;
  const cats = Array.isArray(list.categories) ? [...(list.categories as Obj[])] : [];
  const idx = cats.findIndex((c) => String(c.category ?? "") === category);
  if (idx >= 0) {
    const cur = cats[idx];
    const existing = Array.isArray(cur.items) ? [...(cur.items as Obj[])] : [];
    cats[idx] = { ...cur, items: [...existing, ...items], ...(note && !cur.note ? { note } : {}) };
  } else {
    cats.push({ category, items, ...(note ? { note } : {}) });
  }
  return { ...list, categories: cats };
}

function emptyGear(householdId: string): Obj {
  return { household_id: householdId, categories: [] };
}

export function catalogItems(opts: {
  householdId: string;
  people: number;
  bath: BathroomSetup;
  compost: GardenCompost;
  have: Set<string>;
}): { health: Obj[]; gearHygiene: Obj[]; gearGarden: Obj[]; hide: Set<string>; hygieneNote?: string } {
  const { householdId, people, bath, compost, have } = opts;
  const health: Obj[] = [];
  const gearHygiene: Obj[] = [];
  const gearGarden: Obj[] = [];
  const hide = new Set<string>();
  let hygieneNote: string | undefined;

  if (bath.bidet && !have.has(KEYS.periBottle)) {
    health.push(
      healthItem({
        key: KEYS.periBottle,
        name: "Handheld peri bottle (portable bidet bottle), outage backup",
        clean_pick: "Disen portable bidet sprayer, 500 ml",
        year_qty: 1,
        price: 5.19,
        best_store: "Walmart",
        url: "https://www.walmart.com/ip/Portable-Bidet-Sprayer-Travel-Bidet-with-Hand-Held-Bidet-Bottle/14202820522",
        price_status: "verified",
        notes: `A seat bidet or a sprayer that needs household water pressure will not work when the well pump has no power or the water is out. This squeeze bottle is a cheap backup. Optional: keep a few cloth wipes for drying. ${PRICE_CHECKED} on Walmart.com (marketplace seller).`,
      }),
    );
  }

  if (bath.outhouse) {
    hygieneNote = outhouseSitingNote(householdId);
    if (!have.has(KEYS.outhouseLime)) {
      gearHygiene.push(
        gearItem({
          key: KEYS.outhouseLime,
          name: "Barn or garden lime for an outhouse (odor and moisture)",
          pick: "Austinville Limestone Barn Lime, 50 lb",
          year_qty: 2,
          price: 5.99,
          best_store: "Tractor Supply",
          url: "https://www.tractorsupply.com/tsc/product/austinville-limestone-barn-lime",
          notes: `Agricultural or barn lime, not pickling lime. ${outhouseSitingNote(householdId)} ${PRICE_CHECKED} at Tractor Supply.`,
        }),
      );
    }
    if (!have.has(KEYS.outhouseShavings)) {
      gearHygiene.push(shavingsItem(4, "an outhouse"));
    }
    if (!have.has(BUCKET_SEAT_KEY) && !have.has(KEYS.outhouseSeat) && !have.has(KEYS.portableSeat)) {
      gearHygiene.push(seatItem(KEYS.outhouseSeat, "Outhouse or bucket-toilet seat and lid"));
    }
    if (!have.has(KEYS.outhouseHandwash)) {
      gearHygiene.push(
        gearItem({
          key: KEYS.outhouseHandwash,
          name: "Outhouse hand-washing station: a jug with a spigot, soap, and a basin",
          pick: "A water jug you already have, plus hand soap and a wash basin",
          year_qty: 1,
          price: null,
          notes: "You can use a water jug already on the gear list. Hand soap is on the health list. Left unpriced because a homemade station costs only what you do not already own.",
        }),
      );
    }
  }

  if (bath.portable) {
    const bags = Math.max(1, Math.ceil((people * 14) / 3 / 12 - 1e-9));
    if (!have.has(KEYS.portableBags)) {
      gearHygiene.push(
        gearItem({
          key: KEYS.portableBags,
          name: "Portable toilet waste bags (double-bag kits with absorbent gel)",
          pick: "Cleanwaste GO Anywhere / WAG Bag kits, 12-pack, or an equivalent",
          year_qty: bags,
          price: null,
          notes: `Sized for two weeks, the same emergency duration the site uses for stored water: about one bag per person every three to four uses, for ${people} ${people === 1 ? "person" : "people"} (${bags} twelve-pack${bags === 1 ? "" : "s"}). If you use plain contractor bags instead, double-bag them. The household's Husky 42-gallon contractor bags on the health list work for that. Left unpriced; we could not confirm a current first-party pack price today.`,
        }),
      );
    }
    if (!have.has(KEYS.portableAbsorbent)) {
      gearHygiene.push(
        gearItem({
          key: KEYS.portableAbsorbent,
          name: "Absorbent for a bucket or portable toilet (clumping litter, sawdust, or gel)",
          pick: "Purina Tidy Cats Free & Clean unscented, 35 lb pail",
          year_qty: 1,
          price: 20.97,
          best_store: "Walmart",
          url: "https://www.walmart.com/ip/Purina-Tidy-Cats-Free-Clean-Unscented-Cat-Litter-Scoopable-Low-Dust-Odor-Control-35-lb-Pail/888807040",
          notes: `One pail covers a two-week outage for a small household, matching the site's usual stored-water duration. Sawdust or gel bags also work. ${PRICE_CHECKED} on Walmart.com.`,
        }),
      );
    }
    if (!have.has(BUCKET_SEAT_KEY) && !have.has(KEYS.portableSeat) && !have.has(KEYS.outhouseSeat)) {
      gearHygiene.push(seatItem(KEYS.portableSeat, "Bucket toilet seat and lid (Luggable Loo style)"));
    }
    if (!have.has(KEYS.portableDisinfectant)) {
      gearHygiene.push(
        gearItem({
          key: KEYS.portableDisinfectant,
          name: "Disinfectant spray for a portable or bucket toilet",
          pick: "Lysol Disinfectant Spray, Crisp Linen, 19 oz",
          year_qty: 1,
          price: 8.36,
          best_store: "Walmart",
          url: "https://www.walmart.com/ip/Lysol-Disinfectant-Spray-Sanitizing-and-Antibacterial-Spray-For-Disinfecting-and-Deodorizing-Crisp-Linen-19-Fl-Oz/14711871",
          notes: `For the seat, lid, and area around a portable toilet during a two-week outage. ${PRICE_CHECKED} on Walmart.com.`,
        }),
      );
    }
  }

  if (bath.compostingToilet && !have.has(KEYS.compostToiletCover)) {
    gearHygiene.push(
      gearItem({
        key: KEYS.compostToiletCover,
        name: "Cover material for a composting toilet (coco coir, peat, or sawdust)",
        pick: "Coco coir bricks, bagged peat, or pine shavings",
        year_qty: 2,
        price: null,
        notes: `Cover each deposit as the toilet's manual directs. ${COMPOST_HOWTO} Left unpriced; a coco coir listing we checked today was out of stock.`,
      }),
    );
  }

  if (compost === "no" || compost === "want_to_start" || compost === "pile_or_bin" || compost === "tumbler" || compost === "worm_bin") {
    hide.add(COMPOST_BIN_GENERIC_KEY);
  }

  if (compost === "want_to_start") {
    if (!have.has(KEYS.gardenBin)) {
      gearGarden.push(
        gearItem({
          key: KEYS.gardenBin,
          name: "Compost bin or tumbler",
          pick: "A homemade pallet bin, a simple enclosed bin, or a store-bought tumbler",
          year_qty: 1,
          price: null,
          notes: `A homemade bin or a tidy pile works. Store-bought tumblers we saw today were often about $90 to $110, but prices move, so this line is left unpriced. ${COMPOST_HOWTO}`,
        }),
      );
    }
    if (!have.has(KEYS.gardenPail)) {
      gearGarden.push(
        gearItem({
          key: KEYS.gardenPail,
          name: "Kitchen scrap pail with a filter lid",
          pick: "Utopia Kitchen 1.3-gallon stainless compost pail with a charcoal filter",
          year_qty: 1,
          price: 24.35,
          best_store: "Walmart",
          url: "https://www.walmart.com/ip/Utopia-Kitchen-Countertop-Compost-Bin-1-3-Gallon-Stainless-Steel-Silver-Odorless-countertop-compost-bin-charcoal-filter-ideal-food-scraps-waste/20777651375",
          notes: `${PRICE_CHECKED} on Walmart.com (sold by Utopia Brands).`,
        }),
      );
    }
    if (!have.has(DIGGING_FORK_KEY) && !have.has(KEYS.gardenAerator)) {
      gearGarden.push(
        gearItem({
          key: KEYS.gardenAerator,
          name: "Compost aerator (or a digging fork, if you already have one)",
          pick: "Yard Butler ICA36 all-steel compost aerator",
          year_qty: 1,
          price: 39.95,
          best_store: "Walmart",
          url: "https://www.walmart.com/ip/Yard-Butler-ICA36-All-Steel-Compost-Stirring-Mixer-and-Aerator-Tool-for-Gardens/21566459",
          notes: `Turns and aerates a pile without heavy lifting. Skip this if you already have a digging fork. ${PRICE_CHECKED} on Walmart.com (sold by Pattern, fulfilled by Walmart).`,
        }),
      );
    }
    if (!have.has(KEYS.gardenThermometer)) {
      gearGarden.push(
        gearItem({
          key: KEYS.gardenThermometer,
          name: "Compost thermometer",
          pick: "A long-stem compost thermometer",
          year_qty: 1,
          price: null,
          notes: "A long-stem thermometer tells you whether the pile is hot enough. Left unpriced; we could not confirm a current first-party shelf price.",
        }),
      );
    }
    if (!have.has(KEYS.gardenWormBin)) {
      gearGarden.push(
        gearItem({
          key: KEYS.gardenWormBin,
          name: "Worm bin (optional)",
          pick: "A multi-tray worm farm, if you want to compost scraps indoors or on a porch",
          year_qty: 1,
          price: null,
          tier: "next_tier",
          notes: "Optional. A worm bin is a good fit for kitchen scraps when a yard pile is not practical. Left unpriced. Do not put pet or human waste in a worm bin used for a food garden.",
        }),
      );
    }
  }

  if (compost === "pile_or_bin" || compost === "tumbler" || compost === "worm_bin") {
    if (!have.has(KEYS.gardenSupplies)) {
      const kind =
        compost === "worm_bin"
          ? "extra worm bedding (coco coir or shredded paper) and replacement pail filters"
          : "extra browns, a coco coir brick, and replacement pail filters";
      gearGarden.push(
        gearItem({
          key: KEYS.gardenSupplies,
          name: `Compost supplies: ${kind}`,
          pick: "Coco coir, dry leaves or shredded paper, and spare charcoal filters",
          year_qty: 1,
          price: null,
          notes: `You already have a ${compost === "tumbler" ? "tumbler" : compost === "worm_bin" ? "worm bin" : "pile or bin"}, so this is only toppers and replacements, not a new bin. ${COMPOST_HOWTO} Left unpriced; a coco coir listing we checked today was out of stock.`,
        }),
      );
    }
  }

  return { health, gearHygiene, gearGarden, hide, hygieneNote };
}

function shavingsItem(qty: number, use: string): Obj {
  return gearItem({
    key: KEYS.outhouseShavings,
    name: `Pine shavings or sawdust to cover ${use}`,
    pick: "Tractor Supply Fine Premium Pine Shavings, 5.5 cu. ft., or local sawdust",
    year_qty: qty,
    price: null,
    best_store: "Tractor Supply or a local sawmill",
    url: "https://www.tractorsupply.com/tsc/product/tractor-supply-co-fine-premium-pine-shavings-covers-55-cu-ft-1011129",
    notes: "A local sawmill or farm store often has a better price than bagged shavings. Left unpriced because we could not confirm today's shelf price.",
  });
}

function seatItem(key: string, name: string): Obj {
  return gearItem({
    key,
    name,
    pick: "Reliance Luggable Loo seat and cover",
    year_qty: 1,
    price: 15.99,
    best_store: "Dick's",
    url: "https://www.dickssportinggoods.com/p/reliance-luggable-loo-seat-and-cover-16rlnulggbllstcvrcac/16rlnulggbllstcvrcac",
    price_status: "listed",
    notes: "Snaps onto a standard 5-gallon bucket. Price as listed on the existing family gear lists (Dick's); confirm the current price before you buy.",
  });
}

export function applyBathroomAndCompost(
  lists: { food: Obj; health: Obj; gear: Obj | null },
  answers: Answers,
  householdId: string,
): { food: Obj; health: Obj; gear: Obj | null } {
  const bath = parseBathroom(answers);
  const compost = parseCompost(answers);
  if (!bath.answered && compost === null) return lists;

  let health = JSON.parse(JSON.stringify(lists.health)) as Obj;
  let gear = lists.gear ? (JSON.parse(JSON.stringify(lists.gear)) as Obj) : emptyGear(householdId);
  const factor = toiletPaperFactor(answers);
  if (factor !== null) {
    health = walkItems(health, (item) => scaleToiletPaperItem(item, factor, bath.tpHabit), isToiletPaperItem) as Obj;
  }

  const have = collectKeys(health);
  collectKeys(gear, have);
  const catalog = catalogItems({ householdId, people: memberCount(answers), bath, compost, have });
  if (catalog.hide.size) {
    health = filterItems(health, (it) => catalog.hide.has(String(it.key))) as Obj;
    gear = filterItems(gear, (it) => catalog.hide.has(String(it.key))) as Obj;
  }
  if (catalog.health.length) health = addToCategory(health, "Paper & wipes", catalog.health);
  if (catalog.gearHygiene.length) {
    gear = addToCategory(gear, "Hygiene and sanitation", catalog.gearHygiene, catalog.hygieneNote);
  }
  if (catalog.gearGarden.length) gear = addToCategory(gear, "Gardening", catalog.gearGarden);
  const gearOut = lists.gear === null && !catalog.gearHygiene.length && !catalog.gearGarden.length && catalog.hide.size === 0 ? null : gear;
  return { food: lists.food, health, gear: gearOut };
}

export function applyWeeklyHealthBathroom(weekly: Obj, answers: Answers): Obj {
  const factor = toiletPaperFactor(answers);
  if (factor === null) return weekly;
  if (!Array.isArray(weekly.weeks)) return weekly;
  const weeks = weekly.weeks as Obj[];
  let base = 0;
  for (const week of weeks) {
    for (const item of (Array.isArray(week.items) ? week.items : []) as Obj[]) {
      if (isToiletPaperItem(item)) base += Number(item.packs) > 0 ? Number(item.packs) : 1;
    }
  }
  if (base <= 0) return weekly;
  const allowed = adjustedToiletPaperQty(base, factor);
  let used = 0;
  const nextWeeks = weeks.map((week) => {
    const items = Array.isArray(week.items) ? [...(week.items as Obj[])] : [];
    const kept: Obj[] = [];
    let changed = false;
    for (const item of items) {
      if (!isToiletPaperItem(item)) {
        kept.push(item);
        continue;
      }
      const packs = Number(item.packs) > 0 ? Number(item.packs) : 1;
      if (used >= allowed) {
        changed = true;
        continue;
      }
      const take = Math.min(packs, allowed - used);
      used += take;
      if (take !== packs) {
        changed = true;
        const price = typeof item.cost === "number" && packs ? item.cost / packs : typeof item.cost === "number" ? item.cost : null;
        kept.push({
          ...item,
          packs: take,
          quantity: take,
          ...(price !== null ? { cost: cents(take * price) } : {}),
        });
      } else kept.push(item);
    }
    if (!changed) return week;
    const people = cents(kept.reduce((s, it) => s + (typeof it.cost === "number" ? it.cost : 0), 0));
    return { ...week, items: kept, est_cost_people: people, est_cost: people };
  });
  let cum = 0;
  const withCum = nextWeeks.map((week) => {
    const people = typeof week.est_cost_people === "number" ? week.est_cost_people : Number(week.est_cost) || 0;
    cum = cents(cum + people);
    return { ...week, cumulative: cum };
  });
  const peopleTotal = cum;
  const dog = typeof weekly.dog_health_total === "number" ? weekly.dog_health_total : 0;
  return {
    ...weekly,
    weeks: withCum,
    people_cash_total: peopleTotal,
    cash_total: cents(peopleTotal + dog),
    total: cents(peopleTotal + dog),
  };
}
