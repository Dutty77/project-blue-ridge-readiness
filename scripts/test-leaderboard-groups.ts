import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "blue-ridge-boards-"));
process.env.TURSO_DATABASE_URL = `file:${path.join(dir, "test.db")}`;
delete process.env.TURSO_AUTH_TOKEN;
process.env.NEXT_PUBLIC_SHOW_LEADERBOARD = "1";

const { signUpWithPassword, devMailbox } = await import("../lib/accounts.ts");
const { grantPlan } = await import("../lib/billing.ts");
const { getStore } = await import("../lib/db.ts");
const board = await import("../app/api/leaderboard/route.ts");
const groups = await import("../app/api/leaderboard/groups/route.ts");
const groupRoute = await import("../app/api/leaderboard/groups/[id]/route.ts");
const inviteRoute = await import("../app/api/leaderboard/groups/[id]/invite/route.ts");
const joinRoute = await import("../app/api/leaderboard/join/route.ts");

const password = "test-password-1";

function cookie(sessionId: string, url: string, init?: RequestInit) {
  const headers = new Headers(init?.headers);
  headers.set("cookie", `drp_session=${sessionId}`);
  return new Request(url, { ...init, headers });
}

const host = await signUpWithPassword("board-host@example.com", password);
const guest = await signUpWithPassword("board-guest@example.com", password);
const outsider = await signUpWithPassword("board-out@example.com", password);
assert.equal(host.ok && guest.ok && outsider.ok, true);
if (!host.ok || !guest.ok || !outsider.ok) throw new Error("signup failed");

await grantPlan(host.user.householdId, host.user.id, "plus");
await grantPlan(guest.user.householdId, guest.user.id, "basic");
await grantPlan(outsider.user.householdId, outsider.user.id, "plus");

const store = await getStore();
const now = Date.now();
await store.run("UPDATE household_access SET place = ? WHERE id = ?", ["SECRET-TOWN", host.user.householdId]);
await store.run(
  "INSERT INTO item_notes (household_id, key, note, username, updated_at) VALUES (?, ?, ?, ?, ?)",
  [host.user.householdId, "food:rice", "SECRET-NOTE-TEXT", host.user.username, now],
);
await store.run(
  `INSERT INTO receipts (id, household_id, username, store, purchased_on, status, note, image_count, created_at, updated_at)
   VALUES ('receipt-secret', ?, ?, 'SECRET-RECEIPT-STORE', '2026-01-02', 'pending', 'SECRET-RECEIPT-NOTE', 0, ?, ?)`,
  [host.user.householdId, host.user.username, now, now],
);

const locked = await board.GET(cookie(guest.sessionId, "http://localhost/api/leaderboard"));
assert.equal(locked.status, 403);
assert.match(await locked.text(), /Plus/);

const lockedCreate = await groups.POST(
  cookie(guest.sessionId, "http://localhost/api/leaderboard/groups", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Nope", displayName: "Guest" }),
  }),
);
assert.equal(lockedCreate.status, 403);
assert.match(JSON.stringify(await lockedCreate.json()), /Plus/);

const created = await groups.POST(
  cookie(host.sessionId, "http://localhost/api/leaderboard/groups", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Ridge race", displayName: "Cedar team" }),
  }),
);
assert.equal(created.status, 200);
const createdBody = (await created.json()) as { group: { id: string; inviteCode: string; displayName: string } };
assert.equal(createdBody.group.displayName, "Cedar team");
assert.notEqual(createdBody.group.displayName, "SECRET-TOWN");
const groupId = createdBody.group.id;

const invited = await inviteRoute.POST(
  cookie(host.sessionId, `http://localhost/api/leaderboard/groups/${groupId}/invite`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "board-guest@example.com" }),
  }),
  { params: Promise.resolve({ id: groupId }) },
);
assert.equal(invited.status, 200);
const link = devMailbox.find((row) => row.kind === "board" && row.email === "board-guest@example.com");
assert.ok(link);
const token = new URL(link.url).searchParams.get("token") ?? "";

const basicJoin = await joinRoute.POST(
  cookie(guest.sessionId, "http://localhost/api/leaderboard/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, displayName: "Maple team" }),
  }),
);
assert.equal(basicJoin.status, 403);
assert.match(JSON.stringify(await basicJoin.json()), /Plus/);

await grantPlan(guest.user.householdId, guest.user.id, "plus");
const joined = await joinRoute.POST(
  cookie(guest.sessionId, "http://localhost/api/leaderboard/join", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token, displayName: "Maple team" }),
  }),
);
assert.equal(joined.status, 200);

const seen = await groupRoute.GET(cookie(guest.sessionId, `http://localhost/api/leaderboard/groups/${groupId}`), {
  params: Promise.resolve({ id: groupId }),
});
assert.equal(seen.status, 200);
const seenText = await seen.text();
const seenBody = JSON.parse(seenText) as { standings: Array<{ displayName: string; planPct: number; categories: unknown[]; streakWeeks: number }> };
assert.equal(seenBody.standings.some((row) => row.displayName === "Cedar team"), true);
assert.equal(seenBody.standings.some((row) => row.displayName === "Maple team"), true);
assert.equal(typeof seenBody.standings[0].planPct, "number");
assert.ok(Array.isArray(seenBody.standings[0].categories));
assert.equal(typeof seenBody.standings[0].streakWeeks, "number");
assert.equal(seenText.includes("SECRET-NOTE-TEXT"), false);
assert.equal(seenText.includes("SECRET-RECEIPT-STORE"), false);
assert.equal(seenText.includes("SECRET-RECEIPT-NOTE"), false);
assert.equal(seenText.includes("SECRET-TOWN"), false);
assert.equal(seenText.includes(host.user.householdId), false);
assert.equal(seenText.includes(host.user.username), false);

const blocked = await groupRoute.GET(cookie(outsider.sessionId, `http://localhost/api/leaderboard/groups/${groupId}`), {
  params: Promise.resolve({ id: groupId }),
});
assert.equal(blocked.status, 403);

await grantPlan(guest.user.householdId, guest.user.id, "basic");
const hidden = await groupRoute.GET(cookie(host.sessionId, `http://localhost/api/leaderboard/groups/${groupId}`), {
  params: Promise.resolve({ id: groupId }),
});
assert.equal(hidden.status, 200);
const hiddenBody = (await hidden.json()) as { standings: Array<{ displayName: string }> };
assert.equal(hiddenBody.standings.some((row) => row.displayName === "Maple team"), false);
assert.equal(hiddenBody.standings.some((row) => row.displayName === "Cedar team"), true);

console.log("leaderboard groups ok");
