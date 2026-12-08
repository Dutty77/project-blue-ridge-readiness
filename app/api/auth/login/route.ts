import { NextResponse } from "next/server";
import { signInWithPassword } from "@/lib/accounts";
import { publicUser } from "@/lib/public-user";
import { sessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: string; username?: string; password?: string };
  const result = await signInWithPassword(body.email ?? body.username ?? "", body.password ?? "");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const response = NextResponse.json({ user: await publicUser(result.user) });
  response.headers.set("Set-Cookie", sessionCookie(result.sessionId, request));
  return response;
}
