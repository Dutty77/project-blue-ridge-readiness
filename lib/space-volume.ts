/** Turn a cubic-foot figure into a small labeled box (feet) and a plain comparison. */

export type VolumeKind = "indoor" | "garage" | "outdoor" | "firewood";

export type VolumeShape = {
  kind: VolumeKind;
  volume: number;
  width: number;
  depth: number;
  height: number;
  /** How many equal modules to draw side by side (indoor shelves, firewood ricks). */
  modules: number;
  label: string;
  comparison: string;
  ariaLabel: string;
};

const PERSON_FT = 5.75; // about 5'9"

export function personHeightFt(): number {
  return PERSON_FT;
}

export function niceFt(n: number): number {
  if (n <= 0) return 0;
  if (n < 1) return Math.round(n * 10) / 10;
  return Math.round(n * 2) / 2;
}

function fmtFt(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(n);
}

export function dimLabel(width: number, depth: number, height: number): string {
  return `${fmtFt(width)} × ${fmtFt(depth)} × ${fmtFt(height)} ft`;
}

function fitWidth(volume: number, depth: number, height: number): number {
  if (depth <= 0 || height <= 0) return 0;
  return niceFt(volume / (depth * height));
}

function indoorComparison(volume: number, width: number, modules: number): string {
  if (volume < 20) return "about a small coat closet";
  if (volume < 36) return "about a reach-in closet, 6 feet tall";
  if (volume < 60) return "about a tall closet";
  if (volume < 80) return "about a walk-in closet along one wall";
  if (volume < 110) return "about two tall closets side by side";
  if (modules >= 3) return `about ${modules} shelf-width sections, 6 feet tall`;
  return "about a short run of 6-foot shelves";
}

function garageComparison(volume: number): string {
  if (volume < 16) return "about a stack of totes, waist high";
  if (volume < 36) return "about a 3-foot cube in the corner";
  if (volume < 80) return "about a 4-foot cube in the shed";
  if (volume < 130) return "about a 4-foot-high stack along a workbench";
  return "about a compact parking stall stacked 4 feet high";
}

function outdoorComparison(volume: number): string {
  if (volume < 20) return "about two large trash cans";
  if (volume < 36) return "about a garden cart, filled";
  if (volume < 55) return "about a pickup bed, not heaped over the rails";
  if (volume < 90) return "about a full pickup bed";
  if (volume < 250) return "about a compact parking space, knee to waist high";
  return "about a parking space at waist height";
}

function firewoodComparison(cords: number): string {
  const n = Math.max(1, Math.round(cords));
  if (n === 1) return "about one 4-by-8-foot rick, 4 feet high";
  if (n === 2) return "about two 4-by-8-foot ricks";
  if (n === 3) return "about three 4-by-8-foot ricks";
  return `about ${n} ricks, each 4 feet high and 8 feet long`;
}

export function describeVolumeShape(
  kind: VolumeKind,
  volume: number,
  extra?: { shelfUnits?: number; firewoodCords?: number },
): VolumeShape {
  const v = Math.max(0, volume);
  let width: number;
  let depth: number;
  let height: number;
  let modules = 1;
  let comparison: string;

  if (kind === "indoor") {
    height = 6;
    depth = 2;
    width = fitWidth(v, depth, height);
    if (width >= 8) {
      // A long 6-foot-tall wall reads more clearly as a few ~4-foot-wide sections.
      modules = Math.max(2, Math.round(width / 4) || 2);
    }
    comparison = indoorComparison(v, width, modules);
  } else if (kind === "garage") {
    height = 4;
    depth = v < 20 ? 2 : 4;
    width = fitWidth(v, depth, height);
    if (width < 1 && v > 0) {
      depth = 2;
      width = fitWidth(v, depth, height);
    }
    comparison = garageComparison(v);
  } else if (kind === "outdoor") {
    height = v < 30 ? 3 : 4;
    depth = 4;
    width = fitWidth(v, depth, height);
    if (width < 1.5 && v > 0) {
      depth = 3;
      height = 3;
      width = fitWidth(v, depth, height);
    }
    comparison = outdoorComparison(v);
  } else {
    // Firewood: 4 ft high, 8 ft long ricks. A cord is 4 × 4 × 8.
    const cords = extra?.firewoodCords && extra.firewoodCords > 0 ? extra.firewoodCords : v / 128;
    const n = Math.max(1, Math.round(cords) || 1);
    height = 4;
    width = 8;
    depth = 4 * n; // n ricks pushed back, or n × 4 ft of depth
    modules = n;
    comparison = firewoodComparison(n);
  }

  if (width <= 0 && v > 0) width = niceFt(v);

  const label = dimLabel(width, depth, height);
  const moduleNote = modules > 1 && kind !== "firewood" ? `, shown as ${modules} sections` : modules > 1 && kind === "firewood" ? `, ${modules} ricks` : "";
  const ariaLabel = `About ${fmtFt(width)} by ${fmtFt(depth)} by ${fmtFt(height)} feet${moduleNote}, with a person 5 feet 9 inches tall for scale. ${comparison.charAt(0).toUpperCase()}${comparison.slice(1)}.`;

  return { kind, volume: v, width, depth, height, modules, label, comparison, ariaLabel };
}
