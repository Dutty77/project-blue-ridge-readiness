/** Public prices. Kept free of server imports so the upgrade page can render them. */
export const PREMIUM_PLANS = [
  {
    id: "month" as const,
    name: "Monthly",
    priceLabel: "$2.99",
    cadence: "per month",
    cents: 299,
  },
  {
    id: "year" as const,
    name: "Yearly",
    priceLabel: "$19.99",
    cadence: "per year",
    cents: 1999,
  },
  {
    id: "lifetime" as const,
    name: "Lifetime",
    priceLabel: "$39.99",
    cadence: "one time",
    cents: 3999,
  },
];

export type PremiumPlanId = (typeof PREMIUM_PLANS)[number]["id"];

export function isPremiumPlan(value: string): value is PremiumPlanId {
  return value === "month" || value === "year" || value === "lifetime";
}
