import { NextResponse } from "next/server";
import { featureResponse } from "@/lib/entitlements";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { joinByCode, joinByToken } from "@/lib/leaderboard-groups";
import { memberFromRequest } from "@/lib/session";

export async function POST(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const locked = await featureResponse(member.householdId, "leaderboard");
  if (locked) return locked;
  const body = (await request.json().catch(() => ({}))) as { code?: string; token?: string; displayName?: string };
  const result = body.token
    ? await joinByToken(member, body.token, body.displayName)
    : await joinByCode(member, body.code ?? "", body.displayName);
  if (!result.ok) return NextResponse.json({ error: result.error, upgrade: result.upgrade }, { status: result.status });
  return NextResponse.json(result);
}
