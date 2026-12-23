import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const dir = mkdtempSync(path.join(tmpdir(), "blue-ridge-leads-"));
process.env.TURSO_DATABASE_URL = `file:${path.join(dir, "test.db")}`;
delete process.env.TURSO_AUTH_TOKEN;

const { saveTourLead } = await import("../lib/marketing-leads.ts");
const { getStore } = await import("../lib/db.ts");
const leadsRoute = await import("../app/api/leads/route.ts");

const bad = await saveTourLead("not-an-email", true);
assert.equal(bad.ok, false);

const noConsent = await saveTourLead("neighbor@example.com", false);
assert.equal(noConsent.ok, false);

const first = await saveTourLead("Neighbor@Example.com", true);
assert.equal(first.ok, true);
if (!first.ok) throw new Error("expected a code");
assert.match(first.code, /^PBR15-[A-F0-9]+$/);

const again = await saveTourLead("neighbor@example.com", true);
assert.equal(again.ok, true);
if (!again.ok) throw new Error("expected the same code");
assert.equal(again.code, first.code);

const store = await getStore();
const users = await store.get("SELECT COUNT(*) AS n FROM users");
assert.equal(Number(users?.n ?? 0), 0);
const leads = await store.all("SELECT email_lower, consent_remarketing FROM marketing_leads");
assert.equal(leads.length, 1);
assert.equal(String(leads[0]?.email_lower), "neighbor@example.com");
assert.equal(Number(leads[0]?.consent_remarketing), 1);

const listed = await leadsRoute.POST(
  new Request("http://localhost/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "second@example.com", consent: true }),
  }),
);
assert.equal(listed.status, 200);
const payload = (await listed.json()) as { code?: string; email?: string };
assert.ok(payload.code);
assert.equal(payload.email, undefined);

console.log("marketing leads ok");
