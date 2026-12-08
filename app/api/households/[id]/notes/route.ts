import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { householdById, loadHouseholdBundle } from "@/lib/households";
import { memberFromRequest } from "@/lib/session";
import { idempotent } from "@/lib/idempotency";
import { listNotes, saveNote } from "@/lib/notes";
import { buildCatalog } from "@/lib/catalog";

type Ctx = { params: Promise<{ id: string }> };

/** Household notes and price overrides per item (from the spreadsheet upload or the item card). */
export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const member = await memberFromRequest(request);
  if (!householdById(id)) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  if (!member || member.householdId !== id) return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  return NextResponse.json({ notes: await listNotes(id) });
}

/** PUT { items: [{ key, note?, price? }] } */
async function putImpl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const member = await memberFromRequest(request);
  if (!householdById(id)) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  if (!member || member.householdId !== id) return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { items?: Array<{ key?: unknown; note?: unknown; price?: unknown }> };
  const items = Array.isArray(body.items) ? body.items.slice(0, 2000) : [];
  const bundle = await loadHouseholdBundle(id);
  const known = new Set(bundle ? buildCatalog(bundle).map((e) => e.key) : []);
  if (bundle) {
    for (const [kind, file] of [["food", bundle.weeklyFood], ["health", bundle.weeklyHealth]] as const) {
      const weeks = (file as unknown as { weeks?: Array<{ week: number; items?: Array<{ key?: string }> }> }).weeks ?? [];
      for (const w of weeks) for (const it of w.items ?? []) if (it?.key) known.add(`${kind}:${w.week}:${it.key}`);
    }
  }
  const errors: string[] = [];
  const store = await getStore();
  let saved = 0;
  for (const it of items) {
    const key = String(it.key ?? "");
    if (!known.has(key)) { errors.push(`Unknown item key “${key}”.`); continue; }
    const patch: { note?: string | null; price?: number | null } = {};
    if (it.note !== undefined) patch.note = it.note === null ? null : String(it.note);
    if (it.price !== undefined) {
      if (it.price === null || it.price === "") patch.price = null;
      else {
        const n = Number(it.price);
        if (!Number.isFinite(n) || n < 0 || n > 100000) { errors.push(`Bad price for ${key}.`); continue; }
        patch.price = Math.round(n * 100) / 100;
      }
    }
    await saveNote(store, id, key, patch, member.username);
    saved += 1;
  }
  return NextResponse.json({ saved, errors, notes: await listNotes(id, store) }, { status: errors.length && !saved ? 400 : 200 });
}

export async function PUT(request: Request, context: Ctx) {
  const { id } = await context.params;
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return putImpl(request, context);
  return idempotent(request, id, () => putImpl(request, context));
}
