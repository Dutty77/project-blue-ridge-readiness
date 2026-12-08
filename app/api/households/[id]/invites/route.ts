import { NextResponse } from "next/server";
import { createInvite, listInvites } from "@/lib/invites";
import { featureResponse } from "@/lib/entitlements";
import { authorizeHousehold } from "@/lib/tenant";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "read");
  if (!access.ok) return access.response;
  const locked = await featureResponse(id, "invites");
  if (locked) return locked;
  return NextResponse.json({ invites: await listInvites(id) });
}

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
  const locked = await featureResponse(id, "invites");
  if (locked) return locked;
  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const result = await createInvite(access.member, body.email ?? "", request);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({
    invite: result.invite,
    message: "The invite link was written to the server console in this preview.",
  });
}
