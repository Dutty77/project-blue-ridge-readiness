import { getStore } from "@/lib/db";
import { memberFromRequest } from "@/lib/session";

export async function GET(request: Request, context: { params: Promise<{ id: string; addId: string }> }) {
  const { id, addId } = await context.params;
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return new Response("Sign in first.", { status: 401 });
  const store = await getStore();
  const row = await store.get("SELECT mime, image_base64 FROM additions WHERE id = ? AND household_id = ?", [addId, id]);
  if (!row?.image_base64) return new Response("Not found.", { status: 404 });
  return new Response(Buffer.from(String(row.image_base64), "base64"), {
    headers: { "content-type": String(row.mime ?? "image/jpeg"), "cache-control": "private, max-age=86400" },
  });
}
