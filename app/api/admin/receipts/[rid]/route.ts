import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { ownerOrDeny } from "@/lib/admin";
import { catalogFor } from "@/lib/additions";
import { ADD_CATEGORIES } from "@/lib/add-categories";
import { deleteReceipt, getReceipt, receiptItems } from "@/lib/receipts";

type Ctx = { params: Promise<{ rid: string }> };
/** GET one receipt with image URLs, any items already posted, and the household's catalog (for matched_key). */
export async function GET(request: Request, context: Ctx) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const { rid } = await context.params;
  const store = await getStore();
  const receipt = await getReceipt(store, rid);
  if (!receipt || receipt.householdId !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const origin = new URL(request.url).origin;
  const catalog = (await catalogFor(receipt.householdId)).map((e) => ({ key: e.key, name: e.name, list: e.list, section: e.section, kind: e.kind }));
  return NextResponse.json({
    receipt: { ...receipt, imageUrls: Array.from({ length: receipt.imageCount }, (_, i) => `${origin}/api/admin/receipts/${rid}/images/${i}`) },
    items: await receiptItems(store, rid),
    categories: ADD_CATEGORIES.map((c) => ({ value: c.value, label: c.label, lists: c.lists })),
    catalog,
  });
}

/** DELETE ?items=1 also removes the items it added and reverses their list changes. */
export async function DELETE(request: Request, context: Ctx) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const { rid } = await context.params;
  const store = await getStore();
  const receipt = await getReceipt(store, rid);
  if (!receipt || receipt.householdId !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await deleteReceipt(store, receipt, new URL(request.url).searchParams.get("items") === "1", "your assistant");
  return NextResponse.json({ ok: true });
}
