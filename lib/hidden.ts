import { getStore, type Store } from "@/lib/db";
import { livestockMarkTargets } from "@/lib/marks";

/** "Don't need" items, per household. Keys are base list keys: food:x, health:x, gear:x, power:x, defense:x, livestock:x, dogfood:x, doghealth:x. */
export type HiddenItem = { key: string; name: string | null; by: string | null; at: number };

const KEY_RE = /^(food|health|gear|power|defense|livestock|seedbank|dogfood|doghealth):[\w.-]{1,80}$/;
export const validHiddenKey = (key: string) => KEY_RE.test(key);

export async function listHidden(householdId: string, store?: Store): Promise<HiddenItem[]> {
  const db = store ?? (await getStore());
  const rows = await db.all(
    "SELECT item_key, item_name, hidden_by, hidden_at FROM item_hidden WHERE household_id = ? ORDER BY hidden_at DESC",
    [householdId],
  );
  return rows.map((r) => ({
    key: String(r.item_key),
    name: r.item_name == null ? null : String(r.item_name),
    by: r.hidden_by == null ? null : String(r.hidden_by),
    at: Number(r.hidden_at),
  }));
}

export async function hiddenKeySet(householdId: string, store?: Store): Promise<Set<string>> {
  try {
    return new Set((await listHidden(householdId, store)).map((h) => h.key));
  } catch {
    return new Set();
  }
}

/** Flock and hive hides are shared with partner households; garden/homestead items stay per house. */
const targets = (householdId: string, key: string) => livestockMarkTargets(householdId, key);

export async function hideItem(householdId: string, key: string, name: string | null, by: string) {
  const store = await getStore();
  const at = Date.now();
  for (const house of targets(householdId, key)) {
    await store.run(
      `INSERT INTO item_hidden (household_id, item_key, item_name, hidden_by, hidden_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(household_id, item_key) DO UPDATE SET item_name = excluded.item_name, hidden_by = excluded.hidden_by, hidden_at = excluded.hidden_at`,
      [house, key, name, by, at],
    );
  }
  return at;
}

export async function unhideItem(householdId: string, key: string) {
  const store = await getStore();
  for (const house of targets(householdId, key)) {
    await store.run("DELETE FROM item_hidden WHERE household_id = ? AND item_key = ?", [house, key]);
  }
}

/** Map a marks key (weekly or dog-weekly) to the base key used for hiding. */
export function baseKeyForMark(markKey: string): string {
  let m = markKey.match(/^(food|health):\d+:(.+)$/);
  if (m) return `${m[1]}:${m[2]}`;
  m = markKey.match(/^(food|health)-dog:\d+:(.+)$/);
  if (m) return `${m[1] === "food" ? "dogfood" : "doghealth"}:${m[2]}`;
  m = markKey.match(/^pre:(gear|health):(.+)$/);
  if (m) return `${m[1]}:${m[2]}`;
  return markKey;
}
