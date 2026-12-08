import { NextResponse } from "next/server";
import { featureResponse } from "@/lib/entitlements";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { leaveGroup, readGroup, setDisplayName } from "@/lib/leaderboard-groups";
import { memberFromRequest } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

async function gate(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const locked = await featureResponse(member.householdId, "leaderboard");
  if (locked) return locked;
  return member;
}

export async function GET(request: Request, context: Ctx) {
  const member = await gate(request);
  if (member instanceof NextResponse) return member;
  const { id } = await context.params;
  const result = await readGroup(member, id);
  if (!result.ok) return NextResponse.json({ error: result.error, upgrade: result.upgrade }, { status: result.status });
  return NextResponse.json(result, { headers: { "cache-control": "private, no-store" } });
}

export async function PATCH(request: Request, context: Ctx) {
  const member = await gate(request);
  if (member instanceof NextResponse) return member;
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { displayName?: string };
  const result = await setDisplayName(member, id, body.displayName ?? "");
  if (!result.ok) return NextResponse.json({ error: result.error, upgrade: result.upgrade }, { status: result.status });
  return NextResponse.json(result);
}

/** Leave the group. */
export async function DELETE(request: Request, context: Ctx) {
  const member = await gate(request);
  if (member instanceof NextResponse) return member;
  const { id } = await context.params;
  const result = await leaveGroup(member, id);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ ok: true });
}
