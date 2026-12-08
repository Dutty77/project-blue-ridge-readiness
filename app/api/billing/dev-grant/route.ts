import { NextResponse } from "next/server";
import { devBillingEnabled, grantPlan } from "@/lib/billing";
import { entitlementFor } from "@/lib/entitlements";
import { isPremiumPlan } from "@/lib/pricing";
import { publicUser } from "@/lib/public-user";
import { memberFromRequest } from "@/lib/session";

/** Local preview switch. Refused when BILLING_DEV_TOGGLE=0 or when NODE_ENV is production and the toggle is unset. */
export async function POST(request: Request) {
  if (!devBillingEnabled()) {
    return NextResponse.json({ error: "The local Premium switch is off." }, { status: 404 });
  }
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { plan?: string };
  const plan = body.plan === "free" || (body.plan && isPremiumPlan(body.plan)) ? body.plan : "lifetime";
  if (plan === "free") {
    await grantPlan(member.householdId, member.id, "free");
  } else if (plan === "lifetime") {
    await grantPlan(member.householdId, member.id, "lifetime");
  } else {
    const days = plan === "year" ? 370 : 32;
    await grantPlan(member.householdId, member.id, plan, { periodEnd: Date.now() + days * 24 * 60 * 60 * 1000 });
  }
  return NextResponse.json({ user: await publicUser(member), entitlement: await entitlementFor(member.householdId) });
}
