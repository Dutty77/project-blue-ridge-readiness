import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { authorizeHousehold } from "@/lib/tenant";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  const { id, photoId } = await context.params;
  const access = await authorizeHousehold(request, id, "read");
  if (!access.ok) return access.response;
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
  const access = await authorizeHousehold(request, id, "write");
  if (!access.ok) return access.response;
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
