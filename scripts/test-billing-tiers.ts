import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Stripe from "stripe";

const dir = mkdtempSync(path.join(tmpdir(), "blue-ridge-billing-"));
process.env.TURSO_DATABASE_URL = `file:${path.join(dir, "test.db")}`;
delete process.env.TURSO_AUTH_TOKEN;
process.env.STRIPE_SECRET_KEY = "sk_test_preview_not_a_live_key";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_preview_test_secret";
process.env.STRIPE_PRICE_BASIC_MONTHLY = "price_basic_monthly";
process.env.STRIPE_PRICE_PLUS_MONTHLY = "price_plus_monthly";
process.env.STRIPE_PRICE_PLUS_YEARLY = "price_plus_yearly";
process.env.STRIPE_PRICE_PREMIUM_MONTHLY = "price_premium_monthly";
process.env.STRIPE_PRICE_PREMIUM_YEARLY = "price_premium_yearly";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const { signUpWithPassword, devMailbox } = await import("../lib/accounts.ts");
const { entitlementFor, hasFeature } = await import("../lib/entitlements.ts");
const webhook = await import("../app/api/billing/webhook/route.ts");
const notesRoute = await import("../app/api/households/[id]/notes/route.ts");
const dealsRoute = await import("../app/api/households/[id]/deals/route.ts");
const csvRoute = await import("../app/api/households/[id]/inventory.csv/route.ts");
const pantryRoute = await import("../app/api/households/[id]/pantry/route.ts");
const invitesRoute = await import("../app/api/households/[id]/invites/route.ts");
const acceptRoute = await import("../app/api/invites/accept/route.ts");

const PRICES = [
  ["price_basic_monthly", "basic"],
  ["price_plus_monthly", "plus"],
  ["price_plus_yearly", "plus"],
  ["price_premium_monthly", "premium"],
  ["price_premium_yearly", "premium"],
] as const;

function cookie(sessionId: string, url: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("cookie", `drp_session=${sessionId}`);
  return new Request(url, { ...init, headers });
}

async function postSigned(event: Record<string, unknown>) {
  const payload = JSON.stringify(event);
  const signature = stripe.webhooks.generateTestHeaderString({
    payload,
    secret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  });
  const response = await webhook.POST(
    new Request("http://localhost/api/billing/webhook", {
      method: "POST",
      headers: { "stripe-signature": signature, "content-type": "application/json" },
      body: payload,
    }),
  );
  assert.equal(response.status, 200, await response.text());
}

function checkoutEvent(priceId: string, householdId: string, userId: number, subscriptionId: string) {
  return {
    id: `evt_checkout_${priceId}`,
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: `cs_${priceId}`,
        metadata: { household_id: householdId, user_id: String(userId) },
        subscription: subscriptionId,
        line_items: { data: [{ price: { id: priceId } }] },
      },
    },
  };
}

function subscriptionEvent(type: string, subscriptionId: string, priceId: string | null, status: string) {
  return {
    id: `evt_${type}_${priceId ?? "cancel"}_${subscriptionId}`,
    object: "event",
    type,
    data: {
      object: {
        id: subscriptionId,
        status,
        current_period_end: Math.floor(Date.now() / 1000) + 30 * 24 * 3600,
        items: priceId ? { data: [{ price: { id: priceId } }] } : { data: [] },
      },
    },
  };
}

const password = "test-password-1";
const owner = await signUpWithPassword("plans@example.com", password);
assert.equal(owner.ok, true);
if (!owner.ok) throw new Error("signup failed");
const house = owner.user.householdId;
const userId = owner.user.id;
const sub = "sub_plans";

const locked = await notesRoute.GET(cookie(owner.sessionId, `http://localhost/api/households/${house}/notes`), {
  params: Promise.resolve({ id: house }),
});
assert.equal(locked.status, 402);

for (const [priceId, tier] of PRICES) {
  await postSigned(checkoutEvent(priceId, house, userId, sub));
  const ent = await entitlementFor(house);
  assert.equal(ent.tier, tier, priceId);
  assert.equal(ent.features.browse, true);
  assert.equal(ent.features.spreadsheet, tier !== "basic");
  assert.equal(ent.features.macros, tier === "premium");
}

await postSigned(subscriptionEvent("customer.subscription.updated", sub, "price_basic_monthly", "active"));
assert.equal((await entitlementFor(house)).tier, "basic");
const basicCsv = await csvRoute.GET(cookie(owner.sessionId, `http://localhost/api/households/${house}/inventory.csv`), {
  params: Promise.resolve({ id: house }),
});
assert.equal(basicCsv.status, 403);
assert.match(await basicCsv.text(), /Plus/);
const basicNotes = await notesRoute.GET(cookie(owner.sessionId, `http://localhost/api/households/${house}/notes`), {
  params: Promise.resolve({ id: house }),
});
assert.equal(basicNotes.status, 200);
const basicPantry = await pantryRoute.GET(cookie(owner.sessionId, `http://localhost/api/households/${house}/pantry`), {
  params: Promise.resolve({ id: house }),
});
assert.equal(basicPantry.status, 403);
assert.match(JSON.stringify(await basicPantry.json()), /Premium/);

