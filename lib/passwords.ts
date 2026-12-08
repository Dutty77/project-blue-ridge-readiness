import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { FAMILY_CODE } from "@/lib/family";

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const actual = scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function familyCodeMatches(input: string): boolean {
  const given = Buffer.from(input.trim().toLowerCase());
  const expected = Buffer.from(FAMILY_CODE);
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

export function newSessionId(): string {
  return randomBytes(32).toString("hex");
}
