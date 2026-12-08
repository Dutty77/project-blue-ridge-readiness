import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/accounts";
import { createCheckoutSession } from "@/lib/billing";
import { isPremiumPlan } from "@/lib/pricing";
import { memberFromRequest } from "@/lib/session";

export async function POST(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { plan?: string };
  if (!body.plan || !isPremiumPlan(body.plan)) {
    return NextResponse.json({ error: "Choose monthly, yearly, or lifetime." }, { status: 400 });
  }
  const result = await createCheckoutSession({
    plan: body.plan,
    householdId: member.householdId,
    userId: member.id,
    email: member.email,
    origin: appOrigin(request),
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ url: result.url });
}
