/** Public prices and the feature map. No server imports, so pages can render them. */

export const TIER_RANK = { none: 0, basic: 1, plus: 2, premium: 3 } as const;

export type Tier = keyof typeof TIER_RANK;

export type PaidTier = Exclude<Tier, "none">;

export type BillingInterval = "month" | "year";

/** Yearly prices. Basic stays monthly. Plus saves about $12, Premium about $20 (roughly two months). */
export const YEARLY_PRICE = {
  plus: { priceLabel: "$59.99", cents: 5999, saveLabel: "Save about $12", note: "About 2 months free" },
  premium: { priceLabel: "$99.99", cents: 9999, saveLabel: "Save about $20", note: "About 2 months free" },
} as const;

export const PLANS = [
  {
    id: "basic" as const,
    name: "Basic",
    priceLabel: "$2.99",
    cadence: "per month",
    cents: 299,
    summary: "Browse every list and keep your own inventory.",
    includes: [
      "Checklists, categories, and guides",
      "Read-only previews of the planners",
      "Add and edit your own inventory items",
    ],
  },
  {
    id: "plus" as const,
    name: "Plus",
    priceLabel: "$5.99",
    cadence: "per month",
    cents: 599,
    summary: "Lists tailored to your household, plus printing and planners.",
    includes: [
      "Everything in Basic",
      "Household and location filters",
      "Deals and store Maps links",
      "Printable binder, PDF lists, and spreadsheets",
      "Power, seed bank, livestock, and hunting planners",
      "Private leaderboard groups",
    ],
  },
  {
    id: "premium" as const,
    name: "Premium",
    priceLabel: "$9.99",
    cadence: "per month",
    cents: 999,
    summary: "Macro food tracking, scanning, receipts, and family sign-in.",
    includes: [
      "Everything in Plus",
      "Food by macros, including Add food",
      "Barcode and photo scanning",
      "Receipt photos and the receipt checklist",
      "Invite family members to this household",
    ],
  },
];

export type PlanId = (typeof PLANS)[number]["id"];

/** Minimum tier that unlocks each feature. Higher tiers include everything below. */
export const FEATURE_TIER = {
  browse: "basic",
  inventory: "basic",
  "household-filter": "plus",
  maps: "plus",
  printing: "plus",
  binder: "plus",
  pdf: "plus",
  spreadsheet: "plus",
  deals: "plus",
  "power-planner": "plus",
  seeds: "plus",
  livestock: "plus",
  defense: "plus",
  leaderboard: "plus",
  macros: "premium",
  barcode: "premium",
  "photo-scan": "premium",
  receipts: "premium",
  invites: "premium",
} as const;

export type FeatureId = keyof typeof FEATURE_TIER;

export function isPaidTier(value: string): value is PaidTier {
  return value === "basic" || value === "plus" || value === "premium";
}

export function tierRank(tier: string | null | undefined): number {
  if (tier === "basic" || tier === "plus" || tier === "premium" || tier === "none") return TIER_RANK[tier];
  return 0;
}

export function tierLabel(tier: string | null | undefined): string {
  return PLANS.find((plan) => plan.id === tier)?.name ?? "a plan";
}

export function featureUnlocked(tier: string | null | undefined, feature: FeatureId): boolean {
  return tierRank(tier) >= tierRank(FEATURE_TIER[feature]);
}
