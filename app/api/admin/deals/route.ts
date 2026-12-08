import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getStore } from "@/lib/db";
import { adminAuthorized } from "@/lib/admin";
import { bearerToken, householdById } from "@/lib/households";
import { DEAL_COLUMNS, expireDeals, normalizeDeal, replaceDeals, rowToDeal, type Deal } from "@/lib/deals";

function authorized(request: Request) {
  if (adminAuthorized(request)) return true;
  const expected = process.env.DEALS_ADMIN_TOKEN ?? "";
  const given = bearerToken(request);
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
const deny = () => NextResponse.json({ error: "Admin token required." }, { status: 401 });

/** GET /api/admin/deals?household=<id>&include_inactive=1 */
export async function GET(request: Request) {
  if (!authorized(request)) return deny();
  const url = new URL(request.url);
  const household = url.searchParams.get("household");
  const all = url.searchParams.get("include_inactive") === "1";
  const store = await getStore();
  await expireDeals(store);
  const where: string[] = [];
  const args: string[] = [];
  if (household) { where.push("household_id = ?"); args.push(household); }
  if (!all) where.push("active = 1");
  const rows = await store.all(`SELECT ${DEAL_COLUMNS} FROM deals ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY household_id, channel, store`, args);
  return NextResponse.json({ deals: rows.map((r) => ({ ...rowToDeal(r), active: Number(r.active) === 1 })) });
}

/**
 * PUT /api/admin/deals  { household_id | household_ids: [...], deals: [...] }
 * Replaces every deal for each listed household. Deals past valid_to are expired automatically.
 */
export async function PUT(request: Request) {
  if (!authorized(request)) return deny();
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  const ids = Array.isArray(body.household_ids) ? body.household_ids.map(String) : body.household_id ? [String(body.household_id)] : [];
  if (!ids.length) return NextResponse.json({ error: "household_id or household_ids is required." }, { status: 400 });
  const unknown = ids.filter((id) => !householdById(id));
  if (unknown.length) return NextResponse.json({ error: `Unknown household: ${unknown.join(", ")}` }, { status: 400 });
  if (!Array.isArray(body.deals)) return NextResponse.json({ error: "deals must be an array (send [] to clear)." }, { status: 400 });
  if (body.deals.length > 500) return NextResponse.json({ error: "At most 500 deals per household." }, { status: 400 });
  const fetchedAt = body.fetched_at ? Date.parse(String(body.fetched_at)) || Date.now() : Date.now();
  const result: Record<string, { saved: number; errors: string[] }> = {};
  for (const id of ids) {
    const deals: Deal[] = [];
    const errors: string[] = [];
    for (const input of body.deals as Record<string, unknown>[]) {
      const { deal, error } = normalizeDeal(id, input ?? {}, fetchedAt);
      if (deal) deals.push(deal);
      else errors.push(error ?? "bad deal");
    }
    await replaceDeals(id, deals);
    result[id] = { saved: deals.length, errors };
  }
  return NextResponse.json({ ok: true, result });
}

/** DELETE /api/admin/deals?household=<id>[&id=<dealId>] */
export async function DELETE(request: Request) {
  if (!authorized(request)) return deny();
  const url = new URL(request.url);
  const household = url.searchParams.get("household");
  const id = url.searchParams.get("id");
  if (!household) return NextResponse.json({ error: "household is required." }, { status: 400 });
  const store = await getStore();
  if (id) await store.run("DELETE FROM deals WHERE household_id = ? AND id = ?", [household, id]);
  else await store.run("DELETE FROM deals WHERE household_id = ?", [household]);
  return NextResponse.json({ ok: true });
}
