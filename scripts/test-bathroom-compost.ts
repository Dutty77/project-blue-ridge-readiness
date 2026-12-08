import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import {
  KEYS,
  TP_KEYS,
  applyBathroomAndCompost,
  applyWeeklyHealthBathroom,
  adjustedToiletPaperQty,
  memberCount,
  parseBathroom,
  parseCompost,
  toiletPaperFactor,
  withBathroomAndCompostQuestions,
  outhouseSitingNote,
} from "../lib/bathroom-compost.ts";
import { estimateHouseholdSpace } from "../lib/storage-space.ts";

const root = path.join(process.cwd(), "data", "households");

function load(id: string) {
  const dir = path.join(root, id);
  const food = JSON.parse(readFileSync(path.join(dir, "food.json"), "utf8"));
  const health = JSON.parse(readFileSync(path.join(dir, "health.json"), "utf8"));
  const gearPath = path.join(dir, "gear.json");
  const gear = existsSync(gearPath) ? JSON.parse(readFileSync(gearPath, "utf8")) : null;
  const weekly = JSON.parse(readFileSync(path.join(dir, "weekly-health.json"), "utf8"));
  return { food, health, gear, weekly };
}

function keysOf(node: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(node)) {
    for (const el of node) keysOf(el, into);
    return into;
  }
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (typeof o.key === "string") into.add(o.key);
    for (const v of Object.values(o)) keysOf(v, into);
  }
  return into;
}

function findItem(node: unknown, key: string): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const el of node) {
      const found = findItem(el, key);
      if (found) return found;
    }
    return null;
  }
  if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    if (o.key === key) return o;
    for (const v of Object.values(o)) {
      const found = findItem(v, key);
      if (found) return found;
    }
  }
  return null;
}

function tpItem(health: unknown): Record<string, unknown> {
  const t34 = findItem(health, "t34");
  const h31 = findItem(health, "h31");
  const item = t34 ?? h31;
  assert.ok(item, "expected a toilet paper item");
  return item;
}

