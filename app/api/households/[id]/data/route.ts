import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { bearerToken, householdById, tokenMatches } from "@/lib/households";

const SLOTS = ["food", "health", "weeklyFood", "weeklyHealth", "gear", "stores", "meals", "plan"] as const;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!householdById(id)) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  if (!tokenMatches(id, bearerToken(request))) {
    return NextResponse.json({ error: "The read token is required." }, { status: 401 });
  }
  const body = (await request.json()) as {
    note?: string;
    food?: unknown;
    health?: unknown;
    weeklyFood?: unknown;
    weeklyHealth?: unknown;
    gear?: unknown;
    stores?: string;
    meals?: string;
    plan?: string;
  };
  const store = await getStore();
  const now = Date.now();
  const note = body.note ?? "";
  for (const slot of SLOTS) {
    const value = body[slot];
    if (value === undefined) continue;
    const text = typeof value === "string" ? value : JSON.stringify(value);
    await store.run(
      `INSERT INTO household_files (household_id, slot, body, note, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(household_id, slot) DO UPDATE SET
         body = excluded.body, note = excluded.note, updated_at = excluded.updated_at`,
      [id, slot, text, note, now],
    );
  }
  await store.run(
    `INSERT INTO household_updates (household_id, note, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(household_id) DO UPDATE SET note = excluded.note, updated_at = excluded.updated_at`,
    [id, note, now],
  );
  return NextResponse.json({ ok: true, updatedAt: now, note });
}
