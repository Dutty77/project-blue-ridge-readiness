import assert from "node:assert/strict";
import { describeVolumeShape, dimLabel, niceFt } from "../lib/space-volume.ts";

assert.equal(niceFt(7.5), 7.5);
assert.equal(niceFt(4.3), 4.5);
assert.equal(dimLabel(4, 2, 6), "4 × 2 × 6 ft");
assert.equal(dimLabel(7.5, 2, 6), "7.5 × 2 × 6 ft");

const closet = describeVolumeShape("indoor", 48);
assert.equal(closet.width, 4);
assert.equal(closet.depth, 2);
assert.equal(closet.height, 6);
assert.equal(closet.modules, 1);
assert.equal(closet.label, "4 × 2 × 6 ft");
assert.match(closet.comparison, /tall closet/);
assert.match(closet.ariaLabel, /4 by 2 by 6 feet/);
assert.match(closet.ariaLabel, /5 feet 9 inches/);

const twoClosets = describeVolumeShape("indoor", 90, { shelfUnits: 7 });
assert.equal(twoClosets.width, 7.5);
assert.equal(twoClosets.depth, 2);
assert.equal(twoClosets.height, 6);
assert.match(twoClosets.comparison, /two tall closets/);

const wide = describeVolumeShape("indoor", 192);
assert.ok(wide.width >= 8);
assert.ok(wide.modules >= 2);
assert.equal(wide.height, 6);

const tote = describeVolumeShape("garage", 12.9);
assert.equal(tote.height, 4);
assert.match(tote.comparison, /totes|waist/);

const cube = describeVolumeShape("garage", 69);
assert.equal(cube.height, 4);
assert.match(cube.comparison, /4-foot cube/);

const bed = describeVolumeShape("outdoor", 40);
assert.ok(bed.height === 3 || bed.height === 4);
assert.match(bed.comparison, /pickup bed/);

const wood = describeVolumeShape("firewood", 384, { firewoodCords: 3 });
assert.equal(wood.width, 8);
assert.equal(wood.height, 4);
assert.equal(wood.depth, 12);
assert.equal(wood.modules, 3);
assert.match(wood.comparison, /three 4-by-8-foot ricks/);

assert.equal(describeVolumeShape("indoor", 0).width, 0);

console.log("space volume ok");
