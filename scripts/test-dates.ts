import assert from "node:assert/strict";
import { weekForDate, weekRange } from "../lib/dates.ts";

assert.deepEqual(weekForDate("2026-12-04"), { week: 1, phase: "before" });
assert.deepEqual(weekForDate("2026-12-31"), { week: 1, phase: "before" });
assert.deepEqual(weekForDate("2027-01-01"), { week: 1, phase: "during" });
assert.deepEqual(weekForDate("2027-01-07"), { week: 1, phase: "during" });
assert.deepEqual(weekForDate("2027-01-08"), { week: 2, phase: "during" });
assert.deepEqual(weekForDate("2027-12-23"), { week: 51, phase: "during" });
assert.deepEqual(weekForDate("2027-12-24"), { week: 52, phase: "during" });
assert.deepEqual(weekForDate("2027-12-30"), { week: 52, phase: "during" });
assert.deepEqual(weekForDate("2027-12-31"), { week: 52, phase: "after" });
assert.deepEqual(weekForDate("2028-06-01"), { week: 52, phase: "after" });
assert.deepEqual(weekRange(1), { start: "2027-01-01", end: "2027-01-07" });
assert.deepEqual(weekRange(52), { start: "2027-12-24", end: "2027-12-30" });

console.log("week dates ok");
