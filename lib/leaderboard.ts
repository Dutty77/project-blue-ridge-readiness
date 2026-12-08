import { getStore, type Store } from "@/lib/db";
import { HOUSEHOLDS, loadHouseholdBundle, type HouseholdBundle } from "@/lib/households";
import { hiddenKeySet } from "@/lib/hidden";
import { addDays, nyToday, PLAN_START, weekForDate } from "@/lib/dates";
import { DEFAULT_SETTINGS, HOUSE_FLAIR, SCORING, type LeaderboardSettings } from "@/lib/leaderboard-config";

/**
 * Leaderboard scoring. Everything returned from here is an aggregate (percentages and points).
 * Nothing about what a household owns, takes, or logs leaves this file except counts.
 */

export type CategoryId = "food" | "health" | "gear" | "water";
const CATEGORY_LABEL: Record<CategoryId, string> = { food: "Food", health: "Health", gear: "Gear", water: "Water" };
const CATEGORY_ORDER: CategoryId[] = ["food", "health", "gear", "water"];

export type CategoryScore = { id: CategoryId; label: string; pct: number; items: number; finished: boolean };
export type Badge = { id: string; label: string; icon: string };

export type HouseStanding = {
  id: string;
  name: string;
  mascot: string;
  color: string;
  dogs: Array<{ name: string; emoji: string }>;
  rank: number;
  /** Another house has exactly the same points. */
  tied: boolean;
  planPct: number;
  categories: CategoryScore[];
  points: { plan: number; logging: number; streak: number; first: number; total: number };
  streakWeeks: number;
  itemsLogged: number;
  receiptsLogged: number;
  firsts: CategoryId[];
  badges: Badge[];
  /** Change in total points over the last 7 days, or null until a week of history exists. */
  moved: number | null;
  movedPct: number | null;
};

export type LeaderboardData = {
  asOf: number;
  today: string;
  phase: "warmup" | "live" | "over";
  settings: LeaderboardSettings;
  seasonLabel: string;
  winnerId: string | null;
  standings: HouseStanding[];
  paceTodayPct: number;
  daysToFinish: number;
  historyStartedOn: string | null;
};

type Row = Record<string, unknown>;
type Item = Record<string, unknown>;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function healthTarget(item: Item): number {
  for (const key of ["year_qty_for_3", "year_qty", "year_qty_for_2"]) if (item[key] != null) return num(item[key]);
  return 0;
}

type Line = { key: string; weight: number; frac: (marks: Map<string, Row>) => number };

function haveLine(key: string, target: number, cost: number): Line {
  return {
    key,
    weight: cost,
    frac: (marks) => {
      const row = marks.get(key);
      if (!row || row.kind !== "have") return 0;
      return Math.min(1, num(row.value) / target);
    },
  };
}

function checkLine(key: string, cost: number): Line {
  return {
    key,
    weight: cost,
    frac: (marks) => {
      const row = marks.get(key);
      return row && row.kind === "check" && String(row.value) === "1" ? 1 : 0;
    },
  };
}

/** Items with no price count at the average price of their list, so a few unpriced lines do not distort the weights. */
function withWeights(lines: Array<Omit<Line, "weight"> & { cost: number | null }>): Line[] {
  const priced = lines.filter((l) => l.cost && l.cost > 0);
  const avg = priced.length ? priced.reduce((s, l) => s + (l.cost as number), 0) / priced.length : 1;
  return lines.map((l) => ({ key: l.key, frac: l.frac, weight: l.cost && l.cost > 0 ? l.cost : avg }));
}

