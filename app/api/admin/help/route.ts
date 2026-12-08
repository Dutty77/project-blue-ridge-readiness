import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { ownerOrDeny } from "@/lib/admin";
import { HELP_COLUMNS, rowToHelp } from "@/lib/help";

/** GET /api/admin/help?status=open|answered|all  Owner's household only. */
export async function GET(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "open";
  const requested = url.searchParams.get("household");
  if (requested && requested !== owner.householdId) {
    return NextResponse.json({ error: "That household belongs to another account." }, { status: 403 });
  }
  const where: string[] = ["household_id = ?"];
  const args: string[] = [owner.householdId];
  if (status !== "all") { where.push("status = ?"); args.push(status); }
  const store = await getStore();
  const rows = await store.all(
    `SELECT ${HELP_COLUMNS} FROM help_questions ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at ASC`,
    args,
  );
  return NextResponse.json({ questions: rows.map(rowToHelp) });
}

/** POST /api/admin/help {id, answer}  — answers (or re-answers) a question. */
export async function POST(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const body = (await request.json().catch(() => ({}))) as { id?: string; answer?: string };
  const answer = String(body.answer ?? "").trim().slice(0, 8000);
  if (!body.id || !answer) return NextResponse.json({ error: "Send id and answer." }, { status: 400 });
  const store = await getStore();
  const existing = await store.get("SELECT id, household_id FROM help_questions WHERE id = ?", [body.id]);
  if (!existing || String(existing.household_id) !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await store.run(
    "UPDATE help_questions SET answer = ?, answered_at = ?, status = 'answered', seen_at = NULL WHERE id = ?",
    [answer, Date.now(), body.id],
  );
  const row = await store.get(`SELECT ${HELP_COLUMNS} FROM help_questions WHERE id = ?`, [body.id]);
  return NextResponse.json({ question: row ? rowToHelp(row) : null });
}

/** DELETE /api/admin/help?id=<id> */
export async function DELETE(request: Request) {
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const store = await getStore();
  const existing = await store.get("SELECT household_id FROM help_questions WHERE id = ?", [id]);
  if (!existing || String(existing.household_id) !== owner.householdId) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await store.run("DELETE FROM help_questions WHERE id = ? AND household_id = ?", [id, owner.householdId]);
  return NextResponse.json({ ok: true });
}
