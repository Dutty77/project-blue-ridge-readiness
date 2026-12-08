import { getStore } from "@/lib/db";

export type MemberRole = "owner" | "member";

export type Member = {
  id: number;
  username: string;
  householdId: string;
  email: string;
  role: MemberRole;
  emailVerified: boolean;
  onboardingComplete: boolean;
};

const MONTH = 60 * 60 * 24 * 30;

export function requestIsHttps(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto") ?? "";
  if (forwarded.split(",")[0]?.trim() === "https") return true;
  if (request.url.startsWith("https:")) return true;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]?.trim();
  return host.endsWith(".vercel.app");
}

export function sessionCookie(id: string, request: Request): string {
  const secure = requestIsHttps(request) ? "; Secure" : "";
  return `drp_session=${id}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${MONTH}${secure}`;
}

export function clearCookie(request?: Request): string {
  const secure = request && requestIsHttps(request) ? "; Secure" : "";
  return `drp_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secure}`;
}

export function readSessionId(request: Request): string | null {
  const raw = request.headers.get("cookie") ?? "";
  const match = raw.match(/(?:^|;\s*)drp_session=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export async function memberFromRequest(request: Request): Promise<Member | null> {
  const id = readSessionId(request);
  if (!id) return null;
  const store = await getStore();
  const row = await store.get(
    `SELECT users.id AS id, users.username AS username, users.household_id AS household_id,
            users.email AS email, users.role AS role, users.email_verified_at AS email_verified_at,
            users.onboarding_done AS onboarding_done
     FROM sessions JOIN users ON users.id = sessions.user_id
     WHERE sessions.id = ? AND sessions.expires_at > ?`,
    [id, Date.now()],
  );
  if (!row) return null;
  return memberFromRow(row);
}

export function memberFromRow(row: Record<string, unknown>): Member {
  return {
    id: Number(row.id),
    username: String(row.username),
    householdId: String(row.household_id ?? "demo"),
    email: row.email ? String(row.email) : "",
    role: row.role === "owner" ? "owner" : "member",
    emailVerified: row.email_verified_at != null && Number(row.email_verified_at) > 0,
    onboardingComplete: Number(row.onboarding_done) === 1,
  };
}
