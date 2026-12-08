import { NextResponse } from "next/server";
import { featureResponse } from "@/lib/entitlements";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { listGroups } from "@/lib/leaderboard-groups";
import { memberFromRequest } from "@/lib/session";

/** GET /api/leaderboard  Plus or Premium. The caller's groups only, with no other household's stats. */
export async function GET(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const locked = await featureResponse(member.householdId, "leaderboard");
  if (locked) return locked;
  return NextResponse.json({ groups: await listGroups(member.householdId) }, { headers: { "cache-control": "private, no-store" } });
}
