export const PLAN_START = "2027-01-01";
export const PLAN_WEEKS = 52;
export const TIMEZONE = "America/New_York";

export type WeekPhase = "before" | "during" | "after";

export function nyToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function weekForDate(iso: string): { week: number; phase: WeekPhase } {
  if (iso < PLAN_START) return { week: 1, phase: "before" };
  const start = Date.parse(`${PLAN_START}T00:00:00Z`);
  const current = Date.parse(`${iso}T00:00:00Z`);
  const diffDays = Math.floor((current - start) / 86_400_000);
  const week = Math.floor(diffDays / 7) + 1;
  if (week > PLAN_WEEKS) return { week: PLAN_WEEKS, phase: "after" };
  return { week, phase: "during" };
}

export function weekRange(week: number): { start: string; end: string } {
  const start = addDays(PLAN_START, (week - 1) * 7);
  return { start, end: addDays(start, 6) };
}

const MONTH = new Intl.DateTimeFormat("en-US", {
  month: "long",
  day: "numeric",
  timeZone: "UTC",
});

export function prettyDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return `${MONTH.format(date)}, ${year}`;
}

export function prettyRange(start: string, end: string): string {
  const [year] = end.split("-");
  const startDate = new Date(`${start}T00:00:00Z`);
  const endDate = new Date(`${end}T00:00:00Z`);
  return `${MONTH.format(startDate)} – ${MONTH.format(endDate)}, ${year}`;
}
