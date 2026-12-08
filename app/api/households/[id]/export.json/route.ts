import { withSeedAnswers } from "@/lib/seed-answers";
import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { bearerToken, householdById, loadQuestions, tokenMatches } from "@/lib/households";
import { answersFilled, type Answers } from "@/lib/question-schema";
import { PURCHASE_COLUMNS, rowToPurchase } from "@/lib/purchases";
import { listHidden } from "@/lib/hidden";
import { listNotForUs } from "@/lib/not-for-us";
import { RECEIPT_COLUMNS, rowToReceipt } from "@/lib/receipts";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const house = householdById(id);
  if (!house) return NextResponse.json({ error: "Unknown household." }, { status: 404 });
  if (!tokenMatches(id, bearerToken(request))) {
    return NextResponse.json({ error: "The read token is required." }, { status: 401 });
  }
  const store = await getStore();
  const profileRow = await store.get(
    "SELECT data, updated_by, updated_at FROM profiles WHERE household_id = ?",
    [id],
  );
  const parsed = profileRow ? (JSON.parse(String(profileRow.data)) as { answers?: Answers }) : {};
  const answers = withSeedAnswers(
    id,
    parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {},
    profileRow?.updated_at ? Number(profileRow.updated_at) : null,
  ) as Answers;
  const marks = await store.all(
    "SELECT key, kind, value, username, updated_at FROM marks WHERE household_id = ?",
    [id],
  );
  const photos = await store.all(
    `SELECT id, item_key, note, quantity, status, review_note, username, created_at
     FROM photos WHERE household_id = ? ORDER BY created_at DESC`,
    [id],
  );
  const additions = await store.all(
    `SELECT id, username, name, qty, unit, category, note, status, matched_key, matched_name, sort_note, created_at, receipt_id, price, store, flagged, source,
       CASE WHEN image_base64 IS NULL OR image_base64 = '' THEN 0 ELSE 1 END AS has_photo
     FROM additions WHERE household_id = ? ORDER BY created_at DESC`,
    [id],
  );
  const purchases = await store.all(`SELECT ${PURCHASE_COLUMNS} FROM purchases WHERE household_id = ? ORDER BY purchased_at DESC`, [id]);
  const update = await store.get(
    "SELECT note, updated_at FROM household_updates WHERE household_id = ?",
    [id],
  );
  const hidden = await listHidden(id, store).catch(() => []);
  const notForUs = await listNotForUs(id, store).catch(() => []);
  const receipts = (await store.all(`SELECT ${RECEIPT_COLUMNS} FROM receipts WHERE household_id = ? ORDER BY created_at DESC`, [id])).map(rowToReceipt);
  const receiptCounts = new Map<string, number>();
  for (const row of additions) if (row.receipt_id) receiptCounts.set(String(row.receipt_id), (receiptCounts.get(String(row.receipt_id)) ?? 0) + 1);
  const token = house.readToken;
  return NextResponse.json({
    household: { id: house.id, name: house.name, place: house.place, people: house.people, pets: house.pets },
    answers,
    profile: answers,
    profileFilled: answersFilled(loadQuestions(id), answers),
    profileUpdatedBy: profileRow?.updated_by ? String(profileRow.updated_by) : null,
    profileUpdatedAt: profileRow?.updated_at ? Number(profileRow.updated_at) : null,
    checks: marks
      .filter((row) => row.kind === "check")
      .map((row) => ({
        key: String(row.key),
        on: String(row.value) === "1",
        by: row.username ? String(row.username) : null,
        at: Number(row.updated_at),
      })),
    inventory: marks
      .filter((row) => row.kind === "have")
      .map((row) => ({
        key: String(row.key),
        count: Number(row.value),
        by: row.username ? String(row.username) : null,
        at: Number(row.updated_at),
      })),
    photos: photos.map((row) => ({
      id: String(row.id),
      itemKey: row.item_key ? String(row.item_key) : null,
      note: row.note ? String(row.note) : "",
      quantity: row.quantity ? String(row.quantity) : "",
      status: String(row.status),
      reviewNote: row.review_note ? String(row.review_note) : "",
      by: row.username ? String(row.username) : null,
      at: Number(row.created_at),
      url: `/api/households/${id}/photos/${row.id}?token=${token}`,
    })),
    additions: additions.map((row) => ({
      id: String(row.id),
      name: row.name ? String(row.name) : "",
      qty: Number(row.qty ?? 1),
      unit: row.unit ? String(row.unit) : "",
      category: row.category ? String(row.category) : "",
      note: row.note ? String(row.note) : "",
      status: String(row.status),
      matchedKey: row.matched_key ? String(row.matched_key) : null,
      matchedName: row.matched_name ? String(row.matched_name) : null,
      sortNote: row.sort_note ? String(row.sort_note) : "",
      hasPhoto: Number(row.has_photo) === 1,
      by: row.username ? String(row.username) : null,
      at: Number(row.created_at),
      receiptId: row.receipt_id ? String(row.receipt_id) : null,
      price: row.price === null || row.price === undefined ? null : Number(row.price),
      store: row.store ? String(row.store) : "",
      flagged: Number(row.flagged ?? 0) === 1,
      source: row.source ? String(row.source) : null,
    })),
    receipts: receipts.map((r) => ({ ...r, itemCount: receiptCounts.get(r.id) ?? 0 })),
    purchases: purchases.map(rowToPurchase),
    hidden,
    notForUs,
    spreadsheet: {
      xlsx: `/api/households/${id}/inventory.xlsx`,
      csv: `/api/households/${id}/inventory.csv`,
      csvPurchases: `/api/households/${id}/inventory.csv?sheet=purchases`,
      csvAdded: `/api/households/${id}/inventory.csv?sheet=added`,
      csvRemoved: `/api/households/${id}/inventory.csv?sheet=removed`,
      auth: "Same read token (Authorization: Bearer)",
    },
    dataNote: update?.note ? String(update.note) : null,
    dataUpdatedAt: update?.updated_at ? Number(update.updated_at) : null,
  });
}
