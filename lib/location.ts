import {
  HOUSEHOLD_AREA,
  KNOWN_AREAS,
  NATIONAL_ONLINE,
  STATE_DEFAULTS,
  STATE_NAMES,
  STORE_TOWN,
  type AreaId,
  type KnownArea,
} from "./location-data";
import { mapsQuery } from "./maps";

export type LocationInput = {
  city?: string | null;
  state?: string | null;
  zip?: string | null;
};

export type SavedLocation = LocationInput & {
  zip_verified?: boolean;
  area_id?: string | null;
  pending?: boolean;
  previous?: LocationInput | null;
  note?: string;
};

export type ResolvedLocation = {
  city: string;
  state: string;
  zip: string;
  place: string;
  mapsQuery: string;
  areaId: AreaId | null;
  area: KnownArea | null;
  knownArea: boolean;
  pending: boolean;
  seedRegion: string | null;
  seedNote: string | null;
  climateHousehold: string | null;
  windAvgMph: number | null;
  windNote: string | null;
  defenseState: string;
  stateName: string;
  lawChecked: boolean;
  lawPendingNote: string | null;
  cannabisNote: string;
  storesArea: string | null;
  storesPendingNote: string | null;
  previous: LocationInput | null;
};

export type LocationChangePreview = {
  from: ResolvedLocation;
  to: ResolvedLocation;
  lines: string[];
  samePlace: boolean;
};

const ZIP_RE = /^\d{5}$/;

export function normalizeState(raw: string | null | undefined): string {
  const t = String(raw ?? "").trim();
  if (!t) return "";
  const upper = t.toUpperCase();
  if (STATE_NAMES[upper]) return upper;
  const name = t.replace(/\./g, "").toLowerCase();
  for (const [code, label] of Object.entries(STATE_NAMES)) {
    if (label.toLowerCase() === name) return code;
  }
  return upper.slice(0, 2);
}

export function normalizeZip(raw: string | null | undefined): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  return digits.length >= 5 ? digits.slice(0, 5) : "";
}

export function normalizeCity(raw: string | null | undefined): string {
  return String(raw ?? "").trim().replace(/\s+/g, " ");
}

export function formatPlace(city: string, state: string, zip?: string): string {
  const st = normalizeState(state);
  const name = STATE_NAMES[st] ? st : st;
  const town = normalizeCity(city);
  const z = normalizeZip(zip);
  if (town && name && z) return `${town}, ${name} ${z}`;
  if (town && name) return `${town}, ${name}`;
  if (z) return z;
  return town || name || "";
}

export function parsePlace(place: string): LocationInput {
  const t = String(place ?? "").trim();
  const m = t.match(/^([^,]+),\s*([A-Za-z]{2})(?:\s+(\d{5}))?/);
  if (m) return { city: normalizeCity(m[1]), state: normalizeState(m[2]), zip: m[3] ?? "" };
  const z = t.match(/(\d{5})/);
  if (z && !/[A-Za-z]{3,}/.test(t)) return { city: "", state: "", zip: z[1] };
  return { city: t, state: "", zip: "" };
}

export function readSavedLocation(answers: Record<string, unknown> | null | undefined): SavedLocation | null {
  const raw = answers?.location;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const city = normalizeCity(typeof o.city === "string" ? o.city : "");
  const state = normalizeState(typeof o.state === "string" ? o.state : "");
  const zip = normalizeZip(typeof o.zip === "string" ? o.zip : "");
  if (!city && !state && !zip) return null;
  const prev = o.previous && typeof o.previous === "object" && !Array.isArray(o.previous) ? (o.previous as Record<string, unknown>) : null;
  return {
    city,
    state,
    zip,
    zip_verified: o.zip_verified === true,
    area_id: typeof o.area_id === "string" ? o.area_id : null,
    pending: o.pending === true,
    previous: prev
      ? { city: normalizeCity(String(prev.city ?? "")), state: normalizeState(String(prev.state ?? "")), zip: normalizeZip(String(prev.zip ?? "")) }
      : null,
    note: typeof o.note === "string" ? o.note : undefined,
  };
}

