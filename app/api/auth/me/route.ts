import { NextResponse } from "next/server";
import { publicUser } from "@/lib/public-user";
import { memberFromRequest } from "@/lib/session";

export async function GET(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ user: null }, { status: 401 });
  return NextResponse.json({ user: await publicUser(member) });
}
