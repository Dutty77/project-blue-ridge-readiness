import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { householdById } from "@/lib/households";
import { PHOTO_MAX_BYTES } from "@/lib/photo-size";
import { memberFromRequest } from "@/lib/session";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) {
    return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  }
  const itemKey = new URL(request.url).searchParams.get("itemKey");
  const store = await getStore();
  const rows = itemKey
    ? await store.all(
        `SELECT id, item_key, note, quantity, status, review_note, username, created_at
         FROM photos WHERE household_id = ? AND item_key = ? ORDER BY created_at DESC`,
        [id, itemKey],
      )
    : await store.all(
        `SELECT id, item_key, note, quantity, status, review_note, username, created_at
         FROM photos WHERE household_id = ? ORDER BY created_at DESC`,
        [id],
      );
  return NextResponse.json({
    photos: rows.map((row) => ({
      id: String(row.id),
      itemKey: row.item_key ? String(row.item_key) : null,
      note: row.note ? String(row.note) : "",
      quantity: row.quantity ? String(row.quantity) : "",
      status: String(row.status),
      reviewNote: row.review_note ? String(row.review_note) : "",
      by: row.username ? String(row.username) : "",
      at: Number(row.created_at),
    })),
  });
}

async function POST_impl(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!householdById(id)) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) {
    return NextResponse.json({ error: "Sign in to this household first." }, { status: 401 });
  }
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Choose a photo." }, { status: 400 });
  }
  if (file.size > PHOTO_MAX_BYTES) {
    return NextResponse.json({ error: "That photo is over 300 KB. Take it again a little closer." }, { status: 400 });
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const idValue = randomBytes(12).toString("hex");
  const itemKey = String(form.get("itemKey") ?? "").trim();
  const store = await getStore();
  const now = Date.now();
  await store.run(
    `INSERT INTO photos (id, household_id, item_key, note, quantity, status, review_note, username, created_at, mime, image_base64)
     VALUES (?, ?, ?, ?, ?, 'pending', '', ?, ?, 'image/jpeg', ?)`,
    [
      idValue,
      id,
      itemKey || null,
      String(form.get("note") ?? ""),
      String(form.get("quantity") ?? ""),
      member.username,
      now,
      bytes.toString("base64"),
    ],
  );
  return NextResponse.json({
    photo: {
      id: idValue,
      itemKey: itemKey || null,
      status: "pending",
      by: member.username,
      at: now,
      quantity: String(form.get("quantity") ?? ""),
      note: String(form.get("note") ?? ""),
    },
  });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return POST_impl(request, context);
  return idempotent(request, id, () => POST_impl(request, context));
}
