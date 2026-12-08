import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { HOUSEHOLD_AREA, NATIONAL_ONLINE } from "@/lib/location-data";
import type { ResolvedLocation } from "@/lib/location";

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

export type StoresArea = {
  label: string;
  stores: NearbyStore[];
  online?: Array<{ name: string; url: string; note?: string }>;
  updated?: string;
  pendingNote?: string | null;
};

function sortStores(area: StoresFile["areas"][string]): NearbyStore[] {
  const detailed = (area.locations ?? []).slice().sort(
    (a, b) => (a.drive_min ?? a.drive_minutes ?? 999) - (b.drive_min ?? b.drive_minutes ?? 999) || (a.miles ?? 0) - (b.miles ?? 0),
  );
  return detailed.length ? detailed : area.stores;
}

export function storesFor(householdId: string, loc?: ResolvedLocation | null): StoresArea | null {
  const file = path.join(process.cwd(), "data", "shared", "stores.json");
  if (!existsSync(file)) return loc ? { label: loc.place, stores: [], online: NATIONAL_ONLINE.slice(), pendingNote: loc.storesPendingNote } : null;
  try {
    const data = JSON.parse(readFileSync(file, "utf8")) as StoresFile;
    const key = loc?.storesArea ?? HOUSEHOLD_AREA[householdId];
    const area = (key && data.areas?.[key]) || Object.values(data.areas ?? {}).find((a) => a.households?.includes(householdId));
    if (area && (!loc || loc.knownArea)) {
      return { ...area, stores: sortStores(area), updated: data.updated, pendingNote: loc?.storesPendingNote ?? null };
    }
    const online = (area?.online && area.online.length ? area.online : NATIONAL_ONLINE).slice();
    return {
      label: loc?.place || "New area",
      stores: [],
      online,
      updated: data.updated,
      pendingNote: loc?.storesPendingNote ?? "Local stores for this town are being gathered. Online stores are listed in the meantime.",
    };
  } catch {
    return loc ? { label: loc.place, stores: [], online: NATIONAL_ONLINE.slice(), pendingNote: loc.storesPendingNote } : null;
  }
}
