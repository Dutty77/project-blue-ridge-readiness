import { NextResponse } from "next/server";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { memberFromRequest } from "@/lib/session";
import { computeLeaderboard } from "@/lib/leaderboard";

/** GET /api/leaderboard  Any signed-in member. Percentages, points and badges only. */
export async function GET(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const data = await computeLeaderboard();
  const visible = new Set([member.householdId, "demo"]);
  return NextResponse.json(
    {
      ...data,
      winnerId: data.winnerId && visible.has(data.winnerId) ? data.winnerId : null,
      standings: data.standings.filter((row) => visible.has(row.id)),
      you: member.householdId,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
