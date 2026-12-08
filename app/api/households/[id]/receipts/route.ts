import { idempotent } from "@/lib/idempotency";
import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { PHOTO_MAX_BYTES } from "@/lib/photo-size";
import { memberFromRequest } from "@/lib/session";
import { authorizeHousehold } from "@/lib/tenant";
import { featureResponse } from "@/lib/entitlements";
import { RECEIPT_COLUMNS, RECEIPT_MAX_IMAGES, deleteReceipt, getReceipt, rowToReceipt } from "@/lib/receipts";

type Ctx = { params: Promise<{ id: string }> };

async function guard(request: Request, id: string, mode: "read" | "write") {
  const access = await authorizeHousehold(request, id, mode);
  if (!access.ok) return { error: access.response };
  if (mode === "write") {
    const locked = await featureResponse(id, "receipts");
    if (locked) return { error: locked };
  }
  return { member: access.member };
}

/** GET  the household's receipts (newest first, no image data). */
export async function GET(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id, "read");
  if (g.error) return g.error;
  const store = await getStore();
  const rows = await store.all(`SELECT ${RECEIPT_COLUMNS} FROM receipts WHERE household_id = ? ORDER BY created_at DESC LIMIT 50`, [id]);
  return NextResponse.json({ receipts: rows.map(rowToReceipt) });
}

/** POST multipart: photos (1–12 files, each under the photo limit), store?, date? (YYYY-MM-DD). */
async function POST_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id, "write");
  if (g.error) return g.error;
  const member = g.member!;
  const form = await request.formData();
  const files = form.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (!files.length) return NextResponse.json({ error: "Add at least one photo of the receipt." }, { status: 400 });
  if (files.length > RECEIPT_MAX_IMAGES) {
    return NextResponse.json({ error: `Up to ${RECEIPT_MAX_IMAGES} photos per receipt.` }, { status: 400 });
  }
  if (files.some((f) => f.size > PHOTO_MAX_BYTES)) {
    return NextResponse.json({ error: "One of the photos is over 300 KB. Try that one again." }, { status: 400 });
  }
  const storeName = String(form.get("store") ?? "").trim().slice(0, 80);
  const dateRaw = String(form.get("date") ?? "").trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : "";
  const store = await getStore();
  const now = Date.now();
  const receiptId = randomBytes(12).toString("hex");
  let idx = 0;
  for (const file of files) {
    const image = Buffer.from(await file.arrayBuffer()).toString("base64");
    await store.run(
      `INSERT INTO receipt_images (id, receipt_id, household_id, idx, username, mime, image_base64, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [randomBytes(12).toString("hex"), receiptId, id, idx, member.username, file.type || "image/jpeg", image, now],
    );
    idx += 1;
  }
  await store.run(
    `INSERT INTO receipts (${RECEIPT_COLUMNS}) VALUES (?, ?, ?, ?, ?, 'pending', '', ?, ?, ?, NULL, NULL)`,
    [receiptId, id, member.username, storeName || null, date || null, idx, now, now],
  );
  return NextResponse.json({
    receipt: await getReceipt(store, receiptId),
    message: "Got it! Your assistant will add these items within a couple of hours.",
  });
}

/** DELETE ?id=  a family member can withdraw a receipt that is still pending or was unreadable. */
async function DELETE_impl(request: Request, context: Ctx) {
  const { id } = await context.params;
  const g = await guard(request, id, "write");
  if (g.error) return g.error;
  const store = await getStore();
  const receipt = await getReceipt(store, new URL(request.url).searchParams.get("id") ?? "");
  if (!receipt || receipt.householdId !== id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if (receipt.status === "done") return NextResponse.json({ error: "That receipt is already added. Fix single items instead." }, { status: 400 });
  await deleteReceipt(store, receipt, false, g.member!.username);
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request, context: Ctx) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return POST_impl(request, context);
  return idempotent(request, id, () => POST_impl(request, context));
}

export async function DELETE(request: Request, context: Ctx) {
  const { id } = (await context.params) as { id: string };
  const member = await memberFromRequest(request);
  if (!member || member.householdId !== id) return DELETE_impl(request, context);
  return idempotent(request, id, () => DELETE_impl(request, context));
}
