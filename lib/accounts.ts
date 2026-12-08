import { createHash, randomBytes } from "node:crypto";
import { getStore } from "@/lib/db";
import { hashPassword, newSessionId, verifyPassword } from "@/lib/passwords";
import { memberFromRow, type Member } from "@/lib/session";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MONTH_MS = 1000 * 60 * 60 * 24 * 30;
const VERIFY_MS = 1000 * 60 * 60 * 24;
const RESET_MS = 1000 * 60 * 60;

export type AccountResult =
  | { ok: true; user: Member; sessionId: string }
  | { ok: false; status: number; error: string };

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function emailLooksValid(value: string): boolean {
  return value.length <= 120 && EMAIL.test(value);
}

export function appOrigin(request?: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  if (request) {
    const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0]?.trim();
    const proto = (request.headers.get("x-forwarded-proto") ?? "http").split(",")[0]?.trim() || "http";
    if (host) return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}

/** Preview has no mailer. The link is printed on the server console. Tests read devMailbox. */
export const devMailbox: Array<{ kind: "verify" | "reset" | "invite" | "board"; email: string; url: string }> = [];

export function logEmailLink(kind: "verify" | "reset" | "invite" | "board", email: string, url: string) {
  devMailbox.push({ kind, email, url });
  console.log(`[project-blue-ridge-readiness] ${kind} link for ${email}: ${url}`);
}

function tokenPair(): { raw: string; hash: string } {
  const raw = randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(raw).digest("hex");
  return { raw, hash };
}

async function uniqueUsername(base: string): Promise<string> {
  const store = await getStore();
  let candidate = base.slice(0, 20);
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const row = await store.get("SELECT id FROM users WHERE username_lower = ?", [candidate.toLowerCase()]);
    if (!row) return candidate;
    const suffix = randomBytes(2).toString("hex");
    candidate = `${base.slice(0, 12)}${suffix}`.slice(0, 20);
  }
  return `m${randomBytes(4).toString("hex")}`.slice(0, 20);
}

function usernameFromEmail(email: string): string {
  const local = email.split("@")[0]?.replace(/[^A-Za-z0-9]/g, "") ?? "";
  return local.length >= 3 ? local.slice(0, 16) : "member";
}

async function openSession(userId: number): Promise<string> {
  const store = await getStore();
  const sessionId = newSessionId();
  await store.run("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)", [
    sessionId,
    userId,
    Date.now() + MONTH_MS,
  ]);
  return sessionId;
}

async function loadUser(id: number): Promise<Member | null> {
  const store = await getStore();
  const row = await store.get(
    `SELECT id, username, household_id, email, role, email_verified_at, onboarding_done
     FROM users WHERE id = ?`,
    [id],
  );
  return row ? memberFromRow(row) : null;
}

