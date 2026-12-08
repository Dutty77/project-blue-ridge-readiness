import { NextResponse } from "next/server";
import { featureResponse } from "@/lib/entitlements";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { inviteHousehold } from "@/lib/leaderboard-groups";
import { memberFromRequest } from "@/lib/session";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const locked = await featureResponse(member.householdId, "leaderboard");
  if (locked) return locked;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const result = await inviteHousehold(member, id, body.email ?? "", request);
  if (!result.ok) return NextResponse.json({ error: result.error, upgrade: result.upgrade }, { status: result.status });
  return NextResponse.json({
    invite: { id: result.invite.id, email: result.invite.email },
    message: "The invite link was written to the server console in this preview.",
  });
}
