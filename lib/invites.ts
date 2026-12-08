import { createHash, randomBytes } from "node:crypto";
import { logEmailLink, appOrigin, emailLooksValid, normalizeEmail } from "@/lib/accounts";
import { getStore } from "@/lib/db";
import { hasFeature } from "@/lib/entitlements";
import { memberFromRow, type Member } from "@/lib/session";

const WEEK = 7 * 24 * 60 * 60 * 1000;

export type InviteRow = {
  id: string;
  email: string;
  createdAt: number;
  expiresAt: number;
  acceptedAt: number | null;
};

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export async function createInvite(member: Member, emailRaw: string, request?: Request): Promise<{ ok: true; invite: InviteRow } | { ok: false; status: number; error: string }> {
  if (!(await hasFeature(member.householdId, "invites"))) {
    return { ok: false, status: 403, error: "Premium unlocks household invites." };
  }
  const email = normalizeEmail(emailRaw);
  if (!emailLooksValid(email)) return { ok: false, status: 400, error: "Enter a valid email address." };
  if (email === normalizeEmail(member.email)) return { ok: false, status: 400, error: "That is already this account's email." };
  const store = await getStore();
  const pending = await store.get(
    "SELECT id FROM household_invites WHERE household_id = ? AND email_lower = ? AND accepted_at IS NULL AND expires_at > ?",
    [member.householdId, email, Date.now()],
  );
  if (pending) return { ok: false, status: 409, error: "That email already has an invite waiting." };
  const raw = randomBytes(32).toString("hex");
  const id = randomBytes(12).toString("hex");
  const now = Date.now();
  const expires = now + WEEK;
  await store.run(
    `INSERT INTO household_invites (
       id, household_id, email, email_lower, token_hash, invited_by, created_at, expires_at, accepted_at, accepted_user_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
    [id, member.householdId, email, email, hashToken(raw), member.id, now, expires],
  );
  logEmailLink("invite", email, `${appOrigin(request)}/invite?token=${raw}`);
  return { ok: true, invite: { id, email, createdAt: now, expiresAt: expires, acceptedAt: null } };
}

export async function listInvites(householdId: string): Promise<InviteRow[]> {
  const store = await getStore();
  const rows = await store.all(
    "SELECT id, email, created_at, expires_at, accepted_at FROM household_invites WHERE household_id = ? ORDER BY created_at DESC",
    [householdId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    email: String(row.email),
    createdAt: Number(row.created_at),
    expiresAt: Number(row.expires_at),
    acceptedAt: row.accepted_at == null ? null : Number(row.accepted_at),
  }));
}

export async function acceptInvite(member: Member, rawToken: string): Promise<{ ok: true; user: Member } | { ok: false; status: number; error: string }> {
  const raw = rawToken.trim();
  if (!raw) return { ok: false, status: 400, error: "That invite link is invalid or expired." };
  const store = await getStore();
  const row = await store.get(
    "SELECT id, household_id, email_lower, expires_at, accepted_at FROM household_invites WHERE token_hash = ?",
    [hashToken(raw)],
  );
  if (!row || row.accepted_at != null || Number(row.expires_at) < Date.now()) {
    return { ok: false, status: 400, error: "That invite link is invalid or expired." };
  }
  if (normalizeEmail(member.email) !== String(row.email_lower)) {
    return { ok: false, status: 403, error: "Sign in with the email address that was invited." };
  }
  const householdId = String(row.household_id);
  if (!(await hasFeature(householdId, "invites"))) {
    return { ok: false, status: 403, error: "That household is not on Premium." };
  }
  await store.run("UPDATE users SET household_id = ?, onboarding_done = 1 WHERE id = ?", [householdId, member.id]);
  await store.run(
    "UPDATE household_invites SET accepted_at = ?, accepted_user_id = ? WHERE id = ?",
    [Date.now(), member.id, String(row.id)],
  );
  const updated = await store.get(
    `SELECT id, username, household_id, email, role, email_verified_at, onboarding_done FROM users WHERE id = ?`,
    [member.id],
  );
  if (!updated) return { ok: false, status: 500, error: "Could not join the household." };
  return { ok: true, user: memberFromRow(updated) };
}