export function matchKnownArea(input: LocationInput): KnownArea | null {
  const zip = normalizeZip(input.zip);
  const state = normalizeState(input.state);
  const city = normalizeCity(input.city).toLowerCase();
  if (zip) {
    const byZip = KNOWN_AREAS.find((a) => a.zips.includes(zip));
    if (byZip && (!state || byZip.state === state)) return byZip;
  }
  if (city && state) {
    const byCity = KNOWN_AREAS.find((a) => a.state === state && a.cities.includes(city));
    if (byCity) return byCity;
  }
  return null;
}

function fromArea(area: KnownArea, overlay: LocationInput, previous: LocationInput | null): ResolvedLocation {
  const city = normalizeCity(overlay.city) || area.city;
  const state = normalizeState(overlay.state) || area.state;
  const zip = normalizeZip(overlay.zip) || (city.toLowerCase() === area.city.toLowerCase() ? area.zips[0] : "");
  const place = formatPlace(city, state, zip);
  const resolved: ResolvedLocation = {
    city, state, zip, place,
    mapsQuery: mapsQuery(city, state, zip || undefined),
    areaId: area.id, area, knownArea: true, pending: false,
    seedRegion: area.seedRegion, seedNote: null,
    climateHousehold: area.climateHousehold,
    windAvgMph: null, windNote: null, // filled by caller from planner; area default lives on climateHousehold
    defenseState: area.state, stateName: STATE_NAMES[area.state] ?? area.state,
    lawChecked: true, lawPendingNote: null,
    cannabisNote: "",
    storesArea: area.storesArea, storesPendingNote: null,
    previous,
  };
  const defaults = STATE_DEFAULTS[area.state];
  if (defaults?.windAvgMph != null) {
    resolved.windAvgMph = defaults.windAvgMph;
    resolved.windNote = defaults.windNote;
  }
  return resolved;
}


function fromInput(input: LocationInput, previous: LocationInput | null): ResolvedLocation {
  const known = matchKnownArea(input);
  if (known) return fromArea(known, input, previous);
  const city = normalizeCity(input.city);
  const state = normalizeState(input.state);
  const zip = normalizeZip(input.zip);
  const defaults = state ? STATE_DEFAULTS[state] : undefined;
  const stateName = STATE_NAMES[state] ?? (state || "this state");
  const lawChecked = Boolean(defaults?.defenseState);
  const pending = true;
  const place = formatPlace(city || "New town", state, zip);
  const town = city || (zip ? `ZIP ${zip}` : "this town");
  return {
    city: city || "",
    state,
    zip,
    place,
    mapsQuery: mapsQuery(city || undefined, state || undefined, zip || undefined),
    areaId: null, area: null, knownArea: false, pending,
    seedRegion: defaults?.seedRegion ?? null,
    seedNote: defaults?.seedNote ?? (state
      ? `We do not yet have a garden list written for ${stateName}. The Seed Bank will be filled in once we gather one.`
      : "Add a state so we can match a growing region."),
    climateHousehold: defaults?.climateHousehold ?? null,
    windAvgMph: defaults?.windAvgMph ?? null,
    windNote: defaults?.windNote ?? "Enter a yearly average in the Power Planner if you have one. We will add a local default when the area list is ready.",
    defenseState: defaults?.defenseState ?? state,
    stateName,
    lawChecked,
    lawPendingNote: lawChecked ? null : `We have not yet checked ${stateName} hunting and firearms rules. The items below are general planning notes, not ${stateName} law.`,
    cannabisNote: lawChecked
      ? ""
      : `We have not yet checked the rules for growing cannabis in ${stateName}. Do not plant from this list until we have.`,
    storesArea: null,
    storesPendingNote: `Local stores within about 45 minutes of ${town} are being gathered. Online stores and any statewide defaults are listed below in the meantime.`,
    previous,
  };
}

