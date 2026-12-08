import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { getStore } from "@/lib/db";
import type { ResolvedLocation } from "@/lib/location";

type Store = Awaited<ReturnType<typeof getStore>>;

export async function recordLocationRequest(
  store: Store,
  opts: { householdId: string; loc: ResolvedLocation; requestedBy: string },
): Promise<void> {
  if (!opts.loc.pending || opts.loc.knownArea) return;
  const now = Date.now();
  const city = opts.loc.city || "";
  const state = opts.loc.state || "";
  const zip = opts.loc.zip || "";
  const place = opts.loc.place || "";
  try {
    const existing = await store.get(
      "SELECT id FROM location_requests WHERE household_id = ? AND ifnull(city,'') = ? AND ifnull(state,'') = ? AND ifnull(zip,'') = ? AND status = 'pending' LIMIT 1",
      [opts.householdId, city, state, zip],
    );
    if (!existing) {
      await store.run(
        "INSERT INTO location_requests (household_id, city, state, zip, place, requested_by, requested_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')",
        [opts.householdId, city, state, zip, place, opts.requestedBy, now],
      );
    }
  } catch (err) {
    // Table may not exist on a very old process; migrate() should have created it.
    console.error("location_requests insert failed", err);
  }
  appendJsonFile({
    household_id: opts.householdId,
    city, state, zip, place,
    requested_by: opts.requestedBy,
    requested_at: now,
    status: "pending",
  });
}

function appendJsonFile(row: Record<string, unknown>) {
  const file = path.join(process.cwd(), "data", "shared", "location-requests.json");
  try {
    const dir = path.dirname(file);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    let list: unknown[] = [];
    if (existsSync(file)) {
      try { list = JSON.parse(readFileSync(file, "utf8")) as unknown[]; if (!Array.isArray(list)) list = []; } catch { list = []; }
    }
    const key = `${row.household_id}|${row.city}|${row.state}|${row.zip}`;
    const has = list.some((r) => {
      if (!r || typeof r !== "object") return false;
      const o = r as Record<string, unknown>;
      return `${o.household_id}|${o.city}|${o.state}|${o.zip}` === key && o.status === "pending";
    });
    if (has) return;
    list.push(row);
    writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
  } catch {
    // Vercel and other read-only deploys cannot persist this file; the DB row is the source of truth.
  }
}
