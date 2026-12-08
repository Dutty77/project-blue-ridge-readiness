import { NextResponse } from "next/server";
import { featureResponse } from "@/lib/entitlements";
import { listDeals } from "@/lib/deals";
import { authorizeHousehold } from "@/lib/tenant";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "read");
  if (!access.ok) return access.response;
  const locked = await featureResponse(id, "deals");
  if (locked) return locked;
  return NextResponse.json(await listDeals(id));
}