export function defaultLocationFor(householdId: string, fallbackPlace?: string): LocationInput {
  const area = KNOWN_AREAS.find((a) => a.id === HOUSEHOLD_AREA[householdId]);
  if (area) return { city: area.city, state: area.state, zip: area.zips[0] };
  return parsePlace(fallbackPlace ?? "");
}

export function resolveLocation(
  householdId: string,
  answers?: Record<string, unknown> | null,
  fallbackPlace?: string,
): ResolvedLocation {
  const saved = readSavedLocation(answers);
  const fallback = defaultLocationFor(householdId, fallbackPlace);
  const input: LocationInput = saved
    ? { city: saved.city || fallback.city, state: saved.state || fallback.state, zip: saved.zip || (!saved.city && !saved.state ? fallback.zip : saved.zip) }
    : fallback;
  // If the household has never set a location, still resolve to their home area.
  if (!saved && HOUSEHOLD_AREA[householdId]) {
    const area = KNOWN_AREAS.find((a) => a.id === HOUSEHOLD_AREA[householdId])!;
    return fromArea(area, input, null);
  }
  return fromInput(input, saved?.previous ?? null);
}

export function previewLocationChange(
  householdId: string,
  answers: Record<string, unknown> | null | undefined,
  next: LocationInput,
  fallbackPlace?: string,
): LocationChangePreview {
  const from = resolveLocation(householdId, answers, fallbackPlace);
  const to = fromInput(next, { city: from.city, state: from.state, zip: from.zip });
  const samePlace =
    from.city.toLowerCase() === to.city.toLowerCase() &&
    from.state === to.state &&
    (from.zip === to.zip || !to.zip || !from.zip);
  const lines: string[] = [];
  if (from.place !== to.place) {
    lines.push(`The home card will say ${to.place || "the new town"} instead of ${from.place}.`);
  }
  if (to.knownArea) {
    lines.push(`Nearby stores will switch to the ${to.area!.place} list (about a 45-minute drive, closest first), including weekly ads.`);
  } else {
    lines.push(to.storesPendingNote || "Local stores for the new town will be gathered; online stores will still be listed.");
  }
  if (from.seedRegion !== to.seedRegion) {
    lines.push(to.seedRegion
      ? `The Seed Bank will use the ${to.stateName} list${to.seedNote ? " (with a note that it was written for a nearby area)" : ""}.`
      : `The Seed Bank will show a short holding note until we write a list for ${to.stateName}.`);
  } else if (to.seedNote && !to.knownArea) {
    lines.push(`The Seed Bank will keep the ${to.stateName} list, with a note that the windows were written for a nearby area.`);
  }
  if (to.windAvgMph != null && !to.knownArea) {
    lines.push(`The Power Planner will start from a ${to.stateName} wind average (${to.windAvgMph} mph) until we have a local number.`);
  } else if (to.knownArea && from.areaId !== to.areaId) {
    lines.push("The Power Planner will use this area's sun and wind defaults.");
  } else if (!to.knownArea && to.windAvgMph == null) {
    lines.push("The Power Planner will ask you for a wind average; we do not yet have a default for this area.");
  }
  if (from.defenseState !== to.defenseState || from.lawChecked !== to.lawChecked) {
    lines.push(to.lawChecked
      ? `Hunting and defense notes will follow ${to.stateName} rules.`
      : (to.lawPendingNote as string));
  }
  if (to.cannabisNote && !to.lawChecked) {
    lines.push(to.cannabisNote);
  }
  lines.push("The leaderboard is not affected by a location change.");
  return { from, to, lines, samePlace };
}

