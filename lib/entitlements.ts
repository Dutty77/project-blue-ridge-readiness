import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import {
  FEATURE_TIER,
  featureUnlocked,
  isPaidTier,
  tierLabel,
  type FeatureId,
  type PaidTier,
  type Tier,
} from "@/lib/pricing";

/**
 * One entitlement check. Features name the minimum tier in lib/pricing.ts.
 * A household with no active subscription is "none" and cannot use the app.
 */

export type Entitlement = {
  tier: Tier;
  plan: PaidTier | null;
  features: Record<FeatureId, boolean>;
  currentPeriodEnd: number | null;
};

function featureMap(tier: Tier): Record<FeatureId, boolean> {
  const out = {} as Record<FeatureId, boolean>;
  for (const feature of Object.keys(FEATURE_TIER) as FeatureId[]) {
    out[feature] = featureUnlocked(tier, feature);
  }
  return out;
}

export async function entitlementFor(householdId: string): Promise<Entitlement> {
  if (householdId === "demo") {
    return { tier: "premium", plan: "premium", features: featureMap("premium"), currentPeriodEnd: null };
  }
  const store = await getStore();
  const row = await store.get(
    "SELECT plan, status, current_period_end FROM subscriptions WHERE household_id = ?",
    [householdId],
  );
  const plan = row && isPaidTier(String(row.plan)) ? (String(row.plan) as PaidTier) : null;
  const status = row ? String(row.status) : "";
  const periodEnd = row?.current_period_end == null ? null : Number(row.current_period_end);
  const periodOk = periodEnd == null || periodEnd > Date.now();
  const active = status === "active" && plan !== null && periodOk;
  const tier: Tier = active && plan ? plan : "none";
  return {
    tier,
    plan: active ? plan : null,
    features: featureMap(tier),
    currentPeriodEnd: active ? periodEnd : null,
  };
}

export async function hasFeature(householdId: string, feature: FeatureId): Promise<boolean> {
  const ent = await entitlementFor(householdId);
  return ent.features[feature];
}

export async function featureResponse(householdId: string, feature: FeatureId): Promise<NextResponse | null> {
  if (await hasFeature(householdId, feature)) return null;
  const need = FEATURE_TIER[feature];
  return NextResponse.json(
    {
      error: `${tierLabel(need)} unlocks this.`,
      feature,
      tier: need,
      upgrade: "/upgrade",
    },
    { status: 403 },
  );
}

export { FEATURE_TIER, type FeatureId, type Tier, type PaidTier };
