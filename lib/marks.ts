import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Store } from "@/lib/db";

/** Households that share the livestock list with this one (from gear.json livestock.shared_with). */
export function livestockPartners(householdId: string): string[] {
  const file = path.join(process.cwd(), "data", "households", householdId, "gear.json");
  if (!existsSync(file)) return [];
  try {
    const gear = JSON.parse(readFileSync(file, "utf8")) as { livestock?: { shared_with?: string[] } };
    return Array.isArray(gear.livestock?.shared_with) ? gear.livestock!.shared_with! : [];
  } catch {
    return [];
  }
}

/** Flock and hive items are shared with partner households. Garden/homestead items (keys livestock:g…) are per household. */
export function livestockMarkTargets(householdId: string, key: string): string[] {
  if (!key.startsWith("livestock:")) return [householdId];
  const itemKey = key.slice("livestock:".length);
  if (itemKey.startsWith("g")) return [householdId];
  return [householdId, ...livestockPartners(householdId)];
}

export async function writeMark(
  store: Store,
  householdId: string,
  key: string,
  kind: "check" | "have",
  value: string,
  userId: number | null,
  username: string | null,
  at: number,
) {
  const targets = livestockMarkTargets(householdId, key);
  for (const house of targets) {
    await store.run(
      `INSERT INTO marks (household_id, key, kind, value, user_id, username, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(household_id, key) DO UPDATE SET
         kind = excluded.kind, value = excluded.value, user_id = excluded.user_id,
         username = excluded.username, updated_at = excluded.updated_at
       WHERE excluded.updated_at >= marks.updated_at`,
      [house, key, kind, value, userId, username, at],
    );
  }
}

export async function currentHave(store: Store, householdId: string, key: string): Promise<number> {
  const row = await store.get("SELECT value, kind FROM marks WHERE household_id = ? AND key = ?", [householdId, key]);
  if (!row || row.kind !== "have") return 0;
  return Number(row.value) || 0;
}
