import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { ownerOrDeny } from "@/lib/admin";
import { getReceipt } from "@/lib/receipts";

/** POST {status: "done"|"unreadable"|"pending", note?}  unreadable shows on the house page asking for a clearer photo. */
export async function POST(request: Request, context: { params: Promise<{ rid: string }> }) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const { rid } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { status?: string; note?: string };
  if (!["done", "unreadable", "pending"].includes(String(body.status))) {
    return NextResponse.json({ error: "status must be done, unreadable or pending." }, { status: 400 });
  }
  const store = await getStore();
  const receipt = await getReceipt(store, rid);
  if (!receipt || receipt.householdId !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const now = Date.now();
  await store.run(
    "UPDATE receipts SET status = ?, note = ?, updated_at = ?, processed_at = ?, processed_by = 'your assistant' WHERE id = ?",
    [body.status!, typeof body.note === "string" ? body.note.slice(0, 500) : receipt.note, now, body.status === "pending" ? null : now, rid],
  );
  return NextResponse.json({ receipt: await getReceipt(store, rid) });
}
