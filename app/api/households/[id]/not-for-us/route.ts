import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { memberFromRequest } from "@/lib/session";
import { authorizeHousehold } from "@/lib/tenant";
import { addNotForUs, listNotForUs, removeNotForUs, type NotForUsInput } from "@/lib/not-for-us";

type Ctx = { params: Promise<{ id: string }> };

async function sessionMember(request: Request, id: string, mode: "read" | "write") {
  const access = await authorizeHousehold(request, id, mode);
  if (!access.ok) return null;
  return access.member;
}

/** GET: the household's "Not for us" list. Demo is public. Other households require that account. */
export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "read");
  if (!access.ok) return access.response;
  const notForUs = await listNotForUs(id);
  return NextResponse.json({ household: id, count: notForUs.length, notForUs }, { headers: { "cache-control": "no-store" } });
}

/** POST {productName, itemKey?, brand?, store?, url?, reason?, source?}: add a product to this household's list. */
async function POST_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
  const member = access.member;
  const body = (await request.json().catch(() => ({}))) as NotForUsInput;
  const result = await addNotForUs(id, body, member.username || null);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, created: result.created, entry: result.entry });
}

/** DELETE ?id=<entry id>: take a product off this household's list. */
async function DELETE_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
  const entryId = (new URL(request.url).searchParams.get("id") ?? "").trim();
  if (!/^[\w-]{4,80}$/.test(entryId)) return NextResponse.json({ error: "Bad entry id." }, { status: 400 });
  const removed = await removeNotForUs(id, entryId);
  if (!removed) return NextResponse.json({ error: "That entry is not on this household's list." }, { status: 404 });
  return NextResponse.json({ ok: true, id: entryId });
}

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  if (!(await sessionMember(request, id, "write"))) return POST_impl(request, context);
  return idempotent(request, id, () => POST_impl(request, context));
}

export async function DELETE(request: Request, context: Ctx) {
  const { id } = await context.params;
  if (!(await sessionMember(request, id, "write"))) return DELETE_impl(request, context);
  return idempotent(request, id, () => DELETE_impl(request, context));
}