function buildLines(bundle: HouseholdBundle, hidden: Set<string>): Record<CategoryId, Line[]> {
  const out: Record<CategoryId, Line[]> = { food: [], health: [], gear: [], water: [] };
  const food = (bundle.food as { categories?: Array<{ category: string; items: Item[] }> }).categories ?? [];
  const foodLines: Array<Omit<Line, "weight"> & { cost: number | null }> = [];
  for (const category of food) {
    const prefix = category.category.startsWith("Dog") ? "dogfood" : "food";
    for (const item of category.items) {
      const packs = num(item.packs_needed);
      const key = `${prefix}:${item.key}`;
      if (!packs || hidden.has(key)) continue;
      const line = haveLine(key, packs, 0);
      foodLines.push({ key, frac: line.frac, cost: num(item.est_year_cost) });
    }
  }
  out.food = withWeights(foodLines);

  const healthLines: Array<Omit<Line, "weight"> & { cost: number | null }> = [];
  const health = bundle.health as { categories?: Array<{ items: Item[] }>; dog?: { items?: Item[] } };
  for (const category of health.categories ?? []) {
    for (const item of category.items) {
      const target = healthTarget(item);
      const key = `health:${item.key}`;
      if (!target || hidden.has(key)) continue;
      healthLines.push({ key, frac: haveLine(key, target, 0).frac, cost: num(item.est_year_cost) });
    }
  }
  for (const item of health.dog?.items ?? []) {
    const target = healthTarget(item) || num(item.packs_needed);
    const key = `doghealth:${item.key}`;
    if (!target || hidden.has(key)) continue;
    healthLines.push({ key, frac: haveLine(key, target, 0).frac, cost: num(item.est_year_cost) });
  }
  out.health = withWeights(healthLines);

  // Gear: this house's own gear list, priced lines only. The "Water" category is scored on its own.
  const gearLines: Array<Omit<Line, "weight"> & { cost: number | null }> = [];
  const waterLines: Array<Omit<Line, "weight"> & { cost: number | null }> = [];
  const gear = bundle.gear as { categories?: Array<{ category: string; items: Item[] }> } | null;
  for (const category of gear?.categories ?? []) {
    const isWater = /^water$/i.test(category.category.trim());
    for (const item of category.items) {
      const key = `gear:${item.key}`;
      const cost = num(item.est_cost);
      if (!cost || item.already_have === true || hidden.has(key)) continue;
      (isWater ? waterLines : gearLines).push({ key, frac: checkLine(key, 0).frac, cost });
    }
  }
  out.gear = withWeights(gearLines);
  out.water = withWeights(waterLines);
  return out;
}

function scoreCategories(lines: Record<CategoryId, Line[]>, marks: Map<string, Row>): CategoryScore[] {
  const out: CategoryScore[] = [];
  for (const id of CATEGORY_ORDER) {
    const set = lines[id];
    if (set.length < SCORING.minCategoryItems) continue;
    const total = set.reduce((s, l) => s + l.weight, 0);
    const done = set.reduce((s, l) => s + l.weight * l.frac(marks), 0);
    const pct = total ? (done / total) * 100 : 0;
    out.push({ id, label: CATEGORY_LABEL[id], pct: Math.round(pct * 10) / 10, items: set.length, finished: pct >= 99.999 });
  }
  return out;
}

/**
 * Consecutive plan weeks (ending this week, or last week if this one has no tick yet) with at least one weekly-checklist box ticked.
 * Weeks where the house's weekly lists are empty (the budget skips a week) neither add to the streak nor break it.
 */
function streakWeeks(marks: Row[], currentWeek: number, started: boolean, activeWeeks: Set<number>): number {
  if (!started) return 0;
  const ticked = new Set<number>();
  for (const row of marks) {
    if (row.kind !== "check" || String(row.value) !== "1") continue;
    const parts = String(row.key).split(":");
    if ((parts[0] === "food" || parts[0] === "health") && parts.length >= 3 && /^\d+$/.test(parts[1])) ticked.add(Number(parts[1]));
  }
  let w = activeWeeks.has(currentWeek) && !ticked.has(currentWeek) ? currentWeek - 1 : currentWeek;
  let n = 0;
  while (w >= 1) {
    if (!activeWeeks.has(w)) {
      w -= 1;
      continue;
    }
    if (!ticked.has(w)) break;
    n += 1;
    w -= 1;
  }
  return n;
}

function activeWeekSet(bundle: HouseholdBundle): Set<number> {
  const out = new Set<number>();
  for (const file of [bundle.weeklyFood, bundle.weeklyHealth] as Array<{ weeks?: Array<{ week: number; items?: unknown[] }> }>) {
    for (const w of file.weeks ?? []) if ((w.items?.length ?? 0) > 0) out.add(Number(w.week));
  }
  return out;
}

