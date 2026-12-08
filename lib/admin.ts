import { timingSafeEqual } from "node:crypto";
import { bearerToken } from "@/lib/households";

export function adminAuthorized(request: Request): boolean {
  const expected = process.env.HELP_ADMIN_TOKEN ?? "";
  const given = bearerToken(request);
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Help admin token, or the deals admin token. Used by the deals and seed-price admin endpoints. */
export function adminOrDealsAuthorized(request: Request): boolean {
  if (adminAuthorized(request)) return true;
  const expected = process.env.DEALS_ADMIN_TOKEN ?? "";
  const given = bearerToken(request);
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
