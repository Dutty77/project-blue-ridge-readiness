import { getStore } from "@/lib/db";
import { adminAuthorized } from "@/lib/admin";

export async function GET(request: Request, context: { params: Promise<{ rid: string; idx: string }> }) {
  if (!adminAuthorized(request)) return new Response("Admin token required.", { status: 401 });
  const { rid, idx } = await context.params;
  const store = await getStore();
  const row = await store.get("SELECT mime, image_base64 FROM receipt_images WHERE receipt_id = ? AND idx = ?", [rid, Number(idx)]);
  if (!row?.image_base64) return new Response("Not found.", { status: 404 });
  return new Response(Buffer.from(String(row.image_base64), "base64"), {
    headers: { "content-type": String(row.mime ?? "image/jpeg"), "cache-control": "private, no-store" },
  });
}
