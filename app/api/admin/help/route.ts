import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { adminAuthorized } from "@/lib/admin";
import { HELP_COLUMNS, rowToHelp } from "@/lib/help";

const deny = () => NextResponse.json({ error: "Admin token required." }, { status: 401 });

/** GET /api/admin/help?status=open|answered|all&household=<id> */
export async function GET(request: Request) {
  if (!adminAuthorized(request)) return deny();
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "open";
  const household = url.searchParams.get("household");
  const where: string[] = [];
  const args: string[] = [];
  if (status !== "all") { where.push("status = ?"); args.push(status); }
  if (household) { where.push("household_id = ?"); args.push(household); }
  const store = await getStore();
  const rows = await store.all(
    `SELECT ${HELP_COLUMNS} FROM help_questions ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY created_at ASC`,
    args,
  );
  return NextResponse.json({ questions: rows.map(rowToHelp) });
}

/** POST /api/admin/help {id, answer}  — answers (or re-answers) a question. */
export async function POST(request: Request) {
  if (!adminAuthorized(request)) return deny();
  const body = (await request.json().catch(() => ({}))) as { id?: string; answer?: string };
  const answer = String(body.answer ?? "").trim().slice(0, 8000);
  if (!body.id || !answer) return NextResponse.json({ error: "Send id and answer." }, { status: 400 });
  const store = await getStore();
  const existing = await store.get("SELECT id FROM help_questions WHERE id = ?", [body.id]);
  if (!existing) return NextResponse.json({ error: "Not found." }, { status: 404 });
  await store.run(
    "UPDATE help_questions SET answer = ?, answered_at = ?, status = 'answered', seen_at = NULL WHERE id = ?",
    [answer, Date.now(), body.id],
  );
  const row = await store.get(`SELECT ${HELP_COLUMNS} FROM help_questions WHERE id = ?`, [body.id]);
  return NextResponse.json({ question: row ? rowToHelp(row) : null });
}

/** DELETE /api/admin/help?id=<id> */
export async function DELETE(request: Request) {
  if (!adminAuthorized(request)) return deny();
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const store = await getStore();
  await store.run("DELETE FROM help_questions WHERE id = ?", [id]);
  return NextResponse.json({ ok: true });
}
