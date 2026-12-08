import { TIER_HINT } from "@/lib/tier-labels";

/** One plain line explaining the buying tiers, shown once at the top of a tiered list. */
export function TierHint({ className = "" }: { className?: string }) {
  return (
    <p className={`mt-3 text-base text-[var(--ink-soft)] ${className}`} data-tier-hint>
      {TIER_HINT}
    </p>
  );
}
