import { NextResponse } from "next/server";
import { appOrigin, fetchGoogleProfile, googleEnabled, signInWithGoogleProfile } from "@/lib/accounts";
import { requestIsHttps, sessionCookie } from "@/lib/session";

function readState(request: Request): string {
  const raw = request.headers.get("cookie") ?? "";
  const match = raw.match(/(?:^|;\s*)drp_oauth_state=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

export async function GET(request: Request) {
  const origin = appOrigin(request);
  const fail = (reason: string) => NextResponse.redirect(`${origin}/login?error=${encodeURIComponent(reason)}`);
  if (!googleEnabled()) return fail("Google sign-in is not configured.");
  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  if (!code || !state || state !== readState(request)) return fail("Google sign-in could not be confirmed.");
  const profile = await fetchGoogleProfile(code, `${origin}/api/auth/google/callback`);
  if (!profile) return fail("Google did not return an account.");
  const result = await signInWithGoogleProfile(profile);
  if (!result.ok) return fail(result.error);
  const dest = result.user.onboardingComplete ? `/h/${result.user.householdId}` : "/onboarding";
  const response = NextResponse.redirect(`${origin}${dest}`);
  const secure = requestIsHttps(request) ? "; Secure" : "";
  response.headers.append("Set-Cookie", sessionCookie(result.sessionId, request));
  response.headers.append("Set-Cookie", `drp_oauth_state=; HttpOnly; Path=/; Max-Age=0${secure}`);
  return response;
}
