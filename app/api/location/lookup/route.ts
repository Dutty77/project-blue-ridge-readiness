import { NextResponse } from "next/server";
import { normalizeZip } from "@/lib/location";
import { lookupCityState, lookupZip } from "@/lib/location-lookup";
import { memberFromRequest } from "@/lib/session";

/** Optional city/ZIP lookup (zippopotam.us, 2s timeout). Never used on first page paint. No API key. */
export async function GET(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const url = new URL(request.url);
  const zip = normalizeZip(url.searchParams.get("zip"));
  const city = url.searchParams.get("city") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const found = zip ? await lookupZip(zip) : await lookupCityState({ city, state });
  if (!found) return NextResponse.json({ found: false });
  return NextResponse.json({ found: true, ...found });
}
