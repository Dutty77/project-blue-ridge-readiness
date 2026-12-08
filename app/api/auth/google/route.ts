import { randomBytes } from "node:crypto";
import { connection, NextResponse } from "next/server";
import { appOrigin, googleEnabled } from "@/lib/accounts";
import { requestIsHttps } from "@/lib/session";

export const instant = false;

export async function GET(request: Request) {
  await connection();
  if (!googleEnabled()) {
    return NextResponse.json({ error: "Google sign-in is not configured.", enabled: false }, { status: 404 });
  }
  const state = randomBytes(16).toString("hex");
  const origin = appOrigin(request);
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: `${origin}/api/auth/google/callback`,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  const response = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  const secure = requestIsHttps(request) ? "; Secure" : "";
  response.headers.set(
    "Set-Cookie",
    `drp_oauth_state=${state}; HttpOnly; Path=/; SameSite=Lax; Max-Age=600${secure}`,
  );
  return response;
}
