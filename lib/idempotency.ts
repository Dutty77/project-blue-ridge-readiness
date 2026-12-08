import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";

/**
 * Offline edits are replayed from the phone's outbox with an `x-idempotency-key` header.
 * The first successful response for a key is stored; a replay of the same key gets that stored
 * response back instead of running the change twice.
 */
export async function idempotent(request: Request, householdId: string, run: () => Promise<Response>): Promise<Response> {
  const key = (request.headers.get("x-idempotency-key") ?? "").trim().slice(0, 80);
  if (!key || !/^[\w-]{8,80}$/.test(key)) return run();
  const store = await getStore();
  const seen = await store.get("SELECT status, body, household_id FROM idempotency_keys WHERE key = ?", [key]);
  if (seen) {
    if (String(seen.household_id) !== householdId) return NextResponse.json({ error: "That change belongs to another household." }, { status: 409 });
    const res = new NextResponse(seen.body ? String(seen.body) : "{}", { status: Number(seen.status), headers: { "content-type": "application/json", "x-idempotent-replay": "1" } });
    return res;
  }
  const response = await run();
  if (response.status >= 200 && response.status < 300) {
    const text = await response.clone().text();
    const path = new URL(request.url).pathname;
    await store.run(
      "INSERT OR IGNORE INTO idempotency_keys (key, household_id, method, path, status, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [key, householdId, request.method, path, response.status, text.slice(0, 200000), Date.now()],
    ).catch(() => undefined);
    // keep the table small: forget keys older than 60 days
    if (Math.random() < 0.02) await store.run("DELETE FROM idempotency_keys WHERE created_at < ?", [Date.now() - 60 * 86400000]).catch(() => undefined);
  }
  return response;
}
