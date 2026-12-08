import { getStore, type Store } from "@/lib/db";

export type ItemNote = { note: string; price: number | null; by: string; at: number };

export async function listNotes(householdId: string, store?: Store): Promise<Record<string, ItemNote>> {
  const s = store ?? (await getStore());
  const rows = await s.all("SELECT key, note, price, username, updated_at FROM item_notes WHERE household_id = ?", [householdId]);
  const out: Record<string, ItemNote> = {};
  for (const r of rows) {
    out[String(r.key)] = {
      note: r.note ? String(r.note) : "",
      price: r.price === null || r.price === undefined || r.price === "" ? null : Number(r.price),
      by: r.username ? String(r.username) : "",
      at: Number(r.updated_at),
    };
  }
  return out;
}

export async function saveNote(store: Store, householdId: string, key: string, patch: { note?: string | null; price?: number | null }, username: string) {
  const prev = await store.get("SELECT note, price FROM item_notes WHERE household_id = ? AND key = ?", [householdId, key]);
  const note = patch.note !== undefined ? (patch.note ?? "").slice(0, 1000) : prev?.note ? String(prev.note) : "";
  const price = patch.price !== undefined ? patch.price : prev?.price === null || prev?.price === undefined ? null : Number(prev.price);
  if (!note && (price === null || price === undefined)) {
    await store.run("DELETE FROM item_notes WHERE household_id = ? AND key = ?", [householdId, key]);
    return;
  }
  await store.run(
    `INSERT INTO item_notes (household_id, key, note, price, username, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(household_id, key) DO UPDATE SET note = excluded.note, price = excluded.price, username = excluded.username, updated_at = excluded.updated_at`,
    [householdId, key, note, price, username, Date.now()],
  );
}
