import { profileAnswers } from "@/lib/inventory-sheet";
import { resolveLocation, type ResolvedLocation } from "@/lib/location";

/** Server helper: current resolved location for a household, including unsaved defaults. */
export async function householdLocation(id: string): Promise<ResolvedLocation> {
  const { resolveHousehold } = await import("@/lib/tenant");
  const meta = await resolveHousehold(id);
  const answers = await profileAnswers(id).catch(() => ({} as Record<string, unknown>));
  return resolveLocation(id, answers, meta?.place);
}
