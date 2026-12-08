import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { adminAuthorized } from "@/lib/admin";

/**
 * DELETE /api/admin/users?username=<name>
 * Removes a member account and its sessions (used to clean up test accounts).
 * Their check-offs and purchases stay with the household.
 */
export async function DELETE(request: Request) {
  if (!adminAuthorized(request)) return NextResponse.json({ error: "Admin token required." }, { status: 401 });
  const username = (new URL(request.url).searchParams.get("username") ?? "").trim().toLowerCase();
  if (!username) return NextResponse.json({ error: "username is required." }, { status: 400 });
  const store = await getStore();
  const row = await store.get("SELECT id FROM users WHERE username_lower = ?", [username]);
  if (!row) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await store.run("DELETE FROM sessions WHERE user_id = ?", [Number(row.id)]);
  await store.run("DELETE FROM users WHERE id = ?", [Number(row.id)]);
  return NextResponse.json({ ok: true, deleted: username });
}
