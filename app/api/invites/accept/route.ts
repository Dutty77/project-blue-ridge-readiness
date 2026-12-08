import { NextResponse } from "next/server";
import { acceptInvite } from "@/lib/invites";
import { publicUser } from "@/lib/public-user";
import { memberFromRequest } from "@/lib/session";

export async function POST(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { token?: string };
  const result = await acceptInvite(member, body.token ?? "");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ user: await publicUser(result.user) });
}
