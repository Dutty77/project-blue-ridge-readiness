import { connection, NextResponse } from "next/server";
import { googleEnabled } from "@/lib/accounts";

export const instant = false;

export async function GET() {
  await connection();
  return NextResponse.json({ google: googleEnabled() });
}
