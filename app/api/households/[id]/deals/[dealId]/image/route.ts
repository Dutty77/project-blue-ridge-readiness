import { getStore } from "@/lib/db";
import { productImageFor } from "@/lib/deal-image";
import { authorizeHousehold } from "@/lib/tenant";
import { featureResponse } from "@/lib/entitlements";

type Ctx = { params: Promise<{ id: string; dealId: string }> };

/** GET: redirects to the retailer's own product picture for this deal (og:image of its product page). 404 when there is none; the page then shows the item's thumbnail. */
export async function GET(request: Request, context: Ctx) {
  const { id, dealId } = await context.params;
  const access = await authorizeHousehold(request, id, "read");
  if (!access.ok) return access.response;
  const locked = await featureResponse(id, "deals");
  if (locked) return locked;
  const store = await getStore();
  const row = await store.get("SELECT url FROM deals WHERE household_id = ? AND id = ? AND active = 1", [id, dealId]);
  const url = row?.url ? String(row.url) : "";
  const image = url ? await productImageFor(url) : null;
  if (!image) return new Response(null, { status: 404, headers: { "cache-control": "private, max-age=600" } });
  return new Response(null, { status: 302, headers: { location: image, "cache-control": "private, max-age=86400" } });
}
