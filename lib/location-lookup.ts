import { normalizeCity, normalizeState, normalizeZip, type LocationInput } from "./location";

export type LookupResult = {
  city: string;
  state: string;
  zip: string;
  place: string;
} | null;

type Zippo = {
  "post code"?: string;
  places?: Array<{ "place name"?: string; "state abbreviation"?: string }>;
};

export function parseZippopotam(data: unknown, zipHint = ""): LookupResult {
  if (!data || typeof data !== "object") return null;
  const body = data as Zippo;
  const place = body.places?.[0];
  if (!place) return null;
  const city = normalizeCity(place["place name"] ?? "");
  const state = normalizeState(place["state abbreviation"] ?? "");
  const zip = normalizeZip(body["post code"] ?? zipHint);
  if (!city && !state) return null;
  const bits = [city, state, zip].filter(Boolean);
  return { city, state, zip, place: bits.join(", ").replace(/, (\d{5})$/, " $1") };
}

export async function lookupZip(zip: string, timeoutMs = 2000): Promise<LookupResult> {
  const z = normalizeZip(zip);
  if (!z) return null;
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api.zippopotam.us/us/${z}`, {
      signal: ac.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    return parseZippopotam(await res.json(), z);
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export async function lookupCityState(input: LocationInput, timeoutMs = 2000): Promise<LookupResult> {
  const city = normalizeCity(input.city).toLowerCase();
  const state = normalizeState(input.state).toLowerCase();
  if (!city || !state) return null;
  const path = `${state}/${encodeURIComponent(city)}`;
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(`https://api.zippopotam.us/us/${path}`, {
      signal: ac.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) return null;
    return parseZippopotam(await res.json());
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
