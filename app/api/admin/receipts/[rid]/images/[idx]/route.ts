import { getStore } from "@/lib/db";
import { ownerOrDeny } from "@/lib/admin";
import { NextResponse } from "next/server";

export async function GET(request: Request, context: { params: Promise<{ rid: string; idx: string }> }) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const { rid, idx } = await context.params;
  const store = await getStore();
  const row = await store.get(
    "SELECT mime, image_base64, household_id FROM receipt_images WHERE receipt_id = ? AND idx = ?",
    [rid, Number(idx)],
  );
  if (!row?.image_base64 || String(row.household_id) !== owner.householdId) return new Response("Not found.", { status: 404 });
  return new Response(Buffer.from(String(row.image_base64), "base64"), {
    headers: { "content-type": String(row.mime ?? "image/jpeg"), "cache-control": "private, no-store" },
  });
}
