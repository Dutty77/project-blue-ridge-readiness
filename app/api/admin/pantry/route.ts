import { NextResponse } from "next/server";
import { ownerOrDeny } from "@/lib/admin";
import { getStore } from "@/lib/db";

/**
 * Owner-only counts and cleanup for macro-inventory rows in the owner's own household.
 * A username from another household is not found.
 */
async function memberInHouse(householdId: string, username: string) {
  const store = await getStore();
  return store.get("SELECT id FROM users WHERE household_id = ? AND username_lower = ?", [householdId, username]);
}

async function counts(householdId: string, username: string) {
  const store = await getStore();
  const items = await store.get(
    "SELECT COUNT(*) AS n FROM pantry_items WHERE household_id = ? AND lower(added_by) = ?",
    [householdId, username],
  );
  const changed = await store.get(
    "SELECT COUNT(*) AS n FROM pantry_items WHERE household_id = ? AND lower(updated_by) = ? AND lower(added_by) <> ?",
    [householdId, username, username],
  );
  const log = await store.get(
    "SELECT COUNT(*) AS n FROM pantry_log WHERE household_id = ? AND lower(username) = ?",
    [householdId, username],
  );
  const lines = await store.get(
    "SELECT COUNT(*) AS n FROM pantry_receipt_lines WHERE household_id = ? AND lower(username) = ?",
    [householdId, username],
  );
  return { items: Number(items?.n ?? 0), changedOthers: Number(changed?.n ?? 0), log: Number(log?.n ?? 0), receiptLines: Number(lines?.n ?? 0) };
}

function who(request: Request) {
  return (new URL(request.url).searchParams.get("username") ?? "").trim().toLowerCase();
}

export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const username = who(request);
  if (!username) return NextResponse.json({ error: "username is required." }, { status: 400 });
  if (!(await memberInHouse(owner.householdId, username))) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  return NextResponse.json(await counts(owner.householdId, username));
}

export async function DELETE(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const username = who(request);
  if (!username) return NextResponse.json({ error: "username is required." }, { status: 400 });
  if (!(await memberInHouse(owner.householdId, username))) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const before = await counts(owner.householdId, username);
  const store = await getStore();
  const house = owner.householdId;
  await store.run(
    "DELETE FROM pantry_log WHERE household_id = ? AND item_id IN (SELECT id FROM pantry_items WHERE household_id = ? AND lower(added_by) = ?)",
    [house, house, username],
  );
  await store.run("DELETE FROM pantry_log WHERE household_id = ? AND lower(username) = ?", [house, username]);
  await store.run("DELETE FROM pantry_items WHERE household_id = ? AND lower(added_by) = ?", [house, username]);
  await store.run("DELETE FROM pantry_receipt_lines WHERE household_id = ? AND lower(username) = ?", [house, username]);
  return NextResponse.json({ ok: true, deleted: before });
}
