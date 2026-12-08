import { NextResponse } from "next/server";
import { sendVerification, verifyEmailToken } from "@/lib/accounts";
import { publicUser } from "@/lib/public-user";
import { memberFromRequest, sessionCookie } from "@/lib/session";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; resend?: boolean };
  if (body.resend) {
    const member = await memberFromRequest(request);
    if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    await sendVerification(member.email, request);
    return NextResponse.json({
      ok: true,
      message: "If the account still needs confirmation, the link was written to the server console.",
    });
  }
  const result = await verifyEmailToken(body.token ?? "");
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const response = NextResponse.json({ user: await publicUser(result.user) });
  response.headers.set("Set-Cookie", sessionCookie(result.sessionId, request));
  return response;
}
