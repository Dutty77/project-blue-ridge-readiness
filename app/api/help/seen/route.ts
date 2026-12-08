import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { memberFromRequest } from "@/lib/session";

export async function POST(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const store = await getStore();
  await store.run(
    "UPDATE help_questions SET seen_at = ? WHERE household_id = ? AND status = 'answered' AND seen_at IS NULL",
    [Date.now(), member.householdId],
  );
  return NextResponse.json({ ok: true });
}
