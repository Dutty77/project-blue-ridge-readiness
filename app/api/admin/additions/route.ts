import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { ownerOrDeny } from "@/lib/admin";
import { ADDITION_COLUMNS, applyMatch, catalogFor, getAddition, matchItem, revertMatch, rowToAddition } from "@/lib/additions";
import { ADD_CATEGORIES } from "@/lib/catalog";

/** GET /api/admin/additions?status=needs_sorting|added|matched|all  Owner's household only. */
export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "needs_sorting";
  const requested = url.searchParams.get("household");
  if (requested && requested !== owner.householdId) {
    return NextResponse.json({ error: "That household belongs to another account." }, { status: 403 });
  }
  const where: string[] = ["household_id = ?"];
  const args: string[] = [owner.householdId];
  if (status !== "all") { where.push("status = ?"); args.push(status); }
  const store = await getStore();
  const rows = await store.all(
    `SELECT ${ADDITION_COLUMNS} FROM additions ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at ASC`,
    args,
  );
  const origin = url.origin;
  return NextResponse.json({
    additions: rows.map((row) => {
      const a = rowToAddition(row);
      return { ...a, photoUrl: a.hasPhoto ? `${origin}/api/admin/additions/${a.id}/photo` : null };
    }),
    categories: ADD_CATEGORIES.map((c) => c.value),
  });
}

/**
 * POST /api/admin/additions  {id, name?, qty?, unit?, category?, matched_key?, sort_note?}
 * Sorts one addition. With matched_key (e.g. "food:rice", "gear:p024", "power:pw010") it is applied to that item.
 * Without one, the name is matched automatically; if nothing matches it goes to My Additions.
 */
export async function POST(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const body = (await request.json()) as Record<string, unknown>;
  const addition = await getAddition(String(body.id ?? ""));
  if (!addition || addition.householdId !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const store = await getStore();
  await revertMatch(store, addition, "your assistant");
  const name = typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 160) : addition.name;
  const qty = Number(body.qty ?? addition.qty) > 0 ? Number(body.qty ?? addition.qty) : 1;
  const unit = typeof body.unit === "string" ? body.unit.slice(0, 40) : addition.unit;
  const category = typeof body.category === "string" && ADD_CATEGORIES.some((c) => c.value === body.category) ? body.category : addition.category;
  const sortNote = typeof body.sort_note === "string" ? body.sort_note.slice(0, 500) : "Sorted by your assistant";
  const catalog = await catalogFor(addition.householdId);
  let entry = null;
  if (typeof body.matched_key === "string" && body.matched_key) {
    entry = catalog.find((e) => e.key === body.matched_key) ?? null;
    if (!entry) return NextResponse.json({ error: `No item ${body.matched_key} on this household's lists.` }, { status: 400 });
  } else if (name && body.matched_key !== null) {
    entry = matchItem(catalog, name, category);
  }
  if (!name && !entry) return NextResponse.json({ error: "Give it a name or a matched_key." }, { status: 400 });
  let message = "Moved to My Additions.";
  if (entry) message = await applyMatch(store, addition.householdId, entry, qty, null, "your assistant");
  await store.run(
    `UPDATE additions SET name = ?, qty = ?, unit = ?, category = ?, status = ?, matched_key = ?, matched_name = ?, matched_list = ?, sort_note = ?, updated_at = ? WHERE id = ?`,
    [name, qty, unit, category, entry ? "matched" : "added", entry?.key ?? null, entry?.name ?? null, entry?.list ?? null, sortNote, Date.now(), addition.id],
  );
  await store.run(
    "UPDATE purchases SET item_key = ?, item_name = ?, qty = ?, unit = ?, mark_key = ? WHERE addition_id = ?",
    [entry?.key ?? null, entry?.name ?? name, qty, unit, entry?.key ?? null, addition.id],
  );
  return NextResponse.json({ addition: await getAddition(addition.id), message });
}

/** DELETE /api/admin/additions?id=<id>  (reverses any list change it made) */
export async function DELETE(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const addition = await getAddition(new URL(request.url).searchParams.get("id") ?? "");
  if (!addition || addition.householdId !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const store = await getStore();
  await revertMatch(store, addition, "your assistant");
  await store.run("DELETE FROM additions WHERE id = ?", [addition.id]);
  await store.run("DELETE FROM purchases WHERE addition_id = ?", [addition.id]);
  return NextResponse.json({ ok: true });
}
