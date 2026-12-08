import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { bearerToken, householdById, tokenMatches } from "@/lib/households";
import { memberFromRequest } from "@/lib/session";
import { addNotForUs, listNotForUs, removeNotForUs, type NotForUsInput } from "@/lib/not-for-us";

type Ctx = { params: Promise<{ id: string }> };

const unknown = () => NextResponse.json({ error: "Unknown household." }, { status: 404 });
const signIn = () => NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });

async function sessionMember(request: Request, id: string) {
  const member = await memberFromRequest(request);
  return member && member.householdId === id ? member : null;
}

/**
 * GET: the household's "Not for us" list.
 * Allowed with a signed-in member of this household (cookie), or with the household's read token,
 * the same way export.json is read: `Authorization: Bearer <read token>`.
 */
export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  if (!householdById(id)) return unknown();
  const member = await sessionMember(request, id);
  if (!member && !tokenMatches(id, bearerToken(request))) {
    return NextResponse.json({ error: "Sign in to this household, or send its read token." }, { status: 401 });
  }
  const notForUs = await listNotForUs(id);
  return NextResponse.json({ household: id, count: notForUs.length, notForUs }, { headers: { "cache-control": "no-store" } });
}

/** POST {productName, itemKey?, brand?, store?, url?, reason?, source?}: add a product to this household's list. */
async function POST_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  if (!householdById(id)) return unknown();
  const member = await sessionMember(request, id);
  if (!member) return signIn();
  const body = (await request.json().catch(() => ({}))) as NotForUsInput;
  const result = await addNotForUs(id, body, member.username || null);
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  return NextResponse.json({ ok: true, created: result.created, entry: result.entry });
}

/** DELETE ?id=<entry id>: take a product off this household's list. */
async function DELETE_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  if (!householdById(id)) return unknown();
  const member = await sessionMember(request, id);
  if (!member) return signIn();
  const entryId = (new URL(request.url).searchParams.get("id") ?? "").trim();
  if (!/^[\w-]{4,80}$/.test(entryId)) return NextResponse.json({ error: "Bad entry id." }, { status: 400 });
  const removed = await removeNotForUs(id, entryId);
  if (!removed) return NextResponse.json({ error: "That entry is not on this household's list." }, { status: 404 });
  return NextResponse.json({ ok: true, id: entryId });
}

export async function POST(request: Request, context: Ctx) {
  const { id } = await context.params;
  if (!(await sessionMember(request, id))) return POST_impl(request, context);
  return idempotent(request, id, () => POST_impl(request, context));
}

export async function DELETE(request: Request, context: Ctx) {
  const { id } = await context.params;
  if (!(await sessionMember(request, id))) return DELETE_impl(request, context);
  return idempotent(request, id, () => DELETE_impl(request, context));
}
