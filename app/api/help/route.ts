import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { HELP_COLUMNS, rowToHelp } from "@/lib/help";
import { memberFromRequest } from "@/lib/session";

export async function GET(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const store = await getStore();
  const rows = await store.all(`SELECT ${HELP_COLUMNS} FROM help_questions WHERE household_id = ? ORDER BY created_at DESC`, [member.householdId]);
  const questions = rows.map(rowToHelp);
  const unread = questions.filter((q) => q.status === "answered" && !q.seenAt).length;
  return NextResponse.json({ questions, unread });
}

export async function POST(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { question?: string };
  const question = String(body.question ?? "").trim().slice(0, 2000);
  if (question.length < 3) return NextResponse.json({ error: "Type your question first." }, { status: 400 });
  const store = await getStore();
  const recent = await store.get(
    "SELECT COUNT(*) AS n FROM help_questions WHERE household_id = ? AND created_at > ?",
    [member.householdId, Date.now() - 24 * 3600 * 1000],
  );
  if (Number(recent?.n ?? 0) >= 30) return NextResponse.json({ error: "That's a lot of questions today. Your assistant will catch up tonight." }, { status: 429 });
  const id = randomBytes(10).toString("hex");
  await store.run(
    "INSERT INTO help_questions (id, household_id, username, question, created_at, status) VALUES (?, ?, ?, ?, ?, 'open')",
    [id, member.householdId, member.username, question, Date.now()],
  );
  const row = await store.get(`SELECT ${HELP_COLUMNS} FROM help_questions WHERE id = ?`, [id]);
  return NextResponse.json({ question: row ? rowToHelp(row) : null });
}
