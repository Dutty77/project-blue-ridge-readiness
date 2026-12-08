import assert from "node:assert/strict";
import {
  defaultLocationFor,
  dealsFollowNote,
  formatPlace,
  matchKnownArea,
  normalizeState,
  parsePlace,
  previewLocationChange,
  resolveLocation,
  substituteStoreName,
  toSavedLocation,
} from "../lib/location.ts";
import { mapsDirectionsUrl, mapsQuery, mapsSearchUrl } from "../lib/maps.ts";
import { parseZippopotam } from "../lib/location-lookup.ts";

assert.equal(normalizeState("Pennsylvania"), "PA");
assert.equal(normalizeState("pa"), "PA");
assert.equal(parsePlace("Lancaster, PA 17545").city, "Lancaster");
assert.equal(parsePlace("Lancaster, PA 17545").state, "PA");
assert.equal(parsePlace("Lancaster, PA 17545").zip, "17545");
assert.equal(formatPlace("Lancaster", "PA", "17545"), "Lancaster, PA 17545");

assert.equal(matchKnownArea({ city: "Lancaster", state: "PA" })?.id, "se_pa");
assert.equal(matchKnownArea({ zip: "17545" })?.id, "se_pa");
assert.equal(matchKnownArea({ city: "Lititz", state: "PA", zip: "17543" }), null);
assert.equal(matchKnownArea({ city: "High Point", state: "NC" })?.id, "piedmont_nc");
assert.equal(matchKnownArea({ zip: "27260" })?.id, "piedmont_nc");
assert.equal(matchKnownArea({ zip: "27360" })?.id, "piedmont_nc");
assert.equal(matchKnownArea({ zip: "24374" })?.id, "blue_ridge_va");
assert.equal(matchKnownArea({ zip: "77301" })?.id, "southeast_tx");

// A new buyer household with no saved location starts in the demo area (High Point, NC).
const demoHome = resolveLocation("demo");
assert.equal(demoHome.place, "High Point, NC 27360");
assert.equal(demoHome.knownArea, true);
assert.equal(demoHome.areaId, "piedmont_nc");
assert.equal(demoHome.pending, false);
assert.equal(demoHome.defenseState, "NC");
assert.equal(demoHome.seedRegion, "piedmont_nc");
assert.equal(defaultLocationFor("demo").city, "High Point");

const moved = resolveLocation("demo", { location: { city: "Lancaster", state: "PA", zip: "17545" } });
assert.equal(moved.areaId, "se_pa");
assert.equal(moved.knownArea, true);
assert.equal(moved.seedRegion, "se_pa");
assert.equal(moved.storesArea, "se_pa");

const lititz = resolveLocation("demo", { location: { city: "Lititz", state: "PA", zip: "17543" } });
assert.equal(lititz.knownArea, false);
assert.equal(lititz.pending, true);
assert.ok(lititz.storesPendingNote?.includes("Lititz"));
assert.equal(lititz.seedRegion, "se_pa");
assert.ok(lititz.seedNote?.includes("Lancaster") || lititz.seedNote?.includes("southeast Pennsylvania"));
assert.equal(lititz.defenseState, "PA");
assert.equal(lititz.lawChecked, true);

const boise = resolveLocation("demo", { location: { city: "Boise", state: "ID", zip: "83702" } });
assert.equal(boise.knownArea, false);
assert.equal(boise.pending, true);
assert.equal(boise.lawChecked, false);
assert.ok(boise.lawPendingNote?.includes("Idaho"));
assert.ok(boise.cannabisNote?.includes("Idaho"));
assert.equal(boise.seedRegion, null);
assert.ok(boise.seedNote?.includes("Idaho"));

const previewKnown = previewLocationChange("demo", {}, { city: "Lancaster", state: "PA", zip: "17545" });
assert.equal(previewKnown.to.knownArea, true);
assert.equal(previewKnown.samePlace, false);
assert.ok(previewKnown.lines.some((l) => l.includes("Lancaster")));
assert.ok(previewKnown.lines.some((l) => l.includes("leaderboard") || l.includes("Leaderboard")));

const previewNew = previewLocationChange("demo", {}, { city: "Boise", state: "ID" });
assert.equal(previewNew.to.knownArea, false);
assert.ok(previewNew.lines.some((l) => /not yet checked/i.test(l) || /Idaho/.test(l)));

const previewSame = previewLocationChange("demo", {}, { city: "High Point", state: "NC", zip: "27360" });
assert.equal(previewSame.samePlace, true);

const saved = toSavedLocation(moved, { city: "High Point", state: "NC", zip: "27360" });
assert.equal(saved.area_id, "se_pa");
assert.equal(saved.pending, false);
assert.equal(saved.previous?.city, "High Point");

const undone = resolveLocation("demo", { location: saved });
assert.equal(undone.previous?.city, "High Point");

const walmart = substituteStoreName("Walmart (High Point)", resolveLocation("demo", { location: { city: "Lancaster", state: "PA", zip: "17545" } }));
assert.equal(walmart, "Walmart (Lancaster)");
assert.equal(substituteStoreName("Amazon", resolveLocation("demo")), "Amazon");

assert.equal(dealsFollowNote("demo", demoHome), null);
assert.ok(dealsFollowNote("demo", moved)?.includes("morning update"));
assert.ok(dealsFollowNote("demo", boise)?.includes("gathered"));

const q = mapsQuery("Walmart", "1200 Lititz Pike", "Lancaster, PA");
assert.equal(q, "Walmart, 1200 Lititz Pike, Lancaster, PA");
assert.equal(
  mapsSearchUrl("Walmart Lancaster PA"),
  "https://www.google.com/maps/search/?api=1&query=Walmart%20Lancaster%20PA",
);
assert.equal(
  mapsDirectionsUrl("123 Main St, Lancaster, PA"),
  "https://www.google.com/maps/dir/?api=1&destination=123%20Main%20St%2C%20Lancaster%2C%20PA",
);

const parsed = parseZippopotam({
  "post code": "17545",
  places: [{ "place name": "Lancaster", "state abbreviation": "PA" }],
}, "17545");
assert.equal(parsed?.city, "Lancaster");
assert.equal(parsed?.state, "PA");
assert.equal(parsed?.zip, "17545");

console.log("location tests ok");
