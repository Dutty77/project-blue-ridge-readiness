import { NextResponse } from "next/server";
import { featureResponse } from "@/lib/entitlements";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { createGroup, listGroups } from "@/lib/leaderboard-groups";
import { memberFromRequest } from "@/lib/session";

async function gate(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const locked = await featureResponse(member.householdId, "leaderboard");
  if (locked) return locked;
  return member;
}

export async function GET(request: Request) {
  const member = await gate(request);
  if (member instanceof NextResponse) return member;
  return NextResponse.json({ groups: await listGroups(member.householdId) }, { headers: { "cache-control": "private, no-store" } });
}

export async function POST(request: Request) {
  const member = await gate(request);
  if (member instanceof NextResponse) return member;
  const body = (await request.json().catch(() => ({}))) as { name?: string; displayName?: string };
  const result = await createGroup(member, body.name ?? "", body.displayName);
  if (!result.ok) return NextResponse.json({ error: result.error, upgrade: result.upgrade }, { status: result.status });
  return NextResponse.json(result);
}
