import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { adminAuthorized } from "@/lib/admin";
import { RECEIPT_COLUMNS, rowToReceipt } from "@/lib/receipts";

const deny = () => NextResponse.json({ error: "Admin token required." }, { status: 401 });

/** GET /api/admin/receipts?status=pending|done|unreadable|all&household=<id>  (oldest first) */
export async function GET(request: Request) {
  if (!adminAuthorized(request)) return deny();
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "pending";
  const household = url.searchParams.get("household");
  const where: string[] = [];
  const args: string[] = [];
  if (status !== "all") { where.push("status = ?"); args.push(status); }
  if (household) { where.push("household_id = ?"); args.push(household); }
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
