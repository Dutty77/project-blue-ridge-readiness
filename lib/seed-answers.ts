import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * Tailoring answers confirmed outside the site (households/<id>/answers.json). They fill any answer the household hasn't given,
 * and override answers saved before the seed's date. Answers saved on or after that date win.
 */
type SeedFile = { updated?: string; answers?: Record<string, unknown> };

function mapRows(rows: unknown, map: Record<string, string>) {
  if (!Array.isArray(rows)) return rows;
  return rows.map((row) => {
    if (!row || typeof row !== "object") return row;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row as Record<string, unknown>)) out[map[k] ?? k] = v;
    return out;
  });
}

export function seedAnswers(householdId: string): { answers: Record<string, unknown>; since: number } | null {
  if (!/^[a-z0-9-]+$/.test(householdId)) return null;
  const file = path.join(process.cwd(), "data", "households", householdId, "answers.json");
  if (!existsSync(file)) return null;
  try {
    const seed = JSON.parse(readFileSync(file, "utf8")) as SeedFile;
    const answers: Record<string, unknown> = { ...(seed.answers ?? {}) };
    if ("cpaps" in answers) answers.cpaps = mapRows(answers.cpaps, { user: "cpap_user", note: "cpap_note" });
    if ("hearing_aids" in answers) answers.hearing_aids = mapRows(answers.hearing_aids, { user: "hearing_aid_user", note: "hearing_aid_note" });
    const since = seed.updated ? Date.parse(`${seed.updated}T00:00:00-05:00`) : 0;
    return { answers, since: Number.isFinite(since) ? since : 0 };
  } catch {
    return null;
  }
}

export function withSeedAnswers(
  householdId: string,
  stored: Record<string, unknown>,
  storedAt: number | null,
): Record<string, unknown> {
  const seed = seedAnswers(householdId);
  if (!seed) return stored;
  const merged: Record<string, unknown> = { ...stored };
  const seedWins = !storedAt || storedAt < seed.since;
  for (const [k, v] of Object.entries(seed.answers)) {
    const empty = merged[k] === undefined || merged[k] === null || merged[k] === "";
    if (empty || seedWins) merged[k] = v;
  }
  return merged;
}
