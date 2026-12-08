import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { bearerToken, tokenMatches } from "@/lib/households";
import { memberFromRequest } from "@/lib/session";

async function allowed(request: Request, id: string): Promise<boolean> {
  if (tokenMatches(id, bearerToken(request))) return true;
  const member = await memberFromRequest(request);
  return Boolean(member && member.householdId === id);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  const { id, photoId } = await context.params;
  if (!(await allowed(request, id))) {
    return NextResponse.json({ error: "Not allowed." }, { status: 401 });
  }
  const store = await getStore();
  const row = await store.get(
    "SELECT mime, image_base64 FROM photos WHERE id = ? AND household_id = ?",
    [photoId, id],
  );
  if (!row) return NextResponse.json({ error: "Photo not found." }, { status: 404 });
  const bytes = Buffer.from(String(row.image_base64), "base64");
  return new NextResponse(new Uint8Array(bytes), {
    headers: { "content-type": String(row.mime || "image/jpeg"), "cache-control": "private, max-age=3600" },
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  const { id, photoId } = await context.params;
  if (!tokenMatches(id, bearerToken(request))) {
    return NextResponse.json({ error: "The read token is required to review a photo." }, { status: 401 });
  }
  const body = (await request.json()) as { status?: string; note?: string };
  if (body.status !== "confirmed" && body.status !== "rejected") {
    return NextResponse.json({ error: "Status must be confirmed or rejected." }, { status: 400 });
  }
  const store = await getStore();
  await store.run(
    "UPDATE photos SET status = ?, review_note = ? WHERE id = ? AND household_id = ?",
    [body.status, body.note ?? "", photoId, id],
  );
  return NextResponse.json({ ok: true, status: body.status });
}
