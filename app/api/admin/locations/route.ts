import { NextResponse } from "next/server";
import { ownerOrDeny } from "@/lib/admin";
import { householdLocation } from "@/lib/location-server";

/**
 * GET /api/admin/locations
 * The owner sees only their own household's saved location.
 */
export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const requested = new URL(request.url).searchParams.get("household");
  if (requested && requested !== owner.householdId) {
    return NextResponse.json({ error: "That household belongs to another account." }, { status: 403 });
  }
  const loc = await householdLocation(owner.householdId);
  return NextResponse.json({
    locations: [
      {
        household_id: owner.householdId,
        place: loc.place,
        city: loc.city,
        state: loc.state,
        zip: loc.zip,
        area_id: loc.areaId,
        known_area: loc.knownArea,
        stores_area: loc.storesArea,
        pending: loc.pending,
        maps_query: loc.mapsQuery,
        changed: loc.previous !== null,
      },
    ],
  });
}
