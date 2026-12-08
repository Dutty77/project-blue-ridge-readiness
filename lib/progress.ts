export type Stamp<T> = { v: T; at: number; by?: string };

export type ProgressState = {
  checks: Record<string, Stamp<boolean>>;
  have: Record<string, Stamp<number>>;
};

export const EMPTY_PROGRESS: ProgressState = { checks: {}, have: {} };

export function mergeProgress(a: ProgressState, b: ProgressState): ProgressState {
  const checks = { ...a.checks };
  for (const [key, value] of Object.entries(b.checks ?? {})) {
    if (!checks[key] || value.at >= checks[key].at) checks[key] = value;
  }
  const have = { ...a.have };
  for (const [key, value] of Object.entries(b.have ?? {})) {
    if (!have[key] || value.at >= have[key].at) have[key] = value;
  }
  return { checks, have };
}

export function sameProgress(a: ProgressState, b: ProgressState): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
