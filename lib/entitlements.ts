import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { isPremiumPlan, type PremiumPlanId } from "@/lib/pricing";

/**
 * Single entitlement check for the public app.
 * Feature pages and limit checks should call this module rather than reading the subscriptions table themselves.
 */

export const FREE_LIMITS = {
  customAdditions: 40,
  photos: 8,
  households: 1,
} as const;

export const PREMIUM_FEATURES = [
  "barcode",
  "power-planner",
  "defense",
  "seeds",
  "livestock",
  "binder",
  "spreadsheet",
  "deals",
  "receipts",
] as const;

export type PremiumFeature = (typeof PREMIUM_FEATURES)[number];

export type Tier = "free" | "premium";

export type Entitlement = {
  tier: Tier;
  plan: PremiumPlanId | null;
  features: Record<PremiumFeature, boolean>;
  limits: { customAdditions: number; photos: number; households: number };
  currentPeriodEnd: number | null;
};

function featureMap(on: boolean): Record<PremiumFeature, boolean> {
  return {
    barcode: on,
    "power-planner": on,
    defense: on,
    seeds: on,
    livestock: on,
    binder: on,
    spreadsheet: on,
    deals: on,
    receipts: on,
  };
}

export async function entitlementFor(householdId: string): Promise<Entitlement> {
  const store = await getStore();
  const row = await store.get(
    "SELECT plan, status, current_period_end FROM subscriptions WHERE household_id = ?",
    [householdId],
  );
  const plan = row && isPremiumPlan(String(row.plan)) ? (String(row.plan) as PremiumPlanId) : null;
  const status = row ? String(row.status) : "";
  const periodEnd = row?.current_period_end == null ? null : Number(row.current_period_end);
  const periodOk = plan === "lifetime" || periodEnd == null || periodEnd > Date.now();
  const premium = status === "active" && plan !== null && periodOk;
  return {
    tier: premium ? "premium" : "free",
    plan: premium ? plan : null,
    features: featureMap(premium),
    limits: premium
      ? { customAdditions: Number.POSITIVE_INFINITY, photos: Number.POSITIVE_INFINITY, households: 1 }
      : { ...FREE_LIMITS },
    currentPeriodEnd: premium ? periodEnd : null,
  };
}

export async function hasFeature(householdId: string, feature: PremiumFeature): Promise<boolean> {
  const ent = await entitlementFor(householdId);
  return ent.features[feature];
}

export async function featureResponse(householdId: string, feature: PremiumFeature): Promise<NextResponse | null> {
  if (await hasFeature(householdId, feature)) return null;
  return NextResponse.json(
    { error: "This is a Premium feature.", feature, upgrade: "/upgrade" },
    { status: 403 },
  );
}

export async function limitResponse(
  householdId: string,
  kind: "additions" | "photos",
): Promise<NextResponse | null> {
  const ent = await entitlementFor(householdId);
  if (ent.tier === "premium") return null;
  const store = await getStore();
  if (kind === "additions") {
    const added = await store.get("SELECT COUNT(*) AS n FROM additions WHERE household_id = ?", [householdId]);
    const typed = await store.get(
      "SELECT COUNT(*) AS n FROM pantry_items WHERE household_id = ? AND source != 'scan'",
      [householdId],
    );
    if (Number(added?.n ?? 0) + Number(typed?.n ?? 0) >= ent.limits.customAdditions) {
      return NextResponse.json(
        {
          error: `The free plan includes ${FREE_LIMITS.customAdditions} added items. Upgrade to Premium for more.`,
          upgrade: "/upgrade",
        },
        { status: 403 },
      );
    }
  }
  if (kind === "photos") {
    const row = await store.get("SELECT COUNT(*) AS n FROM photos WHERE household_id = ?", [householdId]);
    if (Number(row?.n ?? 0) >= ent.limits.photos) {
      return NextResponse.json(
        {
          error: `The free plan includes ${FREE_LIMITS.photos} photos. Upgrade to Premium for more.`,
          upgrade: "/upgrade",
        },
        { status: 403 },
      );
    }
  }
  return null;
}
