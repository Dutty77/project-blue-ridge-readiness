import { NextResponse } from "next/server";
import { devBillingEnabled, grantPlan } from "@/lib/billing";
import { entitlementFor } from "@/lib/entitlements";
import { isPaidTier } from "@/lib/pricing";
import { publicUser } from "@/lib/public-user";
import { memberFromRequest } from "@/lib/session";

/** Local preview switch. Refused when BILLING_DEV_TOGGLE=0 or when NODE_ENV is production and the toggle is unset. */
export async function POST(request: Request) {
  if (!devBillingEnabled()) {
    return NextResponse.json({ error: "The local plan switch is off." }, { status: 404 });
  }
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { plan?: string };
  const plan = body.plan === "none" || (body.plan && isPaidTier(body.plan)) ? body.plan : "basic";
  await grantPlan(member.householdId, member.id, plan, {
    periodEnd: plan === "none" ? null : Date.now() + 32 * 24 * 60 * 60 * 1000,
  });
  return NextResponse.json({ user: await publicUser(member), entitlement: await entitlementFor(member.householdId) });
}
