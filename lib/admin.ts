import { NextResponse } from "next/server";
import { memberFromRequest, type Member } from "@/lib/session";

/**
 * Owner tools cover the signed-in owner's own household only.
 * HELP_ADMIN_TOKEN and DEALS_ADMIN_TOKEN used to open every household for the
 * single-family back office. Those bearer tokens are not accepted here.
 */
export async function requireOwner(
  request: Request,
): Promise<{ ok: true; member: Member } | { ok: false; response: NextResponse }> {
  const member = await memberFromRequest(request);
  if (!member || member.role !== "owner") {
    return {
      ok: false,
      response: NextResponse.json({ error: "Owner access required." }, { status: 401 }),
    };
  }
  return { ok: true, member };
}

export function ownsHousehold(member: Member, householdId: string | null | undefined): boolean {
  return Boolean(householdId) && householdId === member.householdId;
}

export async function ownerOrDeny(request: Request): Promise<Member | NextResponse> {
  const gate = await requireOwner(request);
  if (!gate.ok) return gate.response;
  return gate.member;
}

export function foreignHousehold(member: Member, householdId: string | null | undefined): NextResponse | null {
  if (!householdId) return NextResponse.json({ error: "household is required." }, { status: 400 });
  if (!ownsHousehold(member, householdId)) {
    return NextResponse.json({ error: "That household belongs to another account." }, { status: 403 });
  }
  return null;
}
