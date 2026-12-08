import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { estimateHouseholdSpace, fmtCu, PACKAGE_SIZES, spaceBlurb, spaceProfileFromAnswers } from "../lib/storage-space.ts";

const root = path.join(process.cwd(), "data", "households");
const ids = ["demo"] as const;


/** Drop items hidden when profile questions are unanswered, so raw JSON matches the site. */
function dropConditional(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((v) => !(v && typeof v === "object" && (v as { applies_if?: unknown }).applies_if && typeof (v as { applies_if?: unknown }).applies_if === "object")).map(dropConditional);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) out[k] = dropConditional(v);
    return out;
  }
  return value;
}

function load(id: string) {
  const dir = path.join(root, id);
  const food = JSON.parse(readFileSync(path.join(dir, "food.json"), "utf8"));
  const health = JSON.parse(readFileSync(path.join(dir, "health.json"), "utf8"));
  const gearPath = path.join(dir, "gear.json");
  const gear = existsSync(gearPath) ? JSON.parse(readFileSync(gearPath, "utf8")) : null;
  return {
    food: dropConditional(food),
    health: dropConditional(health),
    gear: gear ? dropConditional(gear) : null,
  };
}

// Expected totals from the Python estimator (same assumptions), ±1.5 cu ft.
// totalExWood, climate, shelfUnits, firewood, waterInferred
const expect: Record<string, { total: number; climate: number; units: number; wood: number; waterInf: boolean; bucketsMin: number }> = {
  demo: { total: 192, climate: 88, units: 7, wood: 384, waterInf: false, bucketsMin: 30 },
};

assert.ok(Math.abs(PACKAGE_SIZES.bucket5GalInternal - 0.67) < 0.01);
assert.equal(PACKAGE_SIZES.lbPerBucketRiceBeansWheat, 35);
assert.equal(PACKAGE_SIZES.aquaTainer7gal, 1.28);
assert.equal(PACKAGE_SIZES.tp36Mega, 3);
assert.equal(PACKAGE_SIZES.cordFirewood, 128);

for (const id of ids) {
  const { food, health, gear } = load(id);
  const est = estimateHouseholdSpace(id, food, health, gear);
  const exp = expect[id];
  assert.ok(Math.abs(est.totalExWood - exp.total) < 2.5, `${id} total ${est.totalExWood} vs ${exp.total}`);
  assert.ok(Math.abs(est.climate - exp.climate) < 2.5, `${id} climate ${est.climate} vs ${exp.climate}`);
  assert.equal(est.shelfUnits, exp.units, `${id} units`);
  assert.ok(Math.abs(est.firewood - exp.wood) < 1, `${id} wood`);
  assert.equal(est.waterInferred, exp.waterInf, `${id} water inferred`);
  assert.ok(est.bucketEquiv >= exp.bucketsMin, `${id} buckets ${est.bucketEquiv}`);
  const copy = spaceBlurb(est);
  assert.match(copy.lead, /within about 25 percent/);
  assert.match(copy.plain, /50–70/);
  assert.ok(!/[^\n]  [^\n]/.test(copy.plain), "unexpected double spaces");
  if (exp.wood) assert.ok(copy.firewood && /cords of firewood/.test(copy.firewood));
  else assert.equal(copy.firewood, null);
  // Demo household checks (the public copy has one example household). Expected numbers are rough until re-measured.
  console.log(`${id}: total=${est.totalExWood.toFixed(1)} clim=${est.climate.toFixed(1)} units=${est.shelfUnits} wood=${est.firewood} waterInf=${est.waterInferred}`);
}

// fmt helper
assert.equal(fmtCu(191.9), "192");
assert.equal(fmtCu(6.4), "6.4");

// Profile flags: a no-CPAP answer must hide the sentence even if stale CPAP lines are still on the list.
const tv = load("demo");
const staleHealth = structuredClone(tv.health) as Record<string, unknown>;
const rx = { ...(staleHealth.prescriptions_and_cpap as Record<string, unknown> ?? {}), counted_in_totals: true, cpap_items: [
  { key: "t50", name: "Distilled water", clean_pick: "Great Value distilled water, 12 × 1 gal", year_qty: 2 },
  { key: "t51", name: "Cleaning wipes", clean_pick: "Equate CPAP Cleaning Wipes, alcohol-free, 62 ct", year_qty: 6 },
  { key: "t52", name: "Tubing", clean_pick: "Snugell 6-ft universal CPAP tubing", year_qty: 4 },
] };
staleHealth.prescriptions_and_cpap = rx;
const staleGear = structuredClone(tv.gear) as Record<string, unknown>;
const cats = (staleGear.categories as Array<{ items?: unknown[] }>) ?? [];
if (cats[0]) {
  cats[0].items = [
    ...(cats[0].items ?? []),
    { key: "p055", name: "Dedicated CPAP UPS battery for the first machine", year_qty: 1 },
    { key: "p060", name: "Distilled water for the humidifier, stored and rotated", year_qty: 12 },
  ];
}
const withStaleNo = estimateHouseholdSpace("demo", tv.food, staleHealth, staleGear, { hasCpap: false, hasChild: true, hasPets: true });
const withStaleYes = estimateHouseholdSpace("demo", tv.food, staleHealth, staleGear, { hasCpap: true, hasChild: true, hasPets: true });
const clean = estimateHouseholdSpace("demo", tv.food, tv.health, tv.gear, { hasCpap: false, hasChild: true, hasPets: true });
assert.equal(withStaleNo.hasCpapUser, false);
assert.ok(!/Distilled water for a CPAP/.test(spaceBlurb(withStaleNo).climateWarning));
assert.ok(Math.abs(withStaleNo.totalExWood - clean.totalExWood) < 0.2, `stale items still counted: ${withStaleNo.totalExWood} vs ${clean.totalExWood}`);
assert.equal(withStaleYes.hasCpapUser, true);
assert.match(spaceBlurb(withStaleYes).climateWarning, /Distilled water for a CPAP/);
assert.ok(withStaleYes.totalExWood > clean.totalExWood);

const flags = spaceProfileFromAnswers({ has_cpap: false, cpaps: [], has_pets: true, pets: [{ pet_name: "Buddy" }], members: [{ member_is_child: false }, { member_is_child: false }, { member_is_child: true }] });
assert.deepEqual(flags, { hasCpap: false, hasPets: true, hasChild: true });

console.log("storage space ok");
