import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { memberFromRequest } from "@/lib/session";
import { buildCatalog } from "@/lib/catalog";
import { loadHouseholdBundle } from "@/lib/households";
import { PURCHASE_COLUMNS, catalogKeyForMark, logPurchase, parseMoney, rowToPurchase } from "@/lib/purchases";

export async function GET(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const store = await getStore();
  const rows = await store.all(`SELECT ${PURCHASE_COLUMNS} FROM purchases WHERE household_id = ? ORDER BY purchased_at DESC LIMIT 2000`, [member.householdId]);
  return NextResponse.json({ purchases: rows.map(rowToPurchase) });
}

/** PATCH {id? | mark_key?, price?, store?, qty?} — fills in what was paid on the latest purchase row. */
export async function PATCH(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const store = await getStore();
  const price = parseMoney(body.price);
  const shop = typeof body.store === "string" ? body.store.trim().slice(0, 80) || null : null;
  const qty = body.qty !== undefined && Number(body.qty) > 0 ? Number(body.qty) : null;
  let row = null;
  if (typeof body.id === "string") {
    row = await store.get(`SELECT id FROM purchases WHERE id = ? AND household_id = ?`, [body.id, member.householdId]);
  } else if (typeof body.mark_key === "string") {
    row = await store.get(
      `SELECT id FROM purchases WHERE household_id = ? AND mark_key = ? AND purchased_at > ? ORDER BY purchased_at DESC LIMIT 1`,
      [member.householdId, body.mark_key, Date.now() - 60 * 60 * 1000],
    );
    if (!row) {
      const bundle = await loadHouseholdBundle(member.householdId);
      const entry = bundle ? buildCatalog(bundle).find((e) => e.key === catalogKeyForMark(String(body.mark_key))) : undefined;
      if (!entry) return NextResponse.json({ error: "Not on your lists." }, { status: 404 });
      const id = await logPurchase(store, {
        householdId: member.householdId, username: member.username, itemKey: entry.key, itemName: entry.name,
        qty, price, store: shop, source: "checklist", markKey: String(body.mark_key),
      });
      return NextResponse.json({ ok: true, id });
    }
  }
  if (!row) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await store.run(
    "UPDATE purchases SET price = COALESCE(?, price), store = COALESCE(?, store), qty = COALESCE(?, qty) WHERE id = ?",
    [price, shop, qty, String(row.id)],
  );
  return NextResponse.json({ ok: true, id: String(row.id) });
}
