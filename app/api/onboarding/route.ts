import { NextResponse } from "next/server";
import { saveOnboarding, type OnboardingInput } from "@/lib/accounts";
import { publicUser } from "@/lib/public-user";
import { memberFromRequest } from "@/lib/session";

export async function POST(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (member.householdId === "demo") {
    return NextResponse.json({ error: "The demo household is a read-only sample." }, { status: 403 });
  }
  const body = (await request.json().catch(() => ({}))) as OnboardingInput;
  const result = await saveOnboarding(member, body);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ user: await publicUser(result.user) });
}
