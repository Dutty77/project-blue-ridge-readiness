export type PriceStatus = "verified" | "listed" | "estimate";

export function money(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "Price not listed";
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

const STATUS_KEY: Record<string, string> = {
  V: "verified",
  L: "listed",
  E: "estimate",
  verified: "verified",
  listed: "listed",
  estimate: "estimate",
};

export function statusKey(status: string): string {
  return STATUS_KEY[status] ?? status;
}

export function statusLabel(
  status: string,
  codes?: Record<string, string>,
): { short: string; detail: string } {
  const key = statusKey(status);
  const short =
    key === "verified"
      ? "Verified"
      : key === "listed"
        ? "Listed"
        : key === "estimate"
          ? "Estimate"
          : key === "sale"
            ? "Sale"
            : key === "not_priced"
              ? "Not priced"
              : status;
  return { short, detail: codes?.[key] ?? short };
}

export function percent(have: number, target: number): number {
  if (target <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((have / target) * 100)));
}

/** Data notes sometimes name raw fields; say them in plain words, and fix sentence starts and field names. */
export function plainNote(note: unknown): string {
  if (typeof note !== "string") return "";
  const text = note
    .replace(/\best_food_total, kcal and weeks_at_50 are\b/g, "The food cost, calories and weeks of budget are")
    .replace(/\best_food_total\b/g, "the food cost")
    .replace(/\bweeks_at_50\b/g, "weeks at $50 a week")
    .replace(/\bkcal\b/g, "calories")
    .replace(/\s*\(Page range for a comfortable year: \$([\d,]+)-\$([\d,]+)\)\.?/g, ". The page gives a range of $$$1 to $$$2 for a comfortable year.")
    .replace(/ \(see price_status unverified\)/g, "")
    .replace(/\bPet food is conditional on the pets answers\b/g, "Pet food depends on your answers about pets")
    .replace(/;\s+dog food is separate\b/g, ". Dog food is separate")
    .replace(/\breused verified or listed price\b/g, "verified or listed price");
  return text.replace(/(^|[.!?]\s+|:\s+)([a-z])/g, (_m, lead: string, ch: string) => lead + ch.toUpperCase());
}
