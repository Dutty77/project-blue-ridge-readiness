import { NextResponse } from "next/server";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { ownerOrDeny } from "@/lib/admin";
import { getStore } from "@/lib/db";
import { householdById } from "@/lib/households";
import { computeLeaderboard, ensureLeaderboardTables, loadSettings, saveSettings } from "@/lib/leaderboard";
import type { LeaderboardSettings } from "@/lib/leaderboard-config";

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/** GET /api/admin/leaderboard[?asof=YYYY-MM-DD]  Settings, the claimed "first to finish" rows, and the current standings. */
export async function GET(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const store = await getStore();
  const settings = await loadSettings(store);
  const firsts = await store.all("SELECT season_id, category, household_id, achieved_at FROM leaderboard_firsts ORDER BY achieved_at");
  // ?asof=2027-02-10 shows the board as of that day, without recording anything (for checking streaks and the season dates).
  const asof = new URL(request.url).searchParams.get("asof");
  const now = asof && isDate(asof) ? Date.parse(`${asof}T12:00:00-05:00`) : undefined;
  const data = await computeLeaderboard({ record: false, now });
  return NextResponse.json({ settings, firsts, standings: data.standings.map((s) => ({ id: s.id, rank: s.rank, planPct: s.planPct, points: s.points, categories: s.categories })), phase: data.phase });
}

/**
 * PUT /api/admin/leaderboard  { prize?, seasonName?, seasonId?, seasonStart?, seasonEnd?, finishDate?, winner? }
 * Send only what changes. winner is a household id, or null to go back to the automatic winner. A blank prize goes back to the default text.
 */
export async function PUT(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const body = (await request.json().catch(() => null)) as Partial<Record<keyof LeaderboardSettings, unknown>> | null;
  if (!body || typeof body !== "object") return NextResponse.json({ error: "JSON body required." }, { status: 400 });
  const store = await getStore();
  const current = await loadSettings(store);
  const next: LeaderboardSettings = { ...current };
  if (body.prize !== undefined) {
    if (typeof body.prize !== "string") return NextResponse.json({ error: "prize must be text." }, { status: 400 });
    next.prize = body.prize.trim().slice(0, 300) || "Prize to be announced";
  }
  for (const key of ["seasonName", "seasonId"] as const) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "string" || !(body[key] as string).trim()) return NextResponse.json({ error: `${key} must be text.` }, { status: 400 });
      next[key] = (body[key] as string).trim().slice(0, 120);
    }
  }
  for (const key of ["seasonStart", "seasonEnd", "finishDate"] as const) {
    if (body[key] !== undefined) {
      if (!isDate(body[key])) return NextResponse.json({ error: `${key} must look like 2027-06-30.` }, { status: 400 });
      next[key] = body[key] as string;
    }
  }
  if (body.winner !== undefined) {
    if (body.winner !== null && (typeof body.winner !== "string" || (body.winner !== owner.householdId && !householdById(body.winner)))) return NextResponse.json({ error: "winner must be a household id or null." }, { status: 400 });
    next.winner = body.winner as string | null;
  }
  if (next.seasonEnd < next.seasonStart) return NextResponse.json({ error: "seasonEnd is before seasonStart." }, { status: 400 });
  await saveSettings(store, next);
  return NextResponse.json({ settings: next });
}

/**
 * DELETE /api/admin/leaderboard?reset=settings|firsts|snapshots|final
 * Test cleanup and fresh starts. settings: back to the defaults. firsts: forget who finished a category first (this season, or season_id=...).
 */
export async function DELETE(request: Request) {
  if (!SHOW_LEADERBOARD) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const owner = await ownerOrDeny(request);
  if (owner instanceof NextResponse) return owner;
  const url = new URL(request.url);
  const reset = url.searchParams.get("reset");
  const store = await getStore();
  await ensureLeaderboardTables(store);
  if (reset === "settings") await store.run("DELETE FROM leaderboard_settings WHERE key = 'settings'");
  else if (reset === "firsts") {
    const season = url.searchParams.get("season_id") ?? (await loadSettings(store)).seasonId;
    await store.run("DELETE FROM leaderboard_firsts WHERE season_id = ?", [season]);
  } else if (reset === "snapshots") await store.run("DELETE FROM leaderboard_snapshots");
  else if (reset === "final") await store.run("DELETE FROM leaderboard_settings WHERE key LIKE 'final:%'");
  else return NextResponse.json({ error: "reset must be settings, firsts, snapshots or final." }, { status: 400 });
  return NextResponse.json({ ok: true, reset });
}
