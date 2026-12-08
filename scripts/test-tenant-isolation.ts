import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "blue-ridge-tenant-"));
process.env.TURSO_DATABASE_URL = `file:${path.join(dir, "test.db")}`;
delete process.env.TURSO_AUTH_TOKEN;
process.env.BILLING_DEV_TOGGLE = "1";

const { signUpWithPassword, verifyEmailToken, devMailbox } = await import("../lib/accounts.ts");
const { grantPlan } = await import("../lib/billing.ts");
const { entitlementFor } = await import("../lib/entitlements.ts");
const { getStore } = await import("../lib/db.ts");
const notesRoute = await import("../app/api/households/[id]/notes/route.ts");
const progressRoute = await import("../app/api/progress/route.ts");
const adminReceipts = await import("../app/api/admin/receipts/route.ts");
const pantryRoute = await import("../app/api/households/[id]/pantry/route.ts");
const adminLocations = await import("../app/api/admin/locations/route.ts");
const adminPantry = await import("../app/api/admin/pantry/route.ts");
const adminUsers = await import("../app/api/admin/users/route.ts");

function cookieRequest(url: string, sessionId: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("cookie", `drp_session=${sessionId}`);
  return new Request(url, { ...init, headers });
}

const password = "test-password-1";
const owner = await signUpWithPassword("owner@example.com", password);
const buyer = await signUpWithPassword("buyer@example.com", password);
if (owner.ok && buyer.ok) {
  await grantPlan(owner.user.householdId, owner.user.id, "basic");
  await grantPlan(buyer.user.householdId, buyer.user.id, "basic");
}
assert.equal(owner.ok, true);
assert.equal(buyer.ok, true);
if (!owner.ok || !buyer.ok) throw new Error("signup failed");
assert.equal(owner.user.role, "owner");
assert.equal(buyer.user.role, "member");
assert.notEqual(owner.user.householdId, buyer.user.householdId);
assert.equal(owner.user.householdId.startsWith("h"), true);

const verify = devMailbox.find((row) => row.kind === "verify" && row.email === "buyer@example.com");
assert.ok(verify, "verification link was logged");
const token = new URL(verify.url).searchParams.get("token") ?? "";
const confirmed = await verifyEmailToken(token);
assert.equal(confirmed.ok, true);
if (confirmed.ok) assert.equal(confirmed.user.emailVerified, true);

const store = await getStore();
const now = Date.now();
await store.run(
  "INSERT INTO marks (household_id, key, kind, value, user_id, username, updated_at) VALUES (?, ?, 'check', '1', ?, ?, ?)",
  [owner.user.householdId, "secret-owner-check", owner.user.id, owner.user.username, now],
);
await store.run(
  "INSERT INTO item_notes (household_id, key, note, username, updated_at) VALUES (?, ?, ?, ?, ?)",
  [buyer.user.householdId, "food:rice", "buyer-private-note", buyer.user.username, now],
);
await store.run(
  `INSERT INTO receipts (id, household_id, username, store, purchased_on, status, note, image_count, created_at, updated_at)
   VALUES ('receipt-buyer', ?, ?, 'Example Market', '2026-01-02', 'pending', 'buyer receipt', 0, ?, ?)`,
  [buyer.user.householdId, buyer.user.username, now, now],
);

const ownerProgress = await progressRoute.GET(cookieRequest("http://localhost/api/progress", owner.sessionId));
assert.equal(ownerProgress.status, 200);
const ownerBody = (await ownerProgress.json()) as { checks: Record<string, { v: boolean }> };
assert.equal(ownerBody.checks["secret-owner-check"]?.v, true);

const buyerProgress = await progressRoute.GET(cookieRequest("http://localhost/api/progress", buyer.sessionId));
assert.equal(buyerProgress.status, 200);
const buyerBody = (await buyerProgress.json()) as { checks: Record<string, unknown> };
assert.equal(buyerBody.checks["secret-owner-check"], undefined);

const crossRead = await notesRoute.GET(
  cookieRequest(`http://localhost/api/households/${buyer.user.householdId}/notes`, owner.sessionId),
  { params: Promise.resolve({ id: buyer.user.householdId }) },
);
assert.equal(crossRead.status, 403);

const crossWrite = await notesRoute.PUT(
  cookieRequest(`http://localhost/api/households/${buyer.user.householdId}/notes`, owner.sessionId, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: [{ key: "food:rice", note: "overwritten" }] }),
  }),
  { params: Promise.resolve({ id: buyer.user.householdId }) },
);
assert.equal(crossWrite.status, 403);
const noteRow = await store.get("SELECT note FROM item_notes WHERE household_id = ? AND key = ?", [
  buyer.user.householdId,
  "food:rice",
]);
assert.equal(String(noteRow?.note), "buyer-private-note");