await postSigned(subscriptionEvent("customer.subscription.updated", sub, "price_plus_yearly", "active"));
assert.equal((await entitlementFor(house)).tier, "plus");
assert.equal(await hasFeature(house, "deals"), true);
assert.equal(await hasFeature(house, "binder"), true);
assert.equal(await hasFeature(house, "macros"), false);
const plusDeals = await dealsRoute.GET(cookie(owner.sessionId, `http://localhost/api/households/${house}/deals`), {
  params: Promise.resolve({ id: house }),
});
assert.equal(plusDeals.status, 200);
const plusPantry = await pantryRoute.POST(
  cookie(owner.sessionId, `http://localhost/api/households/${house}/pantry`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "add", source: "typed", qty: 1, item: { name: "Oats", sub: "oats_cereal" } }),
  }),
  { params: Promise.resolve({ id: house }) },
);
assert.equal(plusPantry.status, 403);
const plusInvite = await invitesRoute.POST(
  cookie(owner.sessionId, `http://localhost/api/households/${house}/invites`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "family@example.com" }),
  }),
  { params: Promise.resolve({ id: house }) },
);
assert.equal(plusInvite.status, 403);

await postSigned(subscriptionEvent("customer.subscription.updated", sub, "price_premium_monthly", "active"));
assert.equal((await entitlementFor(house)).tier, "premium");
const premiumPantry = await pantryRoute.POST(
  cookie(owner.sessionId, `http://localhost/api/households/${house}/pantry`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "add", source: "typed", qty: 2, item: { name: "Sample oats", sub: "oats_cereal", kcalEach: 150, gramsEach: [27, 5, 3] } }),
  }),
  { params: Promise.resolve({ id: house }) },
);
assert.equal(premiumPantry.status, 200);
const invited = await invitesRoute.POST(
  cookie(owner.sessionId, `http://localhost/api/households/${house}/invites`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "family@example.com" }),
  }),
  { params: Promise.resolve({ id: house }) },
);
assert.equal(invited.status, 200);

const guest = await signUpWithPassword("family@example.com", password);
assert.equal(guest.ok, true);
if (!guest.ok) throw new Error("guest signup failed");
const link = devMailbox.find((row) => row.kind === "invite" && row.email === "family@example.com");
assert.ok(link);
const inviteToken = new URL(link.url).searchParams.get("token") ?? "";
const joined = await acceptRoute.POST(
  cookie(guest.sessionId, "http://localhost/api/invites/accept", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: inviteToken }),
  }),
);
assert.equal(joined.status, 200);
const joinedBody = (await joined.json()) as { user: { householdId: string } };
assert.equal(joinedBody.user.householdId, house);
const guestNotes = await notesRoute.GET(cookie(guest.sessionId, `http://localhost/api/households/${house}/notes`), {
  params: Promise.resolve({ id: house }),
});
assert.equal(guestNotes.status, 200);
const stranger = await signUpWithPassword("stranger@example.com", password);
assert.equal(stranger.ok, true);
if (!stranger.ok) throw new Error("stranger signup failed");
const { grantPlan } = await import("../lib/billing.ts");
await grantPlan(stranger.user.householdId, stranger.user.id, "basic");
const leaked = await notesRoute.GET(cookie(guest.sessionId, `http://localhost/api/households/${stranger.user.householdId}/notes`), {
  params: Promise.resolve({ id: stranger.user.householdId }),
});
assert.equal(leaked.status, 403);

await postSigned(subscriptionEvent("customer.subscription.deleted", sub, null, "canceled"));
assert.equal((await entitlementFor(house)).tier, "none");
const canceled = await notesRoute.GET(cookie(owner.sessionId, `http://localhost/api/households/${house}/notes`), {
  params: Promise.resolve({ id: house }),
});
assert.equal(canceled.status, 402);

const badSig = await webhook.POST(
  new Request("http://localhost/api/billing/webhook", {
    method: "POST",
    headers: { "stripe-signature": "t=1,v1=deadbeef", "content-type": "application/json" },
    body: JSON.stringify({ id: "evt_bad", object: "event", type: "checkout.session.completed", data: { object: {} } }),
  }),
);
assert.equal(badSig.status, 400);

console.log("billing tiers ok");
