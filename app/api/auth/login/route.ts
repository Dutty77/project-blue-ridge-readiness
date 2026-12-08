import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { newSessionId, verifyPassword } from "@/lib/passwords";
import { sessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const body = (await request.json()) as { username?: string; password?: string };
  const username = (body.username ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const store = await getStore();
  const row = await store.get(
    "SELECT id, username, password_hash, household_id FROM users WHERE username_lower = ?",
    [username],
  );
  const hash = row ? String(row.password_hash) : "";
  if (!row || !verifyPassword(password, hash)) {
    return NextResponse.json(
      { error: "That username or password does not match." },
      { status: 401 },
    );
  }
  const sessionId = newSessionId();
  await store.run("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", [
    sessionId,
    Number(row.id),
    Date.now() + 1000 * 60 * 60 * 24 * 30,
  ]);
  const response = NextResponse.json({
    user: {
      username: String(row.username),
      householdId: String(row.household_id ?? "demo"),
    },
  });
  response.headers.set("Set-Cookie", sessionCookie(sessionId, request));
  return response;
}
