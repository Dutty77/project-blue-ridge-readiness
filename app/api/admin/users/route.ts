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

/**
 * GET /api/admin/users?prefix=<start>
 * Usernames in the owner's own household that start with the prefix (at least 3 characters).
 */
export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const prefix = (new URL(request.url).searchParams.get("prefix") ?? "").trim().toLowerCase();
  if (prefix.length < 3) return NextResponse.json({ error: "prefix of at least 3 characters is required." }, { status: 400 });
  const store = await getStore();
  const rows = await store.all(
    "SELECT username_lower FROM users WHERE household_id = ? AND substr(username_lower, 1, ?) = ? ORDER BY username_lower",
    [owner.householdId, prefix.length, prefix],
  );
  return NextResponse.json({ usernames: rows.map((r) => String(r.username_lower)) });
}
