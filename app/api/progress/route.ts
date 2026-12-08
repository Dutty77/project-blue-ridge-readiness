import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import type { ProgressState } from "@/lib/progress";
import { memberFromRequest } from "@/lib/session";
import { DEMO_HOUSEHOLD_ID } from "@/lib/tenant";
import { writeMark } from "@/lib/marks";
import { catalogKeyForMark, logPurchase } from "@/lib/purchases";
import { buildCatalog } from "@/lib/catalog";
import { loadHouseholdBundle } from "@/lib/households";

function asState(
  rows: Array<Record<string, unknown>>,
): ProgressState {
  const state: ProgressState = { checks: {}, have: {} };
  for (const row of rows) {
    const key = String(row.key);
    const at = Number(row.updated_at);
    const by = row.username ? String(row.username) : undefined;
    if (row.kind === "check") {
      state.checks[key] = { v: String(row.value) === "1", at, by };
    } else if (row.kind === "have") {
      state.have[key] = { v: Number(row.value), at, by };
    }
  }
  return state;
}

export async function GET(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const store = await getStore();
  const rows = await store.all(
    "SELECT key, kind, value, username, updated_at FROM marks WHERE household_id = ?",
    [member.householdId],
  );
  return NextResponse.json(asState(rows));
}

export async function POST(request: Request) {
  const member = await memberFromRequest(request);
  if (!member) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (member.householdId === DEMO_HOUSEHOLD_ID) {
    return NextResponse.json({ error: "The demo household is a read-only sample." }, { status: 403 });
  }
  const body = (await request.json()) as ProgressState;
  const store = await getStore();
  const current = asState(
    await store.all(
      "SELECT key, kind, value, username, updated_at FROM marks WHERE household_id = ?",
      [member.householdId],
    ),
  );

  const turnedOn: string[] = [];
  const turnedOff: string[] = [];
  for (const [key, stamp] of Object.entries(body.checks ?? {})) {
    const previous = current.checks[key];
    if (previous && previous.at > stamp.at) continue;
    await writeMark(store, member.householdId, key, "check", stamp.v ? "1" : "0", member.id, member.username, stamp.at);
    if (stamp.v && !previous?.v) turnedOn.push(key);
    if (!stamp.v && previous?.v) turnedOff.push(key);
  }
  await logChecklistPurchases(member, turnedOn, turnedOff).catch(() => undefined);
  for (const [key, stamp] of Object.entries(body.have ?? {})) {
    const previous = current.have[key];
    if (previous && previous.at > stamp.at) continue;
    await writeMark(store, member.householdId, key, "have", String(stamp.v), member.id, member.username, stamp.at);
  }

  const rows = await store.all(
    "SELECT key, kind, value, username, updated_at FROM marks WHERE household_id = ?",
    [member.householdId],
  );
  return NextResponse.json(asState(rows));
}

const LOGGED_LISTS = new Set(["food", "health", "gear", "power", "defense", "livestock", "seedbank"]);

/** Checklist check-offs write a purchase row; unchecking removes it. Skips keys a deal or addition just logged. */
async function logChecklistPurchases(
  member: { householdId: string; username: string },
  on: string[],
  off: string[],
) {
  const store = await getStore();
  for (const key of off) {
    await store.run("DELETE FROM purchases WHERE household_id = ? AND mark_key = ? AND source = 'checklist'", [member.householdId, key]);
  }
  const wanted = on.filter((key) => LOGGED_LISTS.has(key.split(":")[0]));
  if (!wanted.length) return;
  const bundle = await loadHouseholdBundle(member.householdId);
  if (!bundle) return;
  const catalog = new Map(buildCatalog(bundle).map((entry) => [entry.key, entry]));
  for (const key of wanted) {
    const entry = catalog.get(catalogKeyForMark(key));
    if (!entry) continue;
    const recent = await store.get(
      "SELECT id FROM purchases WHERE household_id = ? AND mark_key = ? AND purchased_at > ?",
      [member.householdId, key, Date.now() - 10 * 60 * 1000],
    );
    if (recent) continue;
    await logPurchase(store, {
      householdId: member.householdId,
      username: member.username,
      itemKey: entry.key,
      itemName: entry.name,
      qty: null,
      source: "checklist",
      markKey: key,
    });
  }
}
