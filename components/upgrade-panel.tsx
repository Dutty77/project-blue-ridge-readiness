"use client";

import { useState } from "react";
import Link from "next/link";
import { PLANS, YEARLY_PRICE, tierLabel, tierRank, type BillingInterval, type PaidTier, type Tier } from "@/lib/pricing";
import { Button } from "@/components/ui/button";

export function UpgradePanel({
  signedIn,
  tier,
  devToggle,
  stripeReady,
}: {
  signedIn: boolean;
  tier: Tier;
  devToggle: boolean;
  stripeReady: boolean;
}) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [interval, setInterval] = useState<BillingInterval>("month");

  async function checkout(plan: PaidTier) {
    setPending(plan);
    setMessage("");
    const response = await fetch("/api/billing/checkout", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ plan, interval: plan === "basic" ? "month" : interval }),
    });
    const body = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !body.url) {
      setMessage(body.error ?? "Checkout is not available.");
      setPending(null);
      return;
    }
    window.location.href = body.url;
  }

  async function devGrant(plan: PaidTier | "none") {
    setPending(plan);
    setMessage("");
    const response = await fetch("/api/billing/dev-grant", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage(body.error ?? "Could not change the local plan.");
      setPending(null);
      return;
    }
    window.location.reload();
  }

  function actionLabel(plan: PaidTier): string {
    if (tier === plan && (interval === "month" || plan === "basic")) return "Current plan";
    if (tier === plan && interval === "year") return `Switch ${tierLabel(plan)} to yearly`;
    if (!signedIn) return "Create an account";
    if (tierRank(tier) === 0) return `Choose ${tierLabel(plan)}`;
    return tierRank(plan) > tierRank(tier) ? `Upgrade to ${tierLabel(plan)}` : `Downgrade to ${tierLabel(plan)}`;
  }

  return (
    <div>
      <div className="mt-6 flex gap-2" role="group" aria-label="Billing period">
        <Button type="button" variant={interval === "month" ? "default" : "outline"} onClick={() => setInterval("month")}>
          Monthly
        </Button>
        <Button type="button" variant={interval === "year" ? "default" : "outline"} onClick={() => setInterval("year")}>
          Yearly
        </Button>
      </div>
      <p className="mt-2 text-base">Plus yearly saves about $12. Premium yearly saves about $20. That is about two months free. Basic stays $2.99 a month.</p>
      <div className="mt-6 grid gap-4 md:grid-cols-3">
        {PLANS.map((plan) => {
          const yearly = interval === "year" && plan.id !== "basic" ? YEARLY_PRICE[plan.id] : null;
          return (
          <article key={plan.id} className="paper-card p-5">
            <p className="eyebrow">{plan.name}</p>
            <h2 className="font-display text-5xl text-[var(--green)]">{yearly ? yearly.priceLabel : plan.priceLabel}</h2>
            <p className="text-lg">{yearly ? "per year" : plan.id === "basic" && interval === "year" ? "per month (monthly only)" : plan.cadence}</p>
            {yearly ? <p className="mt-1 font-bold">{yearly.saveLabel}. {yearly.note}.</p> : null}
            <p className="mt-2 text-base">{plan.summary}</p>
            <ul className="mt-3 list-disc pl-5 text-base">
              {plan.includes.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {tier === plan.id ? <p className="mt-3 font-bold">This is your plan.</p> : null}
            {signedIn ? (
              <Button
                type="button"
                className="mt-4 h-12 w-full"
                variant={tier === plan.id ? "outline" : "default"}
                disabled={pending !== null || (tier === plan.id && (interval === "month" || plan.id === "basic")) || !stripeReady}
                onClick={() => void checkout(plan.id)}
              >
                {pending === plan.id ? "Opening…" : stripeReady ? actionLabel(plan.id) : "Stripe test keys not set"}
              </Button>
            ) : (
              <Link className="print-btn mt-4 inline-block" href="/signup">
                Create an account
              </Link>
            )}
          </article>
          );
        })}
      </div>
      {message ? <p className="mt-4 text-lg font-bold text-[var(--copper-d)]">{message}</p> : null}
      <p className="mt-4 text-lg">
        There is no free plan and no free trial. Plus and Premium can be paid yearly. Checkout uses Stripe test mode only.
        {devToggle && signedIn ? " The switches below change the plan on this machine without Stripe." : ""}
      </p>
      {devToggle && signedIn ? (
        <div className="paper-card mt-4 p-5">
          <p className="eyebrow">Local preview only</p>
          <h2 className="font-display text-4xl">Grant a plan without Stripe</h2>
          <p className="text-lg">This switch is off in a production server unless BILLING_DEV_TOGGLE=1. It does not talk to Stripe.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {PLANS.map((plan) => (
              <Button key={plan.id} type="button" variant={tier === plan.id ? "outline" : "default"} disabled={pending !== null} onClick={() => void devGrant(plan.id)}>
                Grant {plan.name}
              </Button>
            ))}
            <Button type="button" variant="outline" disabled={pending !== null} onClick={() => void devGrant("none")}>
              Clear plan
            </Button>
          </div>
          <p className="mt-3 text-base">Current plan on this account: {tier === "none" ? "None" : tierLabel(tier)}.</p>
        </div>
      ) : null}
    </div>
  );
}