let ready: Promise<void> | null = null;
/** Additive tables only. Safe to run against the live database. */
export function ensureLeaderboardTables(store: Store): Promise<void> {
  if (!ready) {
    ready = (async () => {
      await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)`);
      await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_firsts (season_id TEXT NOT NULL, category TEXT NOT NULL, household_id TEXT NOT NULL, achieved_at INTEGER NOT NULL, PRIMARY KEY (season_id, category))`);
      await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_snapshots (household_id TEXT NOT NULL, day TEXT NOT NULL, plan_pct REAL NOT NULL, points INTEGER NOT NULL, PRIMARY KEY (household_id, day))`);
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export async function loadSettings(store: Store): Promise<LeaderboardSettings> {
  await ensureLeaderboardTables(store);
  const row = await store.get("SELECT value FROM leaderboard_settings WHERE key = 'settings'");
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(String(row.value)) as Partial<LeaderboardSettings>) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(store: Store, settings: LeaderboardSettings) {
  await ensureLeaderboardTables(store);
  await store.run(
    `INSERT INTO leaderboard_settings (key, value, updated_at) VALUES ('settings', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [JSON.stringify(settings), Date.now()],
  );
}

const COLORS = ["#3f6b4a", "#b5653a", "#2f5d73", "#6b4a3f", "#3f5d6b", "#6b3f5d"];

function colorFor(seed: string): string {
  let n = 0;
  for (const char of seed) n = (n + char.charCodeAt(0)) % COLORS.length;
  return COLORS[n] ?? COLORS[0];
}

const DAY = 86_400_000;

export async function computeLeaderboard(options: { now?: number; record?: boolean; households?: Array<{ id: string; displayName: string }> } = {}): Promise<LeaderboardData> {
  const store = await getStore();
  const now = options.now ?? Date.now();
  const recordFirsts = options.record !== false && !options.households;
  const recordSnapshots = options.record !== false;
  const settings = await loadSettings(store);
  const today = nyToday(new Date(now));
  const phase: LeaderboardData["phase"] = today < settings.seasonStart ? "warmup" : today > settings.seasonEnd ? "over" : "live";
  const { week, phase: planPhase } = weekForDate(today);
  const started = today >= PLAN_START && planPhase !== "before";
  const weekAgo = now - 7 * DAY;

  const scoped = options.households;
  const firstsRows = scoped ? [] : await store.all("SELECT category, household_id FROM leaderboard_firsts WHERE season_id = ?", [settings.seasonId]);
  const firstsOwner = new Map<string, string>(firstsRows.map((r) => [String(r.category), String(r.household_id)]));

  type Partial = Omit<HouseStanding, "rank" | "tied" | "points" | "badges" | "moved" | "movedPct" | "firsts"> & { logging: number };
  const partials: Partial[] = [];
  const houses = scoped ?? HOUSEHOLDS.map((house) => ({ id: house.id, displayName: "" }));
  for (const house of houses) {
    const bundle = await loadHouseholdBundle(house.id);
    if (!bundle) continue;
    const hidden = await hiddenKeySet(house.id, store);
    const marksRows = await store.all("SELECT key, kind, value FROM marks WHERE household_id = ?", [house.id]);
    const marks = new Map<string, Row>(marksRows.map((r) => [String(r.key), r]));
    const categories = scoreCategories(buildLines(bundle, hidden), marks);
    const planPct = categories.length ? Math.round((categories.reduce((s, c) => s + c.pct, 0) / categories.length) * 10) / 10 : 0;

    const bought = await store.all(
      "SELECT COUNT(DISTINCT LOWER(item_name)) AS n FROM purchases WHERE household_id = ? AND purchased_at >= ?",
      [house.id, weekAgo],
    );
    const receipts = await store.all(
      "SELECT COUNT(*) AS n FROM receipts WHERE household_id = ? AND created_at >= ? AND status <> 'unreadable'",
      [house.id, weekAgo],
    );
    const itemsLogged = num(bought[0]?.n);
    const receiptsLogged = num(receipts[0]?.n);
    const flair = scoped ? undefined : HOUSE_FLAIR.find((f) => f.id === house.id);
    partials.push({
      id: house.id,
      name: scoped ? house.displayName : flair?.name ?? bundle.meta.name,
      mascot: flair?.mascot ?? "",
      color: flair?.color ?? colorFor(scoped ? house.displayName : house.id),
      dogs: flair?.dogs ?? [],
      planPct,
      categories,
      streakWeeks: streakWeeks(marksRows, week, started, activeWeekSet(bundle)),
      itemsLogged,
      receiptsLogged,
      logging: Math.min(itemsLogged, SCORING.maxItemsLogged) * SCORING.perItemLogged + Math.min(receiptsLogged, SCORING.maxReceipts) * SCORING.perReceipt,
    });
  }

  // First to finish a category: recorded once the season is on, and kept even if a box is unticked later.
  if (recordFirsts && phase === "live") {
    for (const p of partials) {
      for (const c of p.categories) {
        if (c.finished && !firstsOwner.has(c.id)) {
          await store.run("INSERT OR IGNORE INTO leaderboard_firsts (season_id, category, household_id, achieved_at) VALUES (?, ?, ?, ?)", [settings.seasonId, c.id, p.id, now]);
          firstsOwner.set(c.id, p.id);
        }
      }
    }
  }

  const standings: HouseStanding[] = partials.map((p) => {
    const firsts = [...firstsOwner.entries()].filter(([, owner]) => owner === p.id).map(([cat]) => cat as CategoryId);
    const plan = Math.round(p.planPct * SCORING.pointsPerPercent);
    const streak = Math.min(p.streakWeeks, SCORING.maxStreakWeeks) * SCORING.perStreakWeek;
    const first = firsts.length * SCORING.firstToFinish;
    const points = { plan, logging: p.logging, streak, first, total: plan + p.logging + streak + first };
    const badges: Badge[] = [];
    for (const c of p.categories) if (c.finished) badges.push({ id: `done-${c.id}`, label: `${c.label} done`, icon: "check" });
    for (const cat of firsts) badges.push({ id: `first-${cat}`, label: `First to finish ${CATEGORY_LABEL[cat]}`, icon: "trophy" });
    if (p.streakWeeks >= 2) badges.push({ id: "streak", label: `${p.streakWeeks}-week streak`, icon: "cal" });
    if (p.itemsLogged >= 5) badges.push({ id: "logger", label: "Busy shopper", icon: "receipt" });
    if (p.receiptsLogged >= 1) badges.push({ id: "receipt", label: "Receipt hero", icon: "receipt" });
    if (p.planPct >= 50) badges.push({ id: "half", label: "Halfway there", icon: "mountain" });
    else if (p.planPct >= 25) badges.push({ id: "quarter", label: "Quarter of the way", icon: "mountain" });
    else if (p.planPct >= 10) badges.push({ id: "tenth", label: "Off and stocking", icon: "mountain" });
    const { logging: _logging, ...rest } = p;
    void _logging;
    return { ...rest, firsts, points, badges, moved: null, movedPct: null, rank: 0, tied: false };
  });
  standings.sort((a, b) => b.points.total - a.points.total || b.planPct - a.planPct || a.name.localeCompare(b.name));
  // Ties share a rank (1, 1, 3, 4), so a board where nobody has started yet does not crown a house by alphabet.
  standings.forEach((s) => {
    s.rank = 1 + standings.filter((o) => o.points.total > s.points.total).length;
    s.tied = standings.filter((o) => o.points.total === s.points.total).length > 1;
  });

  // Movers: compare with the newest snapshot that is at least 7 days old.
  let historyStartedOn: string | null = null;
  const first = await store.get("SELECT MIN(day) AS d FROM leaderboard_snapshots");
  if (first?.d) historyStartedOn = String(first.d);
  const cutoff = addDays(today, -7);
  for (const s of standings) {
    const old = await store.get(
      "SELECT plan_pct, points FROM leaderboard_snapshots WHERE household_id = ? AND day <= ? ORDER BY day DESC LIMIT 1",
      [s.id, cutoff],
    );
    if (old) {
      s.moved = s.points.total - num(old.points);
      s.movedPct = Math.round((s.planPct - num(old.plan_pct)) * 10) / 10;
    }
  }
  if (recordSnapshots) {
    for (const s of standings) {
      await store.run(
        `INSERT INTO leaderboard_snapshots (household_id, day, plan_pct, points) VALUES (?, ?, ?, ?)
         ON CONFLICT(household_id, day) DO UPDATE SET plan_pct = excluded.plan_pct, points = excluded.points`,
        [s.id, today, s.planPct, s.points.total],
      );
    }
  }

  // Winner: the admin's pick, else (once the season is over) whoever was ahead the first time the board was opened after the end date.
  let winnerId: string | null = null;
  if (phase === "over") {
    winnerId = settings.winner;
    if (!winnerId) {
      const finalKey = `final:${settings.seasonId}`;
      const stored = await store.get("SELECT value FROM leaderboard_settings WHERE key = ?", [finalKey]);
      if (stored) winnerId = String(stored.value);
      else if (recordFirsts) {
        winnerId = standings[0]?.id ?? null;
        if (winnerId) await store.run("INSERT OR IGNORE INTO leaderboard_settings (key, value, updated_at) VALUES (?, ?, ?)", [finalKey, winnerId, now]);
      } else winnerId = standings[0]?.id ?? null;
    }
  }

  const finishMs = Date.parse(`${settings.finishDate}T00:00:00Z`);
  const startMs = Date.parse(`${PLAN_START}T00:00:00Z`);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const paceTodayPct = Math.max(0, Math.min(100, Math.round(((todayMs - startMs) / (finishMs - startMs)) * 1000) / 10));
  return {
    asOf: now,
    today,
    phase,
    settings,
    seasonLabel: settings.seasonName,
    winnerId,
    standings,
    paceTodayPct,
    daysToFinish: Math.max(0, Math.round((finishMs - todayMs) / DAY)),
    historyStartedOn,
  };
}