const ownRead = await notesRoute.GET(
  cookieRequest(`http://localhost/api/households/${buyer.user.householdId}/notes`, buyer.sessionId),
  { params: Promise.resolve({ id: buyer.user.householdId }) },
);
assert.equal(ownRead.status, 200);
const ownNotes = (await ownRead.json()) as { notes: Array<{ note?: string }> };
assert.equal(JSON.stringify(ownNotes).includes("buyer-private-note"), true);

const anonPrivate = await notesRoute.GET(new Request(`http://localhost/api/households/${buyer.user.householdId}/notes`), {
  params: Promise.resolve({ id: buyer.user.householdId }),
});
assert.equal(anonPrivate.status, 401);

const anonDemo = await notesRoute.GET(new Request("http://localhost/api/households/demo/notes"), {
  params: Promise.resolve({ id: "demo" }),
});
assert.equal(anonDemo.status, 200);

const demoWrite = await notesRoute.PUT(
  cookieRequest("http://localhost/api/households/demo/notes", buyer.sessionId, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: [{ key: "food:rice", note: "nope" }] }),
  }),
  { params: Promise.resolve({ id: "demo" }) },
);
assert.equal(demoWrite.status, 403);

const adminList = await adminReceipts.GET(cookieRequest("http://localhost/api/admin/receipts", owner.sessionId));
assert.equal(adminList.status, 200);
const adminBody = (await adminList.json()) as { receipts: Array<{ id: string; householdId: string }> };
assert.equal(adminBody.receipts.some((row) => row.id === "receipt-buyer"), false);
assert.equal(adminBody.receipts.every((row) => row.householdId === owner.user.householdId), true);

const buyerAdmin = await adminReceipts.GET(cookieRequest("http://localhost/api/admin/receipts", buyer.sessionId));
assert.equal(buyerAdmin.status, 401);

await grantPlan(buyer.user.householdId, buyer.user.id, "premium");
const buyerEnt = await entitlementFor(buyer.user.householdId);
const ownerEnt = await entitlementFor(owner.user.householdId);
assert.equal(buyerEnt.tier, "premium");
assert.equal(buyerEnt.features.barcode, true);
assert.equal(ownerEnt.tier, "basic");
assert.equal(ownerEnt.features.defense, false);
assert.equal(ownerEnt.features.barcode, false);

const food = { name: "Sample oats", sub: "oats_cereal", kcalEach: 150, gramsEach: [27, 5, 3] };
const crossPantry = await pantryRoute.GET(
  cookieRequest(`http://localhost/api/households/${buyer.user.householdId}/pantry`, owner.sessionId),
  { params: Promise.resolve({ id: buyer.user.householdId }) },
);
assert.equal(crossPantry.status, 403);
const ownPantry = await pantryRoute.GET(
  cookieRequest(`http://localhost/api/households/${buyer.user.householdId}/pantry`, buyer.sessionId),
  { params: Promise.resolve({ id: buyer.user.householdId }) },
);
assert.equal(ownPantry.status, 200);
const scanDenied = await pantryRoute.POST(
  cookieRequest(`http://localhost/api/households/${owner.user.householdId}/pantry`, owner.sessionId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "add", source: "scan", qty: 1, item: food }),
  }),
  { params: Promise.resolve({ id: owner.user.householdId }) },
);
assert.equal(scanDenied.status, 403);
const typedOk = await pantryRoute.POST(
  cookieRequest(`http://localhost/api/households/${buyer.user.householdId}/pantry`, buyer.sessionId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "add", source: "typed", qty: 1, item: food }),
  }),
  { params: Promise.resolve({ id: buyer.user.householdId }) },
);
assert.equal(typedOk.status, 200);
const receiptDenied = await pantryRoute.POST(
  cookieRequest(`http://localhost/api/households/${owner.user.householdId}/pantry`, owner.sessionId, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "receipt", decisions: [{ additionId: "x", add: false }] }),
  }),
  { params: Promise.resolve({ id: owner.user.householdId }) },
);
assert.equal(receiptDenied.status, 403);

const locations = await adminLocations.GET(
  cookieRequest(`http://localhost/api/admin/locations?household=${buyer.user.householdId}`, owner.sessionId),
);
assert.equal(locations.status, 403);
const ownLocations = await adminLocations.GET(cookieRequest("http://localhost/api/admin/locations", owner.sessionId));
assert.equal(ownLocations.status, 200);
const locBody = (await ownLocations.json()) as { locations: Array<{ household_id: string }> };
assert.deepEqual(locBody.locations.map((row) => row.household_id), [owner.user.householdId]);

const foreignPantryAdmin = await adminPantry.GET(
  cookieRequest(`http://localhost/api/admin/pantry?username=${buyer.user.username}`, owner.sessionId),
);
assert.equal(foreignPantryAdmin.status, 404);
const userList = await adminUsers.GET(
  cookieRequest("http://localhost/api/admin/users?prefix=buy", owner.sessionId),
);
assert.equal(userList.status, 200);
const userBody = (await userList.json()) as { usernames: string[] };
assert.equal(userBody.usernames.includes(buyer.user.username.toLowerCase()), false);

console.log("tenant isolation ok");