export function googleEnabled(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export async function signUpWithPassword(emailRaw: string, password: string): Promise<AccountResult> {
  const email = normalizeEmail(emailRaw);
  if (!emailLooksValid(email)) {
    return { ok: false, status: 400, error: "Enter a valid email address." };
  }
  if (password.length < 8 || password.length > 200) {
    return { ok: false, status: 400, error: "Password needs at least 8 characters." };
  }
  const store = await getStore();
  const existing = await store.get("SELECT id FROM users WHERE email_lower = ?", [email]);
  if (existing) {
    return { ok: false, status: 409, error: "An account with that email already exists. Sign in instead." };
  }
  const countRow = await store.get("SELECT COUNT(*) AS n FROM users");
  const ownerEmail = normalizeEmail(process.env.OWNER_EMAIL ?? "");
  const role = Number(countRow?.n ?? 0) === 0 || (ownerEmail && email === ownerEmail) ? "owner" : "member";
  const householdId = `h${randomBytes(6).toString("hex")}`;
  const username = await uniqueUsername(usernameFromEmail(email));
  const now = Date.now();
  await store.run(
    `INSERT INTO household_access (
       id, name, place, people, pets, has_dog, code, read_token, stores_heading, food_budget, health_budget, gear_budget, zip
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      householdId,
      "My household",
      "",
      "",
      "",
      0,
      `unused-${randomBytes(8).toString("hex")}`,
      `unused-${randomBytes(16).toString("hex")}`,
      "# Stores",
      50,
      50,
      null,
      "",
    ],
  );
  await store.run(
    `INSERT INTO users (
       username, username_lower, password_hash, created_at, household_id, email, email_lower, email_verified_at, role, google_sub, onboarding_done
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [username, username.toLowerCase(), hashPassword(password), now, householdId, email, email, null, role, null],
  );
  const created = await store.get("SELECT id FROM users WHERE email_lower = ?", [email]);
  const userId = Number(created?.id);
  const sessionId = await openSession(userId);
  await issueEmailToken(userId, email, "verify");
  const user = await loadUser(userId);
  if (!user) return { ok: false, status: 500, error: "The account could not be opened." };
  return { ok: true, user, sessionId };
}

export async function signInWithPassword(emailOrUsername: string, password: string): Promise<AccountResult> {
  const key = normalizeEmail(emailOrUsername);
  if (!key || !password) {
    return { ok: false, status: 401, error: "That email or password does not match." };
  }
  const store = await getStore();
  const row = await store.get(
    `SELECT id, username, household_id, email, role, email_verified_at, onboarding_done, password_hash
     FROM users WHERE email_lower = ? OR username_lower = ?`,
    [key, key],
  );
  const hash = row ? String(row.password_hash) : "";
  if (!row || !verifyPassword(password, hash)) {
    return { ok: false, status: 401, error: "That email or password does not match." };
  }
  const user = memberFromRow(row);
  const sessionId = await openSession(user.id);
  return { ok: true, user, sessionId };
}

async function issueEmailToken(userId: number, email: string, purpose: "verify" | "reset", request?: Request) {
  const store = await getStore();
  const { raw, hash } = tokenPair();
  const id = randomBytes(16).toString("hex");
  const expires = Date.now() + (purpose === "verify" ? VERIFY_MS : RESET_MS);
  await store.run(
    "INSERT INTO email_tokens (id, user_id, purpose, token_hash, expires_at, used_at) VALUES (?, ?, ?, ?, ?, NULL)",
    [id, userId, purpose, hash, expires],
  );
  const path = purpose === "verify" ? `/verify?token=${raw}` : `/reset?token=${raw}`;
  logEmailLink(purpose, email, `${appOrigin(request)}${path}`);
}

export async function sendVerification(emailRaw: string, request?: Request): Promise<void> {
  const email = normalizeEmail(emailRaw);
  if (!emailLooksValid(email)) return;
  const store = await getStore();
  const row = await store.get("SELECT id, email_verified_at FROM users WHERE email_lower = ?", [email]);
  if (!row || (row.email_verified_at != null && Number(row.email_verified_at) > 0)) return;
  await issueEmailToken(Number(row.id), email, "verify", request);
}

export async function sendPasswordReset(emailRaw: string, request?: Request): Promise<void> {
  const email = normalizeEmail(emailRaw);
  if (!emailLooksValid(email)) return;
  const store = await getStore();
  const row = await store.get("SELECT id FROM users WHERE email_lower = ?", [email]);
  if (!row) return;
  await issueEmailToken(Number(row.id), email, "reset", request);
}

async function consumeToken(raw: string, purpose: "verify" | "reset"): Promise<number | null> {
  const hash = createHash("sha256").update(raw).digest("hex");
  const store = await getStore();
  const row = await store.get(
    "SELECT id, user_id, expires_at, used_at FROM email_tokens WHERE token_hash = ? AND purpose = ?",
    [hash, purpose],
  );
  if (!row || row.used_at != null || Number(row.expires_at) < Date.now()) return null;
  await store.run("UPDATE email_tokens SET used_at = ? WHERE id = ?", [Date.now(), String(row.id)]);
  return Number(row.user_id);
}

export async function verifyEmailToken(raw: string): Promise<AccountResult> {
  const userId = await consumeToken(raw.trim(), "verify");
  if (!userId) return { ok: false, status: 400, error: "That confirmation link is invalid or expired." };
  const store = await getStore();
  await store.run("UPDATE users SET email_verified_at = ? WHERE id = ?", [Date.now(), userId]);
  const user = await loadUser(userId);
  if (!user) return { ok: false, status: 400, error: "That confirmation link is invalid or expired." };
  const sessionId = await openSession(user.id);
  return { ok: true, user, sessionId };
}

export async function resetPassword(raw: string, password: string): Promise<AccountResult> {
  if (password.length < 8 || password.length > 200) {
    return { ok: false, status: 400, error: "Password needs at least 8 characters." };
  }
  const userId = await consumeToken(raw.trim(), "reset");
  if (!userId) return { ok: false, status: 400, error: "That reset link is invalid or expired." };
  const store = await getStore();
  await store.run("UPDATE users SET password_hash = ? WHERE id = ?", [hashPassword(password), userId]);
  await store.run("DELETE FROM sessions WHERE user_id = ?", [userId]);
  const user = await loadUser(userId);
  if (!user) return { ok: false, status: 400, error: "That reset link is invalid or expired." };
  const sessionId = await openSession(user.id);
  return { ok: true, user, sessionId };
}

export type OnboardingInput = {
  householdName?: string;
  location?: string;
  state?: string;
  zip?: string;
  members?: Array<{ name?: string; age?: number | string; role?: string }>;
  pets?: Array<{ name?: string; species?: string; weightLb?: number | string; count?: number | string }>;
};

const PET_SPECIES = new Set(["dog", "cat", "bird", "rabbit", "chicken", "fish", "reptile", "other"]);

export async function saveOnboarding(member: Member, input: OnboardingInput): Promise<{ ok: true; user: Member } | { ok: false; status: number; error: string }> {
  const householdName = String(input.householdName ?? "").trim().slice(0, 80);
  const location = String(input.location ?? "").trim().slice(0, 80);
  const state = String(input.state ?? "").trim().toUpperCase().slice(0, 2);
  const zip = String(input.zip ?? "").trim();
  if (householdName.length < 2) return { ok: false, status: 400, error: "Name the household." };
  if (location.length < 2) return { ok: false, status: 400, error: "Enter a town or area." };
  if (!/^[A-Z]{2}$/.test(state)) return { ok: false, status: 400, error: "Enter a two-letter state." };
  if (!/^\d{5}(-\d{4})?$/.test(zip)) return { ok: false, status: 400, error: "Enter a 5-digit ZIP code." };
  const membersIn = Array.isArray(input.members) ? input.members.slice(0, 12) : [];
  if (!membersIn.length) return { ok: false, status: 400, error: "Add at least one person." };
  const members = [];
  for (const row of membersIn) {
    const name = String(row.name ?? "").trim().slice(0, 40);
    const age = Number(row.age);
    const role = row.role === "child" ? "child" : "adult";
    if (name.length < 1) return { ok: false, status: 400, error: "Each person needs a name. A role like Adult 1 is enough." };
    if (!Number.isInteger(age) || age < 0 || age > 120) return { ok: false, status: 400, error: "Each person needs an age from 0 to 120." };
    members.push({
      member_name: name,
      member_age: age,
      member_role: role,
      member_is_child: role === "child",
    });
  }
  const petsIn = Array.isArray(input.pets) ? input.pets.slice(0, 12) : [];
  const pets = [];
  for (const row of petsIn) {
    const species = String(row.species ?? "").trim();
    if (!species) continue;
    if (!PET_SPECIES.has(species)) return { ok: false, status: 400, error: "Pick a pet type from the list." };
    const weight = Number(row.weightLb);
    const count = Number(row.count ?? 1);
    if (!Number.isFinite(weight) || weight <= 0 || weight > 250) {
      return { ok: false, status: 400, error: "Each pet needs a weight in pounds." };
    }
    pets.push({
      pet_name: String(row.name ?? "").trim().slice(0, 40),
      pet_species: species,
      pet_weight_lb: weight,
      pet_count: Number.isFinite(count) && count > 0 ? Math.min(50, Math.round(count)) : 1,
    });
  }
  const adults = members.filter((m) => !m.member_is_child).length;
  const children = members.length - adults;
  const people = [`${adults} adult${adults === 1 ? "" : "s"}`, children ? `${children} child${children === 1 ? "" : "ren"}` : ""]
    .filter(Boolean)
    .join(", ");
  const petBits = pets.map((p) => `${p.pet_count} ${p.pet_species}${p.pet_count === 1 ? "" : "s"}`);
  const petsText = petBits.length ? petBits.join(", ") : "No pets";
  const hasDog = pets.some((p) => p.pet_species === "dog");
  const answers = {
    members,
    has_pets: pets.length > 0,
    pets,
    location_label: location,
    zip,
    location: {
      city: location,
      state,
      zip: zip.slice(0, 5),
      zip_verified: false,
      pending: true,
    },
  };
  const place = [location, state, zip.slice(0, 5)].filter(Boolean).join(", ").replace(/, (\d{5})$/, " $1");
  const store = await getStore();
  const now = Date.now();
  await store.run(
    `UPDATE household_access
     SET name = ?, place = ?, people = ?, pets = ?, has_dog = ?, zip = ?
     WHERE id = ?`,
    [householdName, place, people, petsText, hasDog ? 1 : 0, zip, member.householdId],
  );
  await store.run(
    `INSERT INTO profiles (household_id, data, updated_by, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(household_id) DO UPDATE SET data = excluded.data, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    [member.householdId, JSON.stringify({ answers }), member.username, now],
  );
  await store.run("UPDATE users SET onboarding_done = 1 WHERE id = ?", [member.id]);
  const user = await loadUser(member.id);
  if (!user) return { ok: false, status: 500, error: "Could not save the household." };
  return { ok: true, user };
}

type GoogleProfile = { sub: string; email: string; emailVerified: boolean };

export async function signInWithGoogleProfile(profile: GoogleProfile): Promise<AccountResult> {
  const email = normalizeEmail(profile.email);
  if (!emailLooksValid(email) || !profile.sub) {
    return { ok: false, status: 400, error: "Google did not return an email address." };
  }
  const store = await getStore();
  const bySub = await store.get(
    `SELECT id, username, household_id, email, role, email_verified_at, onboarding_done, password_hash
     FROM users WHERE google_sub = ?`,
    [profile.sub],
  );
  if (bySub) {
    const user = memberFromRow(bySub);
    return { ok: true, user, sessionId: await openSession(user.id) };
  }
  const byEmail = await store.get("SELECT id, email_verified_at FROM users WHERE email_lower = ?", [email]);
  if (byEmail) {
    await store.run("UPDATE users SET google_sub = ? WHERE id = ? AND google_sub IS NULL", [profile.sub, Number(byEmail.id)]);
    if (profile.emailVerified && !(byEmail.email_verified_at != null && Number(byEmail.email_verified_at) > 0)) {
      await store.run("UPDATE users SET email_verified_at = ? WHERE id = ?", [Date.now(), Number(byEmail.id)]);
    }
    const user = await loadUser(Number(byEmail.id));
    if (!user) return { ok: false, status: 500, error: "The account could not be opened." };
    return { ok: true, user, sessionId: await openSession(user.id) };
  }
  const countRow = await store.get("SELECT COUNT(*) AS n FROM users");
  const ownerEmail = normalizeEmail(process.env.OWNER_EMAIL ?? "");
  const role = Number(countRow?.n ?? 0) === 0 || (ownerEmail && email === ownerEmail) ? "owner" : "member";
  const householdId = `h${randomBytes(6).toString("hex")}`;
  const username = await uniqueUsername(usernameFromEmail(email));
  const now = Date.now();
  await store.run(
    `INSERT INTO household_access (
       id, name, place, people, pets, has_dog, code, read_token, stores_heading, food_budget, health_budget, gear_budget, zip
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      householdId,
      "My household",
      "",
      "",
      "",
      0,
      `unused-${randomBytes(8).toString("hex")}`,
      `unused-${randomBytes(16).toString("hex")}`,
      "# Stores",
      50,
      50,
      null,
      "",
    ],
  );
  await store.run(
    `INSERT INTO users (
       username, username_lower, password_hash, created_at, household_id, email, email_lower, email_verified_at, role, google_sub, onboarding_done
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      username,
      username.toLowerCase(),
      `google-only:${randomBytes(16).toString("hex")}`,
      now,
      householdId,
      email,
      email,
      profile.emailVerified ? now : null,
      role,
      profile.sub,
    ],
  );
  const created = await store.get("SELECT id FROM users WHERE google_sub = ?", [profile.sub]);
  const user = await loadUser(Number(created?.id));
  if (!user) return { ok: false, status: 500, error: "The account could not be opened." };
  if (!profile.emailVerified) await issueEmailToken(user.id, email, "verify");
  return { ok: true, user, sessionId: await openSession(user.id) };
}

export async function fetchGoogleProfile(code: string, redirectUri: string): Promise<GoogleProfile | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";
  if (!clientId || !clientSecret) return null;
  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenRes.ok) return null;
  const token = (await tokenRes.json()) as { access_token?: string };
  if (!token.access_token) return null;
  const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { authorization: `Bearer ${token.access_token}` },
  });
  if (!profileRes.ok) return null;
  const profile = (await profileRes.json()) as { sub?: string; email?: string; email_verified?: boolean };
  if (!profile.sub || !profile.email) return null;
  return { sub: profile.sub, email: profile.email, emailVerified: Boolean(profile.email_verified) };
}
