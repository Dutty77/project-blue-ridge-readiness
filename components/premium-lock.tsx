import Link from "next/link";
import { FEATURE_TIER, PLANS, tierLabel, type FeatureId } from "@/lib/pricing";

export function TierLock({
  title,
  householdId,
  feature,
  detail,
}: {
  title: string;
  householdId?: string;
  feature: FeatureId;
  detail?: string;
}) {
  const need = FEATURE_TIER[feature];
  const plan = PLANS.find((item) => item.id === need);
  return (
    <section className="paper-card mx-auto max-w-xl p-6">
      <p className="eyebrow">{tierLabel(need)}</p>
      <h2 className="font-display text-5xl text-[var(--green)]">{title}</h2>
      <p className="mt-3 text-lg leading-relaxed">
        {detail ?? `${title} is part of ${tierLabel(need)}.`}
      </p>
      {plan ? <p className="mt-3 text-lg">{plan.name} is {plan.priceLabel} a month.</p> : null}
      <Link className="print-btn mt-5 inline-block" href="/upgrade">
        See plans
      </Link>
      {householdId ? (
        <p className="mt-4 text-base">
          <Link href={`/h/${householdId}`}>Back to the household</Link>
        </p>
      ) : null}
    </section>
  );
}

/** Short note for a control that sits inside a page the account can already open. */
export function TierNote({ feature, title }: { feature: FeatureId; title?: string }) {
  const need = FEATURE_TIER[feature];
  return (
    <p className="no-print mt-3 text-lg">
      {title ? `${title} is part of ${tierLabel(need)}. ` : `${tierLabel(need)} unlocks this. `}
      <Link href="/upgrade">See plans</Link>
    </p>
  );
}
