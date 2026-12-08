import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { householdById } from "@/lib/households";
import { hashPassword, newSessionId } from "@/lib/passwords";
import { sessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    username?: string;
    password?: string;
    familyCode?: string;
    householdId?: string;
  };
  const username = (body.username ?? "").trim();
  const password = body.password ?? "";
  const house = householdById(body.householdId ?? "");
  if (!house || (body.familyCode ?? "").trim().toLowerCase() !== house.code) {
    return NextResponse.json({ error: "That family code does not match this household." }, { status: 401 });
  }
  if (!/^[A-Za-z0-9]{3,20}$/.test(username)) {
    return NextResponse.json(
      { error: "Username needs 3 to 20 letters or numbers." },
      { status: 400 },
    );
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password needs at least 8 characters." }, { status: 400 });
  }
  const store = await getStore();
  const existing = await store.get("SELECT id FROM users WHERE username_lower = ?", [
    username.toLowerCase(),
  ]);
  if (existing) {
    return NextResponse.json({ error: "That username is already taken." }, { status: 409 });
  }
  await store.run(
    "INSERT INTO users (username, username_lower, password_hash, created_at, household_id) VALUES (?, ?, ?, ?, ?)",
    [username, username.toLowerCase(), hashPassword(password), Date.now(), house.id],
  );
  const created = await store.get("SELECT id, username FROM users WHERE username_lower = ?", [
    username.toLowerCase(),
  ]);
  const sessionId = newSessionId();
  await store.run("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", [
    sessionId,
    Number(created?.id),
    Date.now() + 1000 * 60 * 60 * 24 * 30,
  ]);
  const response = NextResponse.json({
    user: { username: String(created?.username), householdId: house.id },
  });
  response.headers.set("Set-Cookie", sessionCookie(sessionId, request));
  return response;
}
