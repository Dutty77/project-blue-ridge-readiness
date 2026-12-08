import { NextResponse } from "next/server";
import { sendPasswordReset } from "@/lib/accounts";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { email?: string };
  await sendPasswordReset(body.email ?? "", request);
  return NextResponse.json({
    ok: true,
    message: "If an account uses that email, a reset link was written to the server console.",
  });
}
