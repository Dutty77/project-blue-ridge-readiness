import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { adminAuthorized } from "@/lib/admin";

/**
 * DELETE /api/admin/marks?household=<id>&key=<key>&by=<username>
 * Test cleanup: deletes one mark row, only when it was last set by that username (or by your assistant for that user's receipt).
 */
export async function DELETE(request: Request) {
  if (!adminAuthorized(request)) return NextResponse.json({ error: "Admin token required." }, { status: 401 });
  const url = new URL(request.url);
  const household = url.searchParams.get("household") ?? "";
  const key = url.searchParams.get("key") ?? "";
  const by = url.searchParams.get("by") ?? "";
  if (!household || !key || !by) return NextResponse.json({ error: "household, key and by are required." }, { status: 400 });
  const store = await getStore();
  const row = await store.get("SELECT username FROM marks WHERE household_id = ? AND key = ?", [household, key]);
  if (!row) return NextResponse.json({ ok: true, deleted: 0 });
  if (String(row.username ?? "") !== by) return NextResponse.json({ error: `Last set by someone else; left alone.` }, { status: 409 });
  await store.run("DELETE FROM marks WHERE household_id = ? AND key = ? AND username = ?", [household, key, by]);
  return NextResponse.json({ ok: true, deleted: 1 });
}
