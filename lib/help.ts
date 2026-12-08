export type HelpQuestion = {
  id: string;
  householdId: string;
  by: string;
  question: string;
  at: number;
  answer: string | null;
  answeredAt: number | null;
  status: "open" | "answered";
  seenAt: number | null;
};

export function rowToHelp(row: Record<string, unknown>): HelpQuestion {
  return {
    id: String(row.id),
    householdId: String(row.household_id),
    by: row.username ? String(row.username) : "",
    question: String(row.question ?? ""),
    at: Number(row.created_at),
    answer: row.answer ? String(row.answer) : null,
    answeredAt: row.answered_at ? Number(row.answered_at) : null,
    status: String(row.status) === "answered" ? "answered" : "open",
    seenAt: row.seen_at ? Number(row.seen_at) : null,
  };
}

export const HELP_COLUMNS = "id, household_id, username, question, created_at, answer, answered_at, status, seen_at";
