import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { loadQuestions } from "@/lib/households";
import { answersFilled, type Answers } from "@/lib/question-schema";
import { memberFromRequest } from "@/lib/session";
import { authorizeHousehold } from "@/lib/tenant";
import { withSeedAnswers } from "@/lib/seed-answers";
import { isPendingRequest, resolveLocation } from "@/lib/location";
import { recordLocationRequest } from "@/lib/location-requests";

function storedAnswers(raw: string | undefined): Answers {
  if (!raw) return {};
  const data = JSON.parse(raw) as { answers?: Answers };
  if (data.answers && typeof data.answers === "object") return data.answers;
  return {};
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "read");
  if (!access.ok) return access.response;
  const store = await getStore();
  const row = await store.get("SELECT data, updated_by, updated_at FROM profiles WHERE household_id = ?", [
    id,
  ]);
  const answers = withSeedAnswers(id, storedAnswers(row ? String(row.data) : undefined), row?.updated_at ? Number(row.updated_at) : null);
  return NextResponse.json({
    answers,
    filled: answersFilled(loadQuestions(id, answers), answers),
    updatedBy: row?.updated_by ? String(row.updated_by) : null,
    updatedAt: row?.updated_at ? Number(row.updated_at) : null,
  });
}

async function maybeRecordLocation(store: Awaited<ReturnType<typeof getStore>>, id: string, answers: Answers, requestedBy: string) {
  const loc = resolveLocation(id, answers);
  if (isPendingRequest(loc)) {
    await recordLocationRequest(store, { householdId: id, loc, requestedBy });
  }
}

async function POST_impl(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
  const member = access.member;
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
    await maybeRecordLocation(store, id, merged, member.username);
    return NextResponse.json({
      answers: merged,
      filled: answersFilled(loadQuestions(id, merged), merged),
      updatedBy: member.username,
      updatedAt: now,
    });
  }
  await store.run(
    `INSERT INTO profiles (household_id, data, updated_by, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(household_id) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    [id, JSON.stringify({ answers }), member.username, now],
  );
  await maybeRecordLocation(store, id, answers, member.username);
  return NextResponse.json({
    answers,
    filled: answersFilled(loadQuestions(id, answers), answers),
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
