import Link from "next/link";

export function PremiumLock({
  title,
  householdId,
  detail,
}: {
  title: string;
  householdId: string;
  detail?: string;
}) {
  return (
    <section className="paper-card mx-auto max-w-xl p-6">
      <p className="eyebrow">Premium</p>
      <h2 className="font-display text-5xl text-[var(--green)]">{title}</h2>
      <p className="mt-3 text-lg leading-relaxed">
        {detail ??
          "This is part of Premium. The free plan keeps the core food, health, and gear checklists, plus inventory and manual entry, for one household."}
      </p>
      <p className="mt-3 text-lg">Premium is $2.99 a month, $19.99 a year, or $39.99 once.</p>
      <Link className="print-btn mt-5 inline-block" href="/upgrade">
        See Premium
      </Link>
      <p className="mt-4 text-base">
        <Link href={`/h/${householdId}`}>Back to the household</Link>
      </p>
    </section>
  );
}
