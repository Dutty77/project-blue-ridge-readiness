/** Known Project Blue Ridge Readiness areas and state-level fallbacks. Used on the server and in the browser. */

export type AreaId = "piedmont_nc" | "blue_ridge_va" | "southeast_tx" | "se_pa";

export type KnownArea = {
  id: AreaId;
  place: string;
  city: string;
  state: string;
  zips: string[];
  cities: string[];
  seedRegion: string;
  storesArea: string;
  climateHousehold: string;
};

export type StateDefault = {
  name: string;
  seedRegion: string | null;
  seedNote: string | null;
  defenseState: string | null;
  climateHousehold: string | null;
  windAvgMph: number | null;
  windNote: string | null;
};

export const KNOWN_AREAS: KnownArea[] = [
  {
    id: "piedmont_nc",
    place: "High Point, NC",
    city: "High Point",
    state: "NC",
    zips: ["27360", "27260", "27262", "27263"],
    cities: ["high point"],
    seedRegion: "piedmont_nc",
    storesArea: "piedmont_nc",
    climateHousehold: "demo",
  },
  {
    id: "blue_ridge_va",
    place: "Wytheville, VA",
    city: "Wytheville",
    state: "VA",
    zips: ["24374", "24382", "24354"],
    cities: ["wytheville", "marion"],
    seedRegion: "blue_ridge_va",
    storesArea: "blue_ridge_va",
    climateHousehold: "demo",
  },
  {
    id: "southeast_tx",
    place: "The Woodlands, TX",
    city: "The Woodlands",
    state: "TX",
    zips: ["77301", "77302", "77303", "77304", "77384", "77385"],
    cities: ["the woodlands"],
    seedRegion: "southeast_tx",
    storesArea: "southeast_tx",
    climateHousehold: "demo",
  },
  {
    id: "se_pa",
    place: "Lancaster County, PA",
    city: "Lancaster County",
    state: "PA",
    zips: ["17545"],
    cities: ["lancaster"],
    seedRegion: "se_pa",
    storesArea: "se_pa",
    climateHousehold: "demo",
  },
];

/** Household's starting area when no profile location has been saved. */
export const HOUSEHOLD_AREA: Record<string, AreaId> = {
  demo: "piedmont_nc",
};

export const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
  ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada",
  NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

const NC_SEED = "These planting windows and varieties were written for the North Carolina Piedmont (Example Town area). We will refine them for this town when the local list is ready.";
const VA_SEED = "These planting windows and varieties were written for Example Town in southwest Virginia. We will refine them for this town when the local list is ready.";
const TX_SEED = "These planting windows and varieties were written for Example Town and the Gulf Coast of Texas. We will refine them for this town when the local list is ready.";
const PA_SEED = "These planting windows and varieties were written for southeast Pennsylvania (Lancaster County). We will refine them for this town when the local list is ready.";

export const STATE_DEFAULTS: Record<string, StateDefault> = {
  NC: { name: "North Carolina", seedRegion: "piedmont_nc", seedNote: NC_SEED, defenseState: "NC", climateHousehold: "demo", windAvgMph: 7.3, windNote: "This is the long-term average near Example Town, in the Piedmont. Enter a local number if you have one." },
  VA: { name: "Virginia", seedRegion: "blue_ridge_va", seedNote: VA_SEED, defenseState: "VA", climateHousehold: "demo", windAvgMph: 4.9, windNote: "This is the long-term average near Example Town, in southwest Virginia. Enter a local number if you have one." },
  TX: { name: "Texas", seedRegion: "southeast_tx", seedNote: TX_SEED, defenseState: "TX", climateHousehold: "demo", windAvgMph: 5.7, windNote: "This is the long-term average near Example Town. Enter a local number if you have one." },
  PA: { name: "Pennsylvania", seedRegion: "se_pa", seedNote: PA_SEED, defenseState: "PA", climateHousehold: "demo", windAvgMph: 6.4, windNote: "This is the long-term average near Example Town, in Lancaster County. Enter a local number if you have one." },
};

export const NATIONAL_ONLINE = [
  { name: "Walmart.com", url: "https://www.walmart.com/shop/deals" },
  { name: "Amazon", url: "https://www.amazon.com/deals" },
];

/** Swap a listed store's town when the household moves from one known area to another. */
export const STORE_TOWN: Record<AreaId, Record<string, string>> = {
  piedmont_nc: {
    Walmart: "Walmart (High Point)",
    "Tractor Supply": "Tractor Supply (High Point)",
    "Sam's Club": "Sam's Club (Winston-Salem)",
    "Home Storage Center": "Greensboro Home Storage Center",
  },
  blue_ridge_va: {
    Walmart: "Walmart (Wytheville)",
    "Tractor Supply": "Tractor Supply (Wytheville)",
    "Sam's Club": "Sam's Club",
    "Home Storage Center": "Church online store",
  },
  southeast_tx: {
    Walmart: "Walmart (The Woodlands)",
    "Tractor Supply": "Tractor Supply (The Woodlands)",
    "Sam's Club": "Sam's Club",
    "Home Storage Center": "Houston Home Storage Center",
  },
  se_pa: {
    Walmart: "Walmart (Lancaster)",
    "Tractor Supply": "Tractor Supply (Mount Joy)",
    "Sam's Club": "Sam's Club (York)",
    "Home Storage Center": "Church Home Storage Center (online order)",
  },
};
