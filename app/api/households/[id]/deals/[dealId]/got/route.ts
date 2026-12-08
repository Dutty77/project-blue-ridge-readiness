import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { memberFromRequest } from "@/lib/session";
import { authorizeHousehold } from "@/lib/tenant";
import { featureResponse } from "@/lib/entitlements";
import { getDeal } from "@/lib/deals";
import { logPurchase } from "@/lib/purchases";

type Ctx = { params: Promise<{ id: string; dealId: string }> };

/** POST {qty?} — logs that the household got this deal. Matched deals log a purchase (the page updates the list itself); unmatched ones go to My Additions. */
async function POST_impl(request: Request, context: Ctx) {
  const { id, dealId } = await context.params;
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
  const locked = await featureResponse(id, "deals");
  if (locked) return locked;
  const member = access.member;
  const deal = await getDeal(id, dealId);
  if (!deal) return NextResponse.json({ error: "That deal is gone." }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { qty?: number };
  const qty = Number(body.qty) > 0 ? Number(body.qty) : 1;
  const store = await getStore();
  const already = await store.get("SELECT id FROM purchases WHERE household_id = ? AND deal_id = ?", [id, dealId]);
  if (already) return NextResponse.json({ purchaseId: String(already.id) });
  let additionId: string | null = null;
  if (!deal.match) {
    additionId = randomBytes(12).toString("hex");
    const now = Date.now();
    await store.run(
      `INSERT INTO additions (id, household_id, username, name, qty, unit, category, note, status, sort_note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'other', ?, 'added', '', ?, ?)`,
      [additionId, id, member.username, deal.itemName, qty, deal.unit, `Deal at ${deal.store}${deal.location ? `, ${deal.location}` : ""}`, now, now],
    );
  } else {
    await store.run("DELETE FROM purchases WHERE household_id = ? AND mark_key = ? AND source = 'checklist' AND purchased_at > ?", [
      id, deal.match.key, Date.now() - 10 * 60 * 1000,
    ]);
  }
  const purchaseId = await logPurchase(store, {
    householdId: id,
    username: member.username,
    itemKey: deal.match?.key ?? null,
    itemName: deal.match?.name ?? deal.itemName,
    qty,
    unit: deal.unit,
    price: deal.price,
    store: deal.store,
    channel: deal.channel,
    location: deal.location,
    dealId,
    source: "deal",
    additionId,
    markKey: deal.match?.key ?? null,
  });
  return NextResponse.json({ purchaseId, additionId });
}

/** DELETE — undoes "Got it": removes the purchase row and any My Additions entry it made. */
async function DELETE_impl(request: Request, context: Ctx) {
  const { id, dealId } = await context.params;
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
  const locked = await featureResponse(id, "deals");
  if (locked) return locked;
  const store = await getStore();
  const rows = await store.all("SELECT id, addition_id FROM purchases WHERE household_id = ? AND deal_id = ?", [id, dealId]);
  for (const row of rows) {
    if (row.addition_id) await store.run("DELETE FROM additions WHERE id = ? AND household_id = ?", [String(row.addition_id), id]);
    await store.run("DELETE FROM purchases WHERE id = ?", [String(row.id)]);
  }
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request, context: Ctx) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return POST_impl(request, context);
  return idempotent(request, id, () => POST_impl(request, context));
}

export async function DELETE(request: Request, context: Ctx) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return DELETE_impl(request, context);
  return idempotent(request, id, () => DELETE_impl(request, context));
}
