import { NextResponse } from "next/server";
import { appOrigin } from "@/lib/accounts";
import { createCheckoutSession } from "@/lib/billing";
import { isPaidTier } from "@/lib/pricing";
import { memberFromRequest } from "@/lib/session";

export async function POST(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { plan?: string; interval?: string };
  if (!body.plan || !isPaidTier(body.plan)) {
    return NextResponse.json({ error: "Choose Basic, Plus, or Premium." }, { status: 400 });
  }
  const interval = body.interval === "year" ? "year" : "month";
  if (body.plan === "basic" && interval === "year") {
    return NextResponse.json({ error: "Basic is billed monthly." }, { status: 400 });
  }
  const result = await createCheckoutSession({
    plan: body.plan,
    interval,
    householdId: member.householdId,
    userId: member.id,
    email: member.email,
    origin: appOrigin(request),
  });
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ url: result.url });
}
