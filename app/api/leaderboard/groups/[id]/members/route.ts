import { NextResponse } from "next/server";
import { featureResponse } from "@/lib/entitlements";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { removeMember } from "@/lib/leaderboard-groups";
import { memberFromRequest } from "@/lib/session";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const locked = await featureResponse(member.householdId, "leaderboard");
  if (locked) return locked;
  const { id } = await context.params;
  const householdId = new URL(request.url).searchParams.get("household") ?? "";
  const result = await removeMember(member, id, householdId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
