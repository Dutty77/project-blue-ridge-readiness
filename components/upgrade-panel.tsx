"use client";

import { useState } from "react";
import Link from "next/link";
import { PREMIUM_PLANS, type PremiumPlanId } from "@/lib/pricing";
import { Button } from "@/components/ui/button";

export function UpgradePanel({
  signedIn,
  tier,
  devToggle,
  stripeReady,
}: {
  signedIn: boolean;
  tier: "free" | "premium";
  devToggle: boolean;
  stripeReady: boolean;
}) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<string | null>(null);

  async function checkout(plan: PremiumPlanId) {
    setPending(plan);
    setMessage("");
    const response = await fetch("/api/billing/checkout", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    const body = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !body.url) {
      setMessage(body.error ?? "Checkout is not available.");
      setPending(null);
      return;
    }
    window.location.href = body.url;
  }

  async function devGrant(plan: PremiumPlanId | "free") {
    setPending(plan);
    setMessage("");
    const response = await fetch("/api/billing/dev-grant", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ plan }),
    });
    const body = (await response.json()) as { error?: string; entitlement?: { tier?: string } };
    if (!response.ok) {
      setMessage(body.error ?? "Could not change the local plan.");
      setPending(null);
      return;
    }
    window.location.reload();
  }

  return (
    <div className="mt-6 grid gap-4 md:grid-cols-3">
      <article className="paper-card p-5">
        <p className="eyebrow">Free</p>
        <h2 className="font-display text-5xl text-[var(--green)]">$0</h2>
        <p className="text-lg">Core checklists and inventory for one household.</p>
        {tier === "free" && signedIn ? <p className="mt-3 font-bold">This is your plan.</p> : null}
      </article>
      {PREMIUM_PLANS.map((plan) => (
        <article key={plan.id} className="paper-card p-5">
          <p className="eyebrow">Premium</p>
          <h2 className="font-display text-5xl text-[var(--green)]">{plan.priceLabel}</h2>
          <p className="text-lg">{plan.cadence}</p>
          <ul className="mt-3 list-disc pl-5 text-base">
            <li>Barcode scanning</li>
            <li>Power, defense, seed, and livestock planners</li>
            <li>Deals, receipt photos, print binder, spreadsheets</li>
          </ul>
          {signedIn ? (
            <Button type="button" className="mt-4 h-12 w-full" disabled={pending !== null || !stripeReady} onClick={() => void checkout(plan.id)}>
              {pending === plan.id ? "Opening…" : stripeReady ? `Choose ${plan.name}` : "Stripe test keys not set"}
            </Button>
          ) : (
            <Link className="print-btn mt-4 inline-block" href="/signup">
              Create an account
            </Link>
          )}
        </article>
      ))}
      {message ? <p className="md:col-span-3 text-lg font-bold text-[var(--copper-d)]">{message}</p> : null}
      {!stripeReady ? (
        <p className="md:col-span-3 text-lg">
          Checkout uses Stripe test mode only. Until STRIPE_SECRET_KEY and the test price ids are set, no charge can be started.
          {devToggle && signedIn ? " Use the local switch below to try Premium on this machine." : ""}
        </p>
      ) : null}
      {devToggle && signedIn ? (
        <div className="paper-card md:col-span-3 p-5">
          <p className="eyebrow">Local preview only</p>
          <h2 className="font-display text-4xl">Grant Premium without Stripe</h2>
          <p className="text-lg">This switch is off in a production server unless BILLING_DEV_TOGGLE=1. It does not talk to Stripe.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button type="button" onClick={() => void devGrant("lifetime")} disabled={pending !== null}>
              Grant lifetime Premium
            </Button>
            <Button type="button" variant="outline" onClick={() => void devGrant("free")} disabled={pending !== null}>
              Return to Free
            </Button>
          </div>
          <p className="mt-3 text-base">Current plan on this account: {tier === "premium" ? "Premium" : "Free"}.</p>
        </div>
      ) : null}
    </div>
  );
}
