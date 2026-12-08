import { NextResponse } from "next/server";
import { devBillingEnabled } from "@/lib/billing";
import { entitlementFor } from "@/lib/entitlements";
import { memberFromRequest } from "@/lib/session";
import { DEMO_HOUSEHOLD_ID } from "@/lib/tenant";

export async function GET(request: Request) {
  const member = await memberFromRequest(request);
  const householdId = member?.householdId ?? DEMO_HOUSEHOLD_ID;
  const ent = await entitlementFor(householdId);
  return NextResponse.json({
    tier: ent.tier,
    plan: ent.plan,
    features: ent.features,
    devToggle: devBillingEnabled(),
    signedIn: Boolean(member),
  });
}
