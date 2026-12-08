import Stripe from "stripe";
import { getStore } from "@/lib/db";
import { isPaidTier, type PaidTier, type Tier } from "@/lib/pricing";

const API_VERSION = "2025-02-24.acacia" as const;
const MONTH_MS = 32 * 24 * 60 * 60 * 1000;

export function devBillingEnabled(): boolean {
  if (process.env.BILLING_DEV_TOGGLE === "0") return false;
  if (process.env.BILLING_DEV_TOGGLE === "1") return true;
  return process.env.NODE_ENV !== "production";
}

export type BillingInterval = "month" | "year";

const PRICE_ENV: Record<string, string> = {
  "basic:month": "STRIPE_PRICE_BASIC_MONTHLY",
  "plus:month": "STRIPE_PRICE_PLUS_MONTHLY",
  "plus:year": "STRIPE_PRICE_PLUS_YEARLY",
  "premium:month": "STRIPE_PRICE_PREMIUM_MONTHLY",
  "premium:year": "STRIPE_PRICE_PREMIUM_YEARLY",
};

/** Test-mode Checkout only. Live secret keys are refused. Placeholders count as unset. */
export function stripeTestReady(): { ok: true; secret: string } | { ok: false; reason: string } {
  const secret = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (secret.startsWith("sk_live_")) {
    return { ok: false, reason: "Live Stripe keys are disabled in this preview. Use a test-mode secret key." };
  }
  if (!secret.startsWith("sk_test_") || secret.includes("placeholder")) {
    return { ok: false, reason: "Stripe test mode is not configured. Set STRIPE_SECRET_KEY to a test key and the monthly and yearly price ids." };
  }
  for (const name of Object.values(PRICE_ENV)) {
    const price = process.env[name]?.trim() ?? "";
    if (!price.startsWith("price_") || price.includes("placeholder")) {
      return { ok: false, reason: `Set ${name} to a Stripe test-mode price id.` };
    }
  }
  return { ok: true, secret };
}

export function priceIdFor(plan: PaidTier, interval: BillingInterval = "month"): string {
  const key = plan === "basic" ? "basic:month" : `${plan}:${interval}`;
  return process.env[PRICE_ENV[key]]?.trim() ?? "";
}

export function tierForPriceId(priceId: string | null | undefined): PaidTier | null {
  const id = priceId?.trim() ?? "";
  if (!id) return null;
  const pairs: Array<[string, PaidTier]> = [
    ["basic:month", "basic"],
    ["plus:month", "plus"],
    ["plus:year", "plus"],
    ["premium:month", "premium"],
    ["premium:year", "premium"],
  ];
  for (const [key, tier] of pairs) {
    const configured = process.env[PRICE_ENV[key]]?.trim();
    if (configured && configured === id) return tier;
  }
  return null;
}

function stripeClient(secret: string): Stripe {
  return new Stripe(secret, { apiVersion: API_VERSION });
}

export async function grantPlan(
  householdId: string,
  userId: number,
  plan: PaidTier | "none",
  options?: { periodEnd?: number | null; customerId?: string | null; subscriptionId?: string | null },
) {
  const store = await getStore();
  const now = Date.now();
  if (plan === "none") {
    await store.run(
      "UPDATE subscriptions SET status = 'canceled', updated_at = ? WHERE household_id = ?",
      [now, householdId],
    );
    return;
  }
  await store.run(
    `INSERT INTO subscriptions (
       household_id, user_id, plan, status, stripe_customer_id, stripe_subscription_id, current_period_end, updated_at
     ) VALUES (?, ?, ?, 'active', ?, ?, ?, ?)
     ON CONFLICT(household_id) DO UPDATE SET
       user_id = excluded.user_id,
       plan = excluded.plan,
       status = 'active',
       stripe_customer_id = COALESCE(excluded.stripe_customer_id, subscriptions.stripe_customer_id),
       stripe_subscription_id = COALESCE(excluded.stripe_subscription_id, subscriptions.stripe_subscription_id),
       current_period_end = excluded.current_period_end,
       updated_at = excluded.updated_at`,
    [
      householdId,
      userId,
      plan,
      options?.customerId ?? null,
      options?.subscriptionId ?? null,
      options?.periodEnd ?? now + MONTH_MS,
      now,
    ],
  );
}

export async function createCheckoutSession(input: {
  plan: PaidTier;
  interval?: BillingInterval;
  householdId: string;
  userId: number;
  email: string;
  origin: string;
}): Promise<{ url: string } | { error: string; status: number }> {
  const interval: BillingInterval = input.plan === "basic" ? "month" : input.interval === "year" ? "year" : "month";
  const ready = stripeTestReady();
  if (!ready.ok) return { error: ready.reason, status: 503 };
  const stripe = stripeClient(ready.secret);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer_email: input.email || undefined,
    client_reference_id: input.householdId,
    line_items: [{ price: priceIdFor(input.plan, interval), quantity: 1 }],
    success_url: `${input.origin}/upgrade?checkout=success`,
    cancel_url: `${input.origin}/upgrade?checkout=cancel`,
    metadata: {
      household_id: input.householdId,
      user_id: String(input.userId),
      plan: input.plan,
    },
    subscription_data: {
      metadata: {
        household_id: input.householdId,
        user_id: String(input.userId),
        plan: input.plan,
      },
    },
  });
  if (!session.url) return { error: "Stripe did not return a Checkout URL.", status: 502 };
  return { url: session.url };
}