export function toSavedLocation(resolved: ResolvedLocation, previous: LocationInput | null): SavedLocation {
  return {
    city: resolved.city,
    state: resolved.state,
    zip: resolved.zip || null,
    zip_verified: Boolean(resolved.zip && (resolved.knownArea || resolved.zip)),
    area_id: resolved.areaId,
    pending: resolved.pending,
    previous: previous && (previous.city || previous.state || previous.zip) ? previous : null,
  };
}

export function locationsEqual(a: LocationInput | null | undefined, b: LocationInput | null | undefined): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    normalizeCity(a.city).toLowerCase() === normalizeCity(b.city).toLowerCase() &&
    normalizeState(a.state) === normalizeState(b.state) &&
    (normalizeZip(a.zip) === normalizeZip(b.zip) || !normalizeZip(a.zip) || !normalizeZip(b.zip))
  );
}

export function nationalOnlineStores() {
  return NATIONAL_ONLINE.map((s) => ({ ...s }));
}

/** Rewrite a list's "best store" town when the household has moved to another known area. */
export function substituteStoreName(name: string, loc: ResolvedLocation): string {
  if (!name || !loc.areaId) return name;
  const table = STORE_TOWN[loc.areaId];
  if (!table) return name;
  for (const [chain, label] of Object.entries(table)) {
    if (name === label) return name;
    if (new RegExp(`^${chain}\\b`, "i").test(name) || name.toLowerCase().includes(chain.toLowerCase())) {
      // Only swap when the current label points at a different known town.
      if (name !== label && KNOWN_AREAS.some((a) => a.id !== loc.areaId && name.toLowerCase().includes(a.city.toLowerCase()))) {
        return label;
      }
    }
  }
  return name;
}

export function isPendingRequest(loc: ResolvedLocation): boolean {
  return loc.pending && !loc.knownArea;
}

export function stateName(code: string): string {
  const st = normalizeState(code);
  return STATE_NAMES[st] ?? st;
}

export function dealsFollowNote(householdId: string, loc: ResolvedLocation): string | null {
  const home = HOUSEHOLD_AREA[householdId];
  if (loc.knownArea && loc.areaId === home) return null;
  if (loc.knownArea) {
    return `In-store weekly-ad deals for ${loc.place} will show up after the next morning update. Online deals still apply.`;
  }
  return `In-store weekly-ad deals for this town will show up once local stores have been gathered. Online deals still apply.`;
}

export function applyLocationToPlanner<T>(
  planner: T & { climate?: { households?: Record<string, unknown> } },
  householdId: string,
  loc: ResolvedLocation,
): T {
  const households: Record<string, unknown> = { ...((planner.climate && planner.climate.households) || {}) };
  const src = loc.climateHousehold ? households[loc.climateHousehold] : undefined;
  if (src && loc.climateHousehold !== householdId) {
    const copied = typeof src === "object" && src ? { ...(src as Record<string, unknown>) } : src;
    if (copied && typeof copied === "object") {
      const wind = (copied as { wind?: Record<string, unknown> }).wind ?? {};
      (copied as { wind?: Record<string, unknown> }).wind = {
        ...wind,
        ...(loc.windAvgMph != null ? { default_avg_mph: loc.windAvgMph } : {}),
        ...(loc.windNote ? { note: loc.windNote } : {}),
      };
    }
    households[householdId] = copied;
  } else if (loc.windAvgMph != null || loc.windNote) {
    const cur = (households[householdId] && typeof households[householdId] === "object" ? { ...(households[householdId] as Record<string, unknown>) } : {}) as Record<string, unknown>;
    const wind = (cur.wind && typeof cur.wind === "object" ? { ...(cur.wind as Record<string, unknown>) } : {}) as Record<string, unknown>;
    if (loc.windAvgMph != null) wind.default_avg_mph = loc.windAvgMph;
    if (loc.windNote) wind.note = loc.windNote;
    cur.wind = wind;
    households[householdId] = cur;
  }
  return { ...planner, climate: { ...(planner.climate ?? {}), households } };
}

export { STATE_NAMES, KNOWN_AREAS, HOUSEHOLD_AREA };

