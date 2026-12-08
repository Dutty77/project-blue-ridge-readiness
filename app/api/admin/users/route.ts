import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { ownerOrDeny } from "@/lib/admin";

/**
 * DELETE /api/admin/users?username=<name>
 * Removes a member account and its sessions (used to clean up test accounts).
 * Their check-offs and purchases stay with the household.
 */
export async function DELETE(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const username = (new URL(request.url).searchParams.get("username") ?? "").trim().toLowerCase();
  if (!username) return NextResponse.json({ error: "username is required." }, { status: 400 });
  const store = await getStore();
  const row = await store.get("SELECT id, household_id FROM users WHERE username_lower = ?", [username]);
  if (!row || String(row.household_id) !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (Number(row.id) === owner.id) return NextResponse.json({ error: "You cannot delete the signed-in owner." }, { status: 400 });
  await store.run("DELETE FROM sessions WHERE user_id = ?", [Number(row.id)]);
  await store.run("DELETE FROM users WHERE id = ?", [Number(row.id)]);
  return NextResponse.json({ ok: true, deleted: username });
}