function tpQty(item: Record<string, unknown>): number {
  for (const k of ["year_qty", "year_qty_for_2"]) {
    const n = Number(item[k]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  throw new Error("no tp qty");
}

function weeklyTpPacks(weekly: Record<string, unknown>): number {
  let n = 0;
  for (const week of (weekly.weeks as Array<Record<string, unknown>>) ?? []) {
    for (const item of (week.items as Array<Record<string, unknown>>) ?? []) {
      if (TP_KEYS.has(String(item.key)) || String(item.item ?? "").toLowerCase().includes("toilet paper")) {
        n += Number(item.packs) > 0 ? Number(item.packs) : 1;
      }
    }
  }
  return n;
}

// --- questions ---
assert.equal(parseBathroom({}).answered, false);
assert.equal(toiletPaperFactor({}), null);
assert.equal(parseCompost({}), null);
assert.equal(memberCount({}), 2);
assert.equal(memberCount({ members: [{ member_name: "A" }, { member_name: "B" }, { member_name: "C" }] }), 3);
assert.equal(adjustedToiletPaperQty(2, 0.3), 1);
assert.equal(adjustedToiletPaperQty(2, 0.5), 1);
assert.equal(adjustedToiletPaperQty(10, 0.3), 3);

const rawSchema = JSON.parse(readFileSync(path.join(process.cwd(), "data", "shared", "questions.json"), "utf8"));
const withQ = withBathroomAndCompostQuestions(rawSchema);
const ids = withQ.sections.flatMap((s) => s.questions).map((q) => q.id);
assert.equal(ids.filter((id) => id === "bathroom_setup").length, 1);
assert.equal(ids.filter((id) => id === "toilet_paper_with_bidet").length, 1);
assert.equal(ids.filter((id) => id === "garden_compost").length, 1);
const bathQ = withQ.sections.flatMap((s) => s.questions).find((q) => q.id === "bathroom_setup");
assert.equal(bathQ?.label, "What bathroom setup do you have or plan to have?");
assert.match(outhouseSitingNote("demo"), /county health department/);

// --- unanswered leaves lists alone ---
const base = load("demo");
const untouched = applyBathroomAndCompost({ food: base.food, health: base.health, gear: base.gear }, {}, "demo");
assert.deepEqual(tpQty(tpItem(untouched.health)), tpQty(tpItem(base.health)));
assert.ok(!keysOf(untouched.health).has(KEYS.periBottle));
assert.ok(!keysOf(untouched.gear).has(KEYS.portableBags));
assert.ok(keysOf(untouched.gear).has("p073")); // generic compost bin stays
const weeklyUntouched = applyWeeklyHealthBathroom(base.weekly, {});
assert.equal(weeklyTpPacks(weeklyUntouched), weeklyTpPacks(base.weekly));

// --- bidet, mostly drying ---
const bidetAnswers = { bathroom_setup: ["flush", "bidet_seat"], toilet_paper_with_bidet: "mostly_drying" };
const bidet = applyBathroomAndCompost({ food: base.food, health: base.health, gear: base.gear }, bidetAnswers, "demo");
const bidetTp = tpItem(bidet.health);
assert.equal(tpQty(bidetTp), 1);
assert.equal(bidetTp.est_year_cost, 19.67);
assert.match(String(bidetTp.notes), /backup supply/);
assert.ok(keysOf(bidet.health).has(KEYS.periBottle));
const peri = findItem(bidet.health, KEYS.periBottle)!;
assert.equal(peri.price, 5.19);
assert.match(String(peri.notes), /well pump/);
const weeklyBidet = applyWeeklyHealthBathroom(JSON.parse(JSON.stringify(base.weekly)), bidetAnswers);
assert.equal(weeklyTpPacks(weeklyBidet), 1);
assert.ok((weeklyBidet.people_cash_total as number) < (base.weekly.people_cash_total as number));

const half = applyBathroomAndCompost(
  { food: base.food, health: base.health, gear: base.gear },
  { bathroom_setup: ["bidet_handheld"], toilet_paper_with_bidet: "about_half" },
  "demo",
);
assert.equal(tpQty(tpItem(half.health)), 1);
assert.match(String(tpItem(half.health).notes), /about half/);

// --- portable + bidet ---
const portableAnswers = {
  bathroom_setup: ["bidet_seat", "portable"],
  toilet_paper_with_bidet: "mostly_drying",
  members: [{ member_name: "Adult 1" }, { member_name: "Adult 2" }],
};
const port = applyBathroomAndCompost({ food: base.food, health: base.health, gear: base.gear }, portableAnswers, "demo");
assert.equal(tpQty(tpItem(port.health)), 1);
assert.ok(keysOf(port.health).has(KEYS.periBottle));
assert.ok(keysOf(port.gear).has(KEYS.portableBags));
assert.ok(keysOf(port.gear).has(KEYS.portableAbsorbent));
assert.ok(keysOf(port.gear).has(KEYS.portableSeat) || keysOf(port.gear).has("p061"), "a bucket toilet seat is on the list (added or already owned)");
assert.ok(keysOf(port.gear).has(KEYS.portableDisinfectant));
const bags = findItem(port.gear, KEYS.portableBags)!;
assert.equal(bags.year_qty, 1); // 2 people * 14 days / 3 uses / 12 bags
assert.equal(findItem(port.gear, KEYS.portableAbsorbent)!.price, 20.97);
assert.equal(findItem(port.gear, KEYS.portableDisinfectant)!.price, 8.36);
if (findItem(port.gear, KEYS.portableSeat)) assert.equal(findItem(port.gear, KEYS.portableSeat)!.price, 15.99);
assert.match(String(bags.notes), /two weeks/);

// Portable should reuse the existing Luggable Loo seat, not add a second one.
const tvPort = applyBathroomAndCompost(
  { food: base.food, health: base.health, gear: base.gear },
  { bathroom_setup: ["portable"] },
  "demo",
);
assert.ok(keysOf(tvPort.gear).has("p061"));
assert.ok(!keysOf(tvPort.gear).has(KEYS.portableSeat));

// --- outhouse siting ---
const out = applyBathroomAndCompost(
  { food: base.food, health: base.health, gear: base.gear },
  { bathroom_setup: ["outhouse"] },
  "demo",
);
assert.ok(keysOf(out.gear).has(KEYS.outhouseLime));
assert.equal(findItem(out.gear, KEYS.outhouseLime)!.price, 5.99);
assert.match(String(findItem(out.gear, KEYS.outhouseLime)!.notes), /county health department/);
assert.ok(keysOf(out.gear).has(KEYS.outhouseShavings));
assert.equal(findItem(out.gear, KEYS.outhouseShavings)!.price, null);
assert.ok(keysOf(out.gear).has(KEYS.outhouseHandwash));

const composting = applyBathroomAndCompost(
  { food: base.food, health: base.health, gear: base.gear },
  { bathroom_setup: ["composting_toilet"] },
  "demo",
);
assert.ok(keysOf(composting.gear).has(KEYS.compostToiletCover));
assert.equal(findItem(composting.gear, KEYS.compostToiletCover)!.price, null);

// --- garden compost ---
const start = applyBathroomAndCompost(
  { food: base.food, health: base.health, gear: base.gear },
  { garden_compost: "want_to_start" },
  "demo",
);
assert.ok(!keysOf(start.gear).has("p073"));
assert.ok(keysOf(start.gear).has(KEYS.gardenBin));
assert.equal(findItem(start.gear, KEYS.gardenBin)!.price, null);
assert.match(String(findItem(start.gear, KEYS.gardenBin)!.notes), /greens/);
assert.ok(keysOf(start.gear).has(KEYS.gardenPail));
assert.equal(findItem(start.gear, KEYS.gardenPail)!.price, 24.35);
assert.ok(!keysOf(start.gear).has(KEYS.gardenAerator), "the demo list already has a digging fork (p070)");
assert.ok(keysOf(start.gear).has(KEYS.gardenThermometer));
assert.ok(keysOf(start.gear).has(KEYS.gardenWormBin));

const havePile = applyBathroomAndCompost(
  { food: base.food, health: base.health, gear: base.gear },
  { garden_compost: "pile_or_bin" },
  "demo",
);
assert.ok(!keysOf(havePile.gear).has(KEYS.gardenBin));
assert.ok(keysOf(havePile.gear).has(KEYS.gardenSupplies));
assert.ok(!keysOf(havePile.gear).has("p073"));

const none = applyBathroomAndCompost(
  { food: base.food, health: base.health, gear: base.gear },
  { garden_compost: "no" },
  "demo",
);
assert.ok(!keysOf(none.gear).has("p073"));
assert.ok(!keysOf(none.gear).has(KEYS.gardenBin));

// --- space: bidet house uses less indoor volume because toilet paper is cut ---
const spaceBase = estimateHouseholdSpace("demo", base.food, base.health, base.gear);
const spaceBidet = estimateHouseholdSpace("demo", bidet.food, bidet.health, bidet.gear);
assert.ok(spaceBidet.climate < spaceBase.climate, `climate ${spaceBidet.climate} vs ${spaceBase.climate}`);
// One 36-mega pack is about 3 cu ft; going from 2 packs to 1 should drop about that much, peri bottle is tiny.
assert.ok(spaceBase.climate - spaceBidet.climate > 2, `expected ~3 cu ft drop, got ${spaceBase.climate - spaceBidet.climate}`);

console.log("test-bathroom-compost: ok");
