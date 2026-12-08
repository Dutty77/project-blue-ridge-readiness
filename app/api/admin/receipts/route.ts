import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { ownerOrDeny } from "@/lib/admin";
import { RECEIPT_COLUMNS, rowToReceipt } from "@/lib/receipts";

/** GET /api/admin/receipts?status=pending|done|unreadable|all  Owner's household only. */
export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "pending";
  const requested = url.searchParams.get("household");
  if (requested && requested !== owner.householdId) {
    return NextResponse.json({ error: "That household belongs to another account." }, { status: 403 });
  }
  const where: string[] = ["household_id = ?"];
  const args: string[] = [owner.householdId];
  if (status !== "all") { where.push("status = ?"); args.push(status); }
  const store = await getStore();
  const rows = await store.all(
    `SELECT ${RECEIPT_COLUMNS} FROM receipts ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at ASC LIMIT 200`,
    args,
  );
  return NextResponse.json({
    receipts: rows.map((row) => {
      const r = rowToReceipt(row);
      return {
        ...r,
        imageUrls: Array.from({ length: r.imageCount }, (_, i) => `${url.origin}/api/admin/receipts/${r.id}/images/${i}`),
        detailUrl: `${url.origin}/api/admin/receipts/${r.id}`,
      };
    }),
  });
}
