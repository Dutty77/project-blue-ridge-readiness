import { createHash, randomBytes } from "node:crypto";
import { appOrigin, emailLooksValid, logEmailLink, normalizeEmail } from "@/lib/accounts";
import { getStore } from "@/lib/db";
import { hasFeature } from "@/lib/entitlements";
import { computeLeaderboard, type HouseStanding } from "@/lib/leaderboard";
import type { Member } from "@/lib/session";

const TWO_WEEKS = 14 * 24 * 60 * 60 * 1000;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

function inviteCode(): string {
  const bytes = randomBytes(8);
  return Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

/** A label that is not the household's real name. */
export function defaultDisplayName(householdId: string): string {
  return `House ${householdId.slice(-4).toUpperCase()}`;
}

export async function ensureGroupTables() {
  const store = await getStore();
  await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_by_household TEXT NOT NULL,
    invite_code TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_group_members (
    group_id TEXT NOT NULL,
    household_id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (group_id, household_id)
  )`);
  await store.exec(`CREATE TABLE IF NOT EXISTS leaderboard_group_invites (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    email TEXT NOT NULL,
    email_lower TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    invited_by_household TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    accepted_household_id TEXT
  )`);
  return store;
}

function cleanName(value: string, fallback: string, max: number): string {
  const name = value.trim().slice(0, max);
  return name || fallback;
}

type Fail = { ok: false; status: number; error: string; upgrade?: string };

function plusRequired(): Fail {
  return { ok: false, status: 403, error: "Plus unlocks this.", upgrade: "/upgrade" };
}

async function requirePlus(householdId: string): Promise<Fail | null> {
  if (householdId === "demo") return { ok: false, status: 403, error: "The demo household is a read-only sample." };
  if (!(await hasFeature(householdId, "leaderboard"))) return plusRequired();
  return null;
}

export async function createGroup(member: Member, groupName: string, displayName?: string) {
  const denied = await requirePlus(member.householdId);
  if (denied) return denied;
  const name = cleanName(groupName, "", 80);
  if (!name) return { ok: false as const, status: 400, error: "Name the leaderboard." };
  const store = await ensureGroupTables();
  const id = randomBytes(12).toString("hex");
  const now = Date.now();
  const code = inviteCode();
  const label = cleanName(displayName ?? "", defaultDisplayName(member.householdId), 40);
  await store.run(
    "INSERT INTO leaderboard_groups (id, name, created_by_household, invite_code, created_at) VALUES (?, ?, ?, ?, ?)",
    [id, name, member.householdId, code, now],
  );
  await store.run(
    "INSERT INTO leaderboard_group_members (group_id, household_id, display_name, role, joined_at) VALUES (?, ?, ?, 'creator', ?)",
    [id, member.householdId, label, now],
  );
  return { ok: true as const, group: { id, name, inviteCode: code, displayName: label } };
}

export async function listGroups(householdId: string) {
  const store = await ensureGroupTables();
  const rows = await store.all(
    `SELECT g.id, g.name, m.display_name, m.role
     FROM leaderboard_group_members m
     JOIN leaderboard_groups g ON g.id = m.group_id
     WHERE m.household_id = ?
     ORDER BY g.created_at DESC`,
    [householdId],
  );
  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    displayName: String(row.display_name),
    role: String(row.role),
  }));
}

function toPublic(standing: HouseStanding, youId: string) {
  return {
    displayName: standing.name,
    you: standing.id === youId,
    rank: standing.rank,
    tied: standing.tied,
    planPct: standing.planPct,
    categories: standing.categories.map((category) => ({ id: category.id, label: category.label, pct: category.pct })),
    streakWeeks: standing.streakWeeks,
    points: standing.points.total,
    moved: standing.moved,
    movedPct: standing.movedPct,
    itemsLogged: standing.itemsLogged,
    color: standing.color,
  };
}

export async function readGroup(member: Member, groupId: string) {
  const denied = await requirePlus(member.householdId);
  if (denied) return denied;
  const store = await ensureGroupTables();
  const group = await store.get("SELECT id, name, invite_code, created_by_household FROM leaderboard_groups WHERE id = ?", [groupId]);
  if (!group) return { ok: false as const, status: 404, error: "That leaderboard was not found." };
  const mine = await store.get(
    "SELECT role, display_name FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?",
    [groupId, member.householdId],
  );
  if (!mine) return { ok: false as const, status: 403, error: "You are not on this leaderboard." };
  const rows = await store.all(
    "SELECT household_id, display_name, role FROM leaderboard_group_members WHERE group_id = ? ORDER BY joined_at",
    [groupId],
  );
  const creator = String(mine.role) === "creator";
  const visible: Array<{ id: string; displayName: string }> = [];
  const roster = [];
  for (const row of rows) {
    const id = String(row.household_id);
    const onBoard = await hasFeature(id, "leaderboard");
    if (onBoard) visible.push({ id, displayName: String(row.display_name) });
    const entry: { displayName: string; role: string; you: boolean; onBoard: boolean; key?: string } = {
      displayName: String(row.display_name),
      role: String(row.role),
      you: id === member.householdId,
      onBoard,
    };
    if (creator) entry.key = id;
    if (creator || onBoard) roster.push(entry);
  }
  const data = await computeLeaderboard({ households: visible });
  return {
    ok: true as const,
    group: {
      id: String(group.id),
      name: String(group.name),
      inviteCode: String(group.invite_code),
      youAreCreator: creator,
      yourDisplayName: String(mine.display_name),
    },
    standings: data.standings.map((standing) => toPublic(standing, member.householdId)),
    roster,
    paceTodayPct: data.paceTodayPct,
    daysToFinish: data.daysToFinish,
    finishDate: data.settings.finishDate,
    seasonName: data.settings.seasonName,
    historyStartedOn: data.historyStartedOn,
  };
}

export async function inviteHousehold(member: Member, groupId: string, emailRaw: string, request?: Request) {
  const denied = await requirePlus(member.householdId);
  if (denied) return denied;
  const email = normalizeEmail(emailRaw);
  if (!emailLooksValid(email)) return { ok: false as const, status: 400, error: "Enter a valid email address." };
  if (email === normalizeEmail(member.email)) return { ok: false as const, status: 400, error: "Invite a different household." };
  const store = await ensureGroupTables();
  const mine = await store.get("SELECT role FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?", [groupId, member.householdId]);
  if (!mine) return { ok: false as const, status: 403, error: "You are not on this leaderboard." };
  const raw = randomBytes(32).toString("hex");
  const id = randomBytes(12).toString("hex");
  const now = Date.now();
  await store.run(
    `INSERT INTO leaderboard_group_invites (
       id, group_id, email, email_lower, token_hash, invited_by_household, created_at, expires_at, accepted_household_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
    [id, groupId, email, email, hashToken(raw), member.householdId, now, now + TWO_WEEKS],
  );
  const url = `${appOrigin(request)}/leaderboard/join?token=${raw}`;
  logEmailLink("board", email, url);
  return { ok: true as const, invite: { id, email, url } };
}

async function addMember(groupId: string, householdId: string, displayName?: string) {
  const store = await ensureGroupTables();
  const existing = await store.get(
    "SELECT display_name FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?",
    [groupId, householdId],
  );
  if (existing) return { already: true, displayName: String(existing.display_name) };
  const label = cleanName(displayName ?? "", defaultDisplayName(householdId), 40);
  await store.run(
    "INSERT INTO leaderboard_group_members (group_id, household_id, display_name, role, joined_at) VALUES (?, ?, ?, 'member', ?)",
    [groupId, householdId, label, Date.now()],
  );
  return { already: false, displayName: label };
}

export async function joinByCode(member: Member, codeRaw: string, displayName?: string) {
  const denied = await requirePlus(member.householdId);
  if (denied) return denied;
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { ok: false as const, status: 400, error: "Enter the invite code." };
  const store = await ensureGroupTables();
  const group = await store.get("SELECT id, name FROM leaderboard_groups WHERE invite_code = ?", [code]);
  if (!group) return { ok: false as const, status: 404, error: "That invite code was not found." };
  const joined = await addMember(String(group.id), member.householdId, displayName);
  return { ok: true as const, group: { id: String(group.id), name: String(group.name), displayName: joined.displayName } };
}

export async function joinByToken(member: Member, tokenRaw: string, displayName?: string) {
  const denied = await requirePlus(member.householdId);
  if (denied) return denied;
  const raw = tokenRaw.trim();
  if (!raw) return { ok: false as const, status: 400, error: "That invite link is invalid or expired." };
  const store = await ensureGroupTables();
  const row = await store.get(
    "SELECT id, group_id, email_lower, expires_at, accepted_household_id FROM leaderboard_group_invites WHERE token_hash = ?",
    [hashToken(raw)],
  );
  if (!row || Number(row.expires_at) < Date.now()) return { ok: false as const, status: 400, error: "That invite link is invalid or expired." };
  if (normalizeEmail(member.email) !== String(row.email_lower)) {
    return { ok: false as const, status: 403, error: "Sign in with the email address that was invited." };
  }
  const group = await store.get("SELECT id, name FROM leaderboard_groups WHERE id = ?", [String(row.group_id)]);
  if (!group) return { ok: false as const, status: 404, error: "That leaderboard was not found." };
  const joined = await addMember(String(group.id), member.householdId, displayName);
  if (!row.accepted_household_id) {
    await store.run("UPDATE leaderboard_group_invites SET accepted_household_id = ? WHERE id = ?", [member.householdId, String(row.id)]);
  }
  return { ok: true as const, group: { id: String(group.id), name: String(group.name), displayName: joined.displayName } };
}

export async function setDisplayName(member: Member, groupId: string, displayName: string) {
  const denied = await requirePlus(member.householdId);
  if (denied) return denied;
  const label = cleanName(displayName, "", 40);
  if (!label) return { ok: false as const, status: 400, error: "Enter a display name." };
  const store = await ensureGroupTables();
  const mine = await store.get("SELECT role FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?", [groupId, member.householdId]);
  if (!mine) return { ok: false as const, status: 403, error: "You are not on this leaderboard." };
  await store.run(
    "UPDATE leaderboard_group_members SET display_name = ? WHERE group_id = ? AND household_id = ?",
    [label, groupId, member.householdId],
  );
  return { ok: true as const, displayName: label };
}

export async function leaveGroup(member: Member, groupId: string) {
  const store = await ensureGroupTables();
  const mine = await store.get("SELECT role FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?", [groupId, member.householdId]);
  if (!mine) return { ok: false as const, status: 403, error: "You are not on this leaderboard." };
  await store.run("DELETE FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?", [groupId, member.householdId]);
  if (String(mine.role) === "creator") {
    const next = await store.get(
      "SELECT household_id FROM leaderboard_group_members WHERE group_id = ? ORDER BY joined_at LIMIT 1",
      [groupId],
    );
    if (next) {
      await store.run("UPDATE leaderboard_group_members SET role = 'creator' WHERE group_id = ? AND household_id = ?", [groupId, String(next.household_id)]);
    } else {
      await store.run("DELETE FROM leaderboard_group_invites WHERE group_id = ?", [groupId]);
      await store.run("DELETE FROM leaderboard_groups WHERE id = ?", [groupId]);
    }
  }
  return { ok: true as const };
}

export async function removeMember(member: Member, groupId: string, householdId: string) {
  const denied = await requirePlus(member.householdId);
  if (denied) return denied;
  if (householdId === member.householdId) return leaveGroup(member, groupId);
  const store = await ensureGroupTables();
  const mine = await store.get("SELECT role FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?", [groupId, member.householdId]);
  if (!mine || String(mine.role) !== "creator") return { ok: false as const, status: 403, error: "Only the person who created the leaderboard can remove a household." };
  await store.run("DELETE FROM leaderboard_group_members WHERE group_id = ? AND household_id = ?", [groupId, householdId]);
  return { ok: true as const };
}