type LooseEvent = {
  type: string;
  data: { object: Record<string, unknown> };
};

function priceIdFrom(value: { id?: string } | string | undefined): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id ?? null;
}

function priceFromSubscription(object: Record<string, unknown>): string | null {
  const items = object.items as { data?: Array<{ price?: { id?: string } | string }> } | undefined;
  return priceIdFrom(items?.data?.[0]?.price);
}

function priceFromCheckout(object: Record<string, unknown>): string | null {
  const lines = object.line_items as { data?: Array<{ price?: { id?: string } | string }> } | undefined;
  return priceIdFrom(lines?.data?.[0]?.price);
}

function planFromObject(object: Record<string, unknown>): PaidTier | null {
  const fromPrice = tierForPriceId(priceFromSubscription(object));
  if (fromPrice) return fromPrice;
  const metadata = (object.metadata ?? {}) as Record<string, string>;
  return isPaidTier(metadata.plan ?? "") ? (metadata.plan as PaidTier) : null;
}

export async function applyStripeEvent(event: LooseEvent | Stripe.Event): Promise<void> {
  const type = event.type;
  const object = event.data.object as Record<string, unknown>;
  if (type === "checkout.session.completed") {
    const metadata = (object.metadata ?? {}) as Record<string, string>;
    const householdId = metadata.household_id || String(object.client_reference_id ?? "");
    const userId = Number(metadata.user_id);
    const price = priceFromCheckout(object);
    const plan = tierForPriceId(price) ?? (isPaidTier(metadata.plan ?? "") ? (metadata.plan as PaidTier) : null);
    if (!householdId || !Number.isFinite(userId) || !plan) return;
    const customer = typeof object.customer === "string" ? object.customer : null;
    const subscription = typeof object.subscription === "string" ? object.subscription : null;
    let periodEnd: number | null = null;
    const ready = stripeTestReady();
    if (!price && subscription && ready.ok) {
      try {
        const stripe = stripeClient(ready.secret);
        const sub = await stripe.subscriptions.retrieve(subscription);
        periodEnd = sub.current_period_end ? sub.current_period_end * 1000 : null;
      } catch {
        periodEnd = null;
      }
    }
    await grantPlan(householdId, userId, plan, {
      customerId: customer,
      subscriptionId: subscription,
      periodEnd: periodEnd ?? Date.now() + MONTH_MS,
    });
    return;
  }
  if (type === "customer.subscription.updated" || type === "customer.subscription.deleted") {
    const subscriptionId = String(object.id ?? "");
    if (!subscriptionId) return;
    const status = String(object.status ?? "");
    const periodEnd = object.current_period_end ? Number(object.current_period_end) * 1000 : null;
    const store = await getStore();
    const existing = await store.get(
      "SELECT household_id, user_id FROM subscriptions WHERE stripe_subscription_id = ?",
      [subscriptionId],
    );
    if (!existing) return;
    const ended = type === "customer.subscription.deleted" || status === "canceled" || status === "unpaid" || status === "incomplete_expired";
    if (ended) {
      await store.run(
        "UPDATE subscriptions SET status = 'canceled', plan = 'none', current_period_end = ?, updated_at = ? WHERE stripe_subscription_id = ?",
        [periodEnd, Date.now(), subscriptionId],
      );
      return;
    }
    if (status === "active" || status === "trialing") {
      const plan = planFromObject(object);
      if (plan) {
        await grantPlan(String(existing.household_id), Number(existing.user_id), plan, {
          periodEnd: periodEnd ?? Date.now() + MONTH_MS,
          subscriptionId,
        });
      } else {
        await store.run(
          "UPDATE subscriptions SET status = 'active', current_period_end = ?, updated_at = ? WHERE stripe_subscription_id = ?",
          [periodEnd, Date.now(), subscriptionId],
        );
      }
    }
  }
}

export function constructStripeEvent(raw: string, signature: string | null): Stripe.Event {
  const ready = stripeTestReady();
  if (!ready.ok) throw new Error(ready.reason);
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  if (!secret.startsWith("whsec_") || secret.includes("placeholder")) {
    throw new Error("STRIPE_WEBHOOK_SECRET is not a test webhook secret.");
  }
  if (!signature) throw new Error("Missing Stripe signature.");
  return stripeClient(ready.secret).webhooks.constructEvent(raw, signature, secret);
}

export type { Tier };
