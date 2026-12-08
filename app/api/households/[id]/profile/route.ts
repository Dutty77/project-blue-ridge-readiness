import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { householdById, loadQuestions } from "@/lib/households";
import { answersFilled, type Answers } from "@/lib/question-schema";
import { memberFromRequest } from "@/lib/session";
import { withSeedAnswers } from "@/lib/seed-answers";

function storedAnswers(raw: string | undefined): Answers {
  if (!raw) return {};
  const data = JSON.parse(raw) as { answers?: Answers };
  if (data.answers && typeof data.answers === "object") return data.answers;
  return {};
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) {
    return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  }
  const store = await getStore();
  const row = await store.get("SELECT data, updated_by, updated_at FROM profiles WHERE household_id = ?", [
    id,
  ]);
  const answers = withSeedAnswers(id, storedAnswers(row ? String(row.data) : undefined), row?.updated_at ? Number(row.updated_at) : null);
  return NextResponse.json({
    answers,
    filled: answersFilled(loadQuestions(id), answers),
    updatedBy: row?.updated_by ? String(row.updated_by) : null,
    updatedAt: row?.updated_at ? Number(row.updated_at) : null,
  });
}

async function POST_impl(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!householdById(id)) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) {
    return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  }
  const body = (await request.json()) as { answers?: Answers; merge?: boolean };
  const answers = body.answers && typeof body.answers === "object" ? body.answers : {};
  const store = await getStore();
  const now = Date.now();
  if (body.merge === true) {
    // Partial save (the power planner): only the keys sent change; every other saved answer stays as it is.
    await store.run(
      `INSERT INTO profiles (household_id, data, updated_by, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(household_id) DO UPDATE SET data = json_patch(CASE WHEN json_valid(profiles.data) THEN profiles.data ELSE '{}' END, excluded.data), updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
      [id, JSON.stringify({ answers }), member.username, now],
    );
    const row = await store.get("SELECT data FROM profiles WHERE household_id = ?", [id]);
    const merged = withSeedAnswers(id, storedAnswers(row ? String(row.data) : undefined), now);
    return NextResponse.json({
      answers: merged,
      filled: answersFilled(loadQuestions(id), merged),
      updatedBy: member.username,
      updatedAt: now,
    });
  }
  await store.run(
    `INSERT INTO profiles (household_id, data, updated_by, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(household_id) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    [id, JSON.stringify({ answers }), member.username, now],
  );
  return NextResponse.json({
    answers,
    filled: answersFilled(loadQuestions(id), answers),
    updatedBy: member.username,
    updatedAt: now,
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return POST_impl(request, context);
  return idempotent(request, id, () => POST_impl(request, context));
}
