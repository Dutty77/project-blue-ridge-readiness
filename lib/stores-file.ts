import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type NearbyStore = {
  name: string;
  kind: string;
  town: string;
  address?: string;
  drive_minutes?: number;
  weekly_ad_url?: string;
  site_url?: string;
  ad_day?: string;
  note?: string;
  // Added with the 45-minute locations list (all optional, so older entries still work).
  chain?: string;
  type?: string;
  store_number?: string;
  drive_min?: number;
  miles?: number;
  ring?: string;
  deal_focus?: string[];
  count_in_range?: number;
};

export type StoresFile = {
  updated?: string;
  areas: Record<string, { label: string; households: string[]; stores: NearbyStore[]; locations?: NearbyStore[]; online?: Array<{ name: string; url: string; note?: string }> }>;
};

export function storesFor(householdId: string) {
  const file = path.join(process.cwd(), "data", "shared", "stores.json");
  if (!existsSync(file)) return null;
  try {
    const data = JSON.parse(readFileSync(file, "utf8")) as StoresFile;
    for (const area of Object.values(data.areas ?? {})) {
      if (area.households?.includes(householdId)) {
        // Prefer the detailed 45-minute list (closest to farthest); fall back to the older short list.
        const detailed = (area.locations ?? []).slice().sort((a, b) => (a.drive_min ?? a.drive_minutes ?? 999) - (b.drive_min ?? b.drive_minutes ?? 999) || (a.miles ?? 0) - (b.miles ?? 0));
        return { ...area, stores: detailed.length ? detailed : area.stores, updated: data.updated };
      }
    }
  } catch {
    return null;
  }
  return null;
}
