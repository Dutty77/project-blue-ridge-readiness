import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { adminAuthorized } from "@/lib/admin";
import { addReceiptLines, getReceipt, receiptItems, removeAddition, type LineInput } from "@/lib/receipts";

const deny = () => NextResponse.json({ error: "Admin token required." }, { status: 401 });

/**
 * POST {items: [{name, qty, unit, category, price, store, matched_key?, flagged, note}], replace?, status?, note?}
 * replace=true first removes items posted earlier for this receipt (reversing their counts).
 * status="done" (default when every line saved) marks the receipt processed.
 */
export async function POST(request: Request, context: { params: Promise<{ rid: string }> }) {
  if (!adminAuthorized(request)) return deny();
  const { rid } = await context.params;
  const body = (await request.json().catch(() => null)) as { items?: LineInput[]; replace?: boolean; status?: string; note?: string } | null;
  if (!body || !Array.isArray(body.items)) return NextResponse.json({ error: "Send {items: [...]}" }, { status: 400 });
  if (body.items.length > 200) return NextResponse.json({ error: "Up to 200 lines per call." }, { status: 400 });
  const store = await getStore();
  const receipt = await getReceipt(store, rid);
  if (!receipt) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const existing = await receiptItems(store, rid);
  if (existing.length && !body.replace) {
    return NextResponse.json(
      { error: `This receipt already has ${existing.length} item(s). Send replace: true to redo it, or fix single items.`, items: existing },
      { status: 409 },
    );
  }
  if (body.replace) for (const item of existing) await removeAddition(store, item, "your assistant");
  const results = await addReceiptLines(store, receipt, body.items);
  const allOk = results.every((r) => r.ok);
  const status = body.status === "pending" ? "pending" : body.status === "done" || allOk ? "done" : "pending";
  const now = Date.now();
  await store.run(
    "UPDATE receipts SET status = ?, note = ?, updated_at = ?, processed_at = ?, processed_by = 'your assistant' WHERE id = ?",
    [status, typeof body.note === "string" ? body.note.slice(0, 500) : receipt.note, now, status === "done" ? now : null, rid],
  );
  return NextResponse.json({ receipt: await getReceipt(store, rid), results, saved: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length });
}
