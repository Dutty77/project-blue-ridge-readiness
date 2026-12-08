import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { clearCookie, readSessionId } from "@/lib/session";

export async function POST(request: Request) {
  const id = readSessionId(request);
  if (id) {
    const store = await getStore();
    await store.run("DELETE FROM sessions WHERE id = ?", [id]);
  }
  const response = NextResponse.json({ ok: true });
  response.headers.set("Set-Cookie", clearCookie(request));
  return response;
}
