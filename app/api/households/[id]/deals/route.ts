import { NextResponse } from "next/server";
import { memberFromRequest } from "@/lib/session";
import { listDeals } from "@/lib/deals";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  return NextResponse.json(await listDeals(id));
}
