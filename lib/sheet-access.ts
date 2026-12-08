import { bearerToken, householdById, tokenMatches } from "@/lib/households";
import { memberFromRequest } from "@/lib/session";

/** Signed-in members of the household, or the household read token (Bearer or ?token=) for the nightly snapshot. */
export async function canReadSheet(request: Request, id: string): Promise<boolean> {
  if (!householdById(id)) return false;
  const token = bearerToken(request) || new URL(request.url).searchParams.get("token") || "";
  if (token && tokenMatches(id, token)) return true;
  const member = await memberFromRequest(request);
  return Boolean(member && member.householdId === id);
}
