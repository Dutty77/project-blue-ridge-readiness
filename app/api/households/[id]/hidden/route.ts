import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { householdById } from "@/lib/households";
import { memberFromRequest } from "@/lib/session";
import { hideItem, listHidden, unhideItem, validHiddenKey } from "@/lib/hidden";

type Ctx = { params: Promise<{ id: string }> };

async function guard(request: Request, id: string) {
  if (!householdById(id)) return { error: NextResponse.json({ error: "Unknown household." }, { status: 404 }) };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return { error: NextResponse.json({ error: "Sign in to this household first." }, { status: 401 }) };
  return { member };
}

/** GET: the household's "Don't need" items. */
export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id);
  if (g.error) return g.error;
  return NextResponse.json({ hidden: await listHidden(id) });
}

/** POST {key, name?}: mark an item as not needed for the whole household. */
async function POST_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id);
  if (g.error) return g.error;
  const body = (await request.json().catch(() => ({}))) as { key?: string; name?: string };
  const key = String(body.key ?? "");
  if (!validHiddenKey(key)) return NextResponse.json({ error: "Bad item key." }, { status: 400 });
  const name = body.name ? String(body.name).slice(0, 200) : null;
  const at = await hideItem(id, key, name, g.member!.username);
  return NextResponse.json({ ok: true, item: { key, name, by: g.member!.username, at } });
}

/** DELETE ?key=: put an item back on the list. */
async function DELETE_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id);
  if (g.error) return g.error;
  const key = new URL(request.url).searchParams.get("key") ?? "";
  if (!validHiddenKey(key)) return NextResponse.json({ error: "Bad item key." }, { status: 400 });
  await unhideItem(id, key);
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
