/** Defaults for the Leaderboard. Prize text and season dates can be changed without a deploy through PUT /api/admin/leaderboard. */
export type LeaderboardSettings = {
  seasonId: string;
  seasonName: string;
  seasonStart: string; // YYYY-MM-DD
  seasonEnd: string; // YYYY-MM-DD
  prize: string;
  /** Optional: admin picks the winner by household id (overrides the automatic one). */
  winner: string | null;
  /** The finish line for the race, YYYY-MM-DD. */
  finishDate: string;
};

export const DEFAULT_SETTINGS: LeaderboardSettings = {
  seasonId: "season-1",
  seasonName: "Season 1: Jan to Jun 2027",
  seasonStart: "2027-01-01",
  seasonEnd: "2027-06-30",
  prize: "Prize to be announced",
  winner: null,
  finishDate: "2029-01-01",
};

/** Points. Kept simple on purpose: the plan percent is the main score. */
export const SCORING = {
  /** 1 point per 0.1% of the plan done, so a finished plan is worth 1,000. */
  pointsPerPercent: 10,
  perItemLogged: 2,
  maxItemsLogged: 10, // up to 20 points a week
  perReceipt: 5,
  maxReceipts: 3, // up to 15 points a week
  perStreakWeek: 3,
  maxStreakWeeks: 10, // up to 30 points
  firstToFinish: 25,
  /** A category only counts (and can be "finished") when the house's own list has at least this many items in it. */
  minCategoryItems: 3,
};

export type HouseFlair = { id: string; name: string; dogs: Array<{ name: string; emoji: string }>; color: string; mascot: string };

/** Display names and dog flair. Only names and dogs, nothing private.
 *  Scoring already includes every household in access.json.
 *  When a new house is ready, add a flair row here — no scoring changes needed.
 */
export const HOUSE_FLAIR: HouseFlair[] = [
  { id: "demo", name: "Demo Household", dogs: [{ name: "Buddy", emoji: "🐕‍🦺" }], color: "#b5653a", mascot: "Team Buddy" },
];
