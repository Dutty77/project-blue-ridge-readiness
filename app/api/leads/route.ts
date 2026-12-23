import { NextResponse } from "next/server";
import { saveTourLead } from "@/lib/marketing-leads";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    consent?: boolean;
  };
  const result = await saveTourLead(body.email ?? "", body.consent === true);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ code: result.code, discountPercent: 15 });
}
