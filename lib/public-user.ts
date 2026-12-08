import { entitlementFor } from "@/lib/entitlements";
import type { Member } from "@/lib/session";

export async function publicUser(user: Member) {
  const ent = await entitlementFor(user.householdId);
  return {
    username: user.username,
    email: user.email,
    householdId: user.householdId,
    role: user.role,
    emailVerified: user.emailVerified,
    onboardingComplete: user.onboardingComplete,
    tier: ent.tier,
    plan: ent.plan,
  };
}
