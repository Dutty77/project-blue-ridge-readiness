import Stripe from "stripe";
import { getStore } from "@/lib/db";
import { isPremiumPlan, type PremiumPlanId } from "@/lib/pricing";

const API_VERSION = "2025-02-24.acacia" as const;

export function devBillingEnabled(): boolean {
  if (process.env.BILLING_DEV_TOGGLE === "0") return false;
  if (process.env.BILLING_DEV_TOGGLE === "1") return true;
  return process.env.NODE_ENV !== "production";
}

/** Test-mode Checkout only. Live secret keys are refused. Placeholders count as unset. */
export function stripeTestReady(): { ok: true; secret: string } | { ok: false; reason: string } {
  const secret = process.env.STRIPE_SECRET_KEY?.trim() ?? "";
  if (secret.startsWith("sk_live_")) {
    return { ok: false, reason: "Live Stripe keys are disabled in this preview. Use a test-mode secret key." };
  }
  if (!secret.startsWith("sk_test_") || secret.includes("placeholder")) {
    return { ok: false, reason: "Stripe test mode is not configured. Set STRIPE_SECRET_KEY to a test key and the price ids." };
  }
  for (const name of ["STRIPE_PRICE_MONTH", "STRIPE_PRICE_YEAR", "STRIPE_PRICE_LIFETIME"] as const) {
    const price = process.env[name]?.trim() ?? "";
    if (!price.startsWith("price_") || price.includes("placeholder")) {
      return { ok: false, reason: `Set ${name} to a Stripe test-mode price id.` };
    }
  }
  return { ok: true, secret };
}

function priceId(plan: PremiumPlanId): string {
  if (plan === "month") return process.env.STRIPE_PRICE_MONTH?.trim() ?? "";
  if (plan === "year") return process.env.STRIPE_PRICE_YEAR?.trim() ?? "";
  return process.env.STRIPE_PRICE_LIFETIME?.trim() ?? "";
}

function stripeClient(secret: string): Stripe {
  return new Stripe(secret, { apiVersion: API_VERSION });
}

export async function grantPlan(
  householdId: string,
  userId: number,
  plan: PremiumPlanId | "free",
  options?: { periodEnd?: number | null; customerId?: string | null; subscriptionId?: string | null },
) {
  const store = await getStore();
  const now = Date.now();
  if (plan === "free") {
    await store.run("DELETE FROM subscriptions WHERE household_id = ?", [householdId]);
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
      plan === "lifetime" ? null : options?.periodEnd ?? null,
      now,
    ],
  );
}

export async function createCheckoutSession(input: {
  plan: PremiumPlanId;
  householdId: string;
  userId: number;
  email: string;
  origin: string;
}): Promise<{ url: string } | { error: string; status: number }> {
  const ready = stripeTestReady();
  if (!ready.ok) return { error: ready.reason, status: 503 };
  const stripe = stripeClient(ready.secret);
  const mode = input.plan === "lifetime" ? "payment" : "subscription";
  const session = await stripe.checkout.sessions.create({
    mode,
    customer_email: input.email || undefined,
    client_reference_id: input.householdId,
    line_items: [{ price: priceId(input.plan), quantity: 1 }],
    success_url: `${input.origin}/upgrade?checkout=success`,
    cancel_url: `${input.origin}/upgrade?checkout=cancel`,
    metadata: {
      household_id: input.householdId,
      user_id: String(input.userId),
      plan: input.plan,
    },
  });
  if (!session.url) return { error: "Stripe did not return a Checkout URL.", status: 502 };
  return { url: session.url };
}

type LooseEvent = {
  type: string;
  data: { object: Record<string, unknown> };
};

export async function applyStripeEvent(event: LooseEvent | Stripe.Event): Promise<void> {
  const type = event.type;
  const object = event.data.object as Record<string, unknown>;
  if (type === "checkout.session.completed") {
    const metadata = (object.metadata ?? {}) as Record<string, string>;
    const householdId = metadata.household_id || String(object.client_reference_id ?? "");
    const userId = Number(metadata.user_id);
    const plan = metadata.plan;
    if (!householdId || !Number.isFinite(userId) || !isPremiumPlan(plan ?? "")) return;
    const customer = typeof object.customer === "string" ? object.customer : null;
    const subscription = typeof object.subscription === "string" ? object.subscription : null;
    let periodEnd: number | null = null;
    if (plan !== "lifetime" && subscription) {
      const ready = stripeTestReady();
      if (ready.ok) {
        const stripe = stripeClient(ready.secret);
        const sub = await stripe.subscriptions.retrieve(subscription);
        periodEnd = sub.current_period_end ? sub.current_period_end * 1000 : null;
      }
    }
    if (plan !== "lifetime" && periodEnd == null) {
      const days = plan === "year" ? 370 : 32;
      periodEnd = Date.now() + days * 24 * 60 * 60 * 1000;
    }
    await grantPlan(householdId, userId, plan as PremiumPlanId, {
      customerId: customer,
      subscriptionId: subscription,
      periodEnd,
    });
    return;
  }
  if (type === "customer.subscription.updated" || type === "customer.subscription.deleted") {
    const subscriptionId = String(object.id ?? "");
    const status = String(object.status ?? "");
    const periodEnd = object.current_period_end ? Number(object.current_period_end) * 1000 : null;
    const store = await getStore();
    if (type === "customer.subscription.deleted" || status === "canceled" || status === "unpaid" || status === "incomplete_expired") {
      await store.run(
        "UPDATE subscriptions SET status = 'canceled', current_period_end = ?, updated_at = ? WHERE stripe_subscription_id = ?",
        [periodEnd, Date.now(), subscriptionId],
      );
      return;
    }
    if (status === "active" || status === "trialing") {
      await store.run(
        "UPDATE subscriptions SET status = 'active', current_period_end = ?, updated_at = ? WHERE stripe_subscription_id = ?",
        [periodEnd, Date.now(), subscriptionId],
      );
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
