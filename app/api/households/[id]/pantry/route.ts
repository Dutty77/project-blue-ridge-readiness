import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { featureResponse, limitResponse } from "@/lib/entitlements";
import { addPantry, bumpPantry, cleanItem, confirmReceiptLines, listPantry, receiptLinesToCheck, updatePantry } from "@/lib/pantry";
import { authorizeHousehold } from "@/lib/tenant";

type Ctx = { params: Promise<{ id: string }> };

const noStore = { "cache-control": "private, no-store" };

/** GET the household's macro food inventory and the receipt lines still to check. */
export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "read");
  if (!access.ok) return access.response;
  const store = await getStore();
  const [items, receiptLines] = await Promise.all([listPantry(store, id), receiptLinesToCheck(store, id)]);
  return NextResponse.json({ items, receiptLines }, { headers: noStore });
}

/**
 * POST JSON, one of:
 *   { action: "add", item, qty, source: "typed" | "scan" }
 *   { action: "count", itemId, delta }
 *   { action: "edit", itemId, item }
 *   { action: "receipt", decisions: [{ additionId, add, item?, qty? }] }
 */
export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
  const by = access.member.username;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send JSON." }, { status: 400 });
  }
  const store = await getStore();
  const action = String(body.action ?? "");
  if (action === "add") {
    const source = body.source === "scan" ? "scan" : "typed";
    if (source === "scan") {
      const locked = await featureResponse(id, "barcode");
      if (locked) return locked;
    } else {
      const limited = await limitResponse(id, "additions");
      if (limited) return limited;
    }
    const item = cleanItem((body.item ?? {}) as Record<string, unknown>);
    const qty = Number(body.qty);
    if (!item) return NextResponse.json({ error: "Add a product name and pick where it goes." }, { status: 400 });
    if (!Number.isFinite(qty) || qty <= 0 || qty > 100000) return NextResponse.json({ error: "The count must be above zero." }, { status: 400 });
    const saved = await addPantry(store, id, item, qty, source, by);
    return NextResponse.json({ item: saved }, { headers: noStore });
  }
  if (action === "count") {
    const delta = Number(body.delta);
    if (!Number.isFinite(delta) || Math.abs(delta) > 100000) return NextResponse.json({ error: "Bad count." }, { status: 400 });
    const saved = await bumpPantry(store, id, String(body.itemId ?? ""), delta, by);
    if (!saved) return NextResponse.json({ error: "That product isn't in this household's inventory." }, { status: 404 });
    return NextResponse.json({ item: saved }, { headers: noStore });
  }
  if (action === "edit") {
    const item = cleanItem((body.item ?? {}) as Record<string, unknown>);
    if (!item) return NextResponse.json({ error: "Add a product name and pick where it goes." }, { status: 400 });
    const saved = await updatePantry(store, id, String(body.itemId ?? ""), item, by);
    if (!saved) return NextResponse.json({ error: "That product isn't in this household's inventory." }, { status: 404 });
    return NextResponse.json({ item: saved }, { headers: noStore });
  }
  if (action === "receipt") {
    const locked = await featureResponse(id, "receipts");
    if (locked) return locked;
    const decisions = Array.isArray(body.decisions) ? (body.decisions as Array<{ additionId: string; add: boolean; item?: Record<string, unknown>; qty?: number }>) : [];
    if (!decisions.length) return NextResponse.json({ error: "Nothing to save." }, { status: 400 });
    const result = await confirmReceiptLines(store, id, decisions, by);
    return NextResponse.json(result, { headers: noStore });
  }
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
