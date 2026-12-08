import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { householdById, type HouseholdMeta } from "@/lib/households";
import { entitlementFor } from "@/lib/entitlements";
import { memberFromRequest, type Member } from "@/lib/session";

/** The bundled sample. It stays readable and never accepts writes. */
export const DEMO_HOUSEHOLD_ID = "demo";

function rowToMeta(row: Record<string, unknown>): HouseholdMeta {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    place: String(row.place ?? ""),
    people: String(row.people ?? ""),
    pets: String(row.pets ?? ""),
    hasDog: Number(row.has_dog) === 1,
    code: String(row.code ?? ""),
    readToken: String(row.read_token ?? ""),
    storesHeading: String(row.stores_heading || "# Stores"),
    foodBudget: Number(row.food_budget) || 50,
    healthBudget: Number(row.health_budget) || 50,
    gearBudget: row.gear_budget == null || row.gear_budget === "" ? null : Number(row.gear_budget),
  };
}

/** Bundled households (the demo) plus households created at sign-up. */
export async function resolveHousehold(id: string): Promise<HouseholdMeta | null> {
  const bundled = householdById(id);
  if (bundled) return bundled;
  if (!id) return null;
  const store = await getStore();
  const row = await store.get("SELECT * FROM household_access WHERE id = ?", [id]);
  return row ? rowToMeta(row) : null;
}

export async function householdExists(id: string): Promise<boolean> {
  return (await resolveHousehold(id)) !== null;
}

const SAMPLE_MEMBER: Member = {
  id: 0,
  username: "sample",
  householdId: DEMO_HOUSEHOLD_ID,
  email: "",
  role: "member",
  emailVerified: true,
  onboardingComplete: true,
};

export type HouseholdAccess =
  | { ok: true; member: Member }
  | { ok: false; response: NextResponse };

/**
 * Every household API should call this.
 * Reads of the demo sample are public. Every other read, and every write, stays inside the signed-in household.
 * The owner role does not cross households.
 */
export async function authorizeHousehold(
  request: Request,
  householdId: string,
  mode: "read" | "write",
): Promise<HouseholdAccess> {
  const meta = await resolveHousehold(householdId);
  if (!meta) {
    return { ok: false, response: NextResponse.json({ error: "Unknown household." }, { status: 404 }) };
  }
  const member = await memberFromRequest(request);
  if (householdId !== DEMO_HOUSEHOLD_ID) {
    const ent = await entitlementFor(householdId);
    if (ent.tier === "none") {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Choose a plan to use this household.", upgrade: "/upgrade" },
          { status: 402 },
        ),
      };
    }
  }
  if (mode === "write") {
    if (!member) {
      return { ok: false, response: NextResponse.json({ error: "Sign in first." }, { status: 401 }) };
    }
    if (householdId === DEMO_HOUSEHOLD_ID) {
      return {
        ok: false,
        response: NextResponse.json({ error: "The demo household is a read-only sample." }, { status: 403 }),
      };
    }
    if (member.householdId !== householdId) {
      return {
        ok: false,
        response: NextResponse.json({ error: "That household belongs to another account." }, { status: 403 }),
      };
    }
    return { ok: true, member };
  }
  if (member && member.householdId === householdId) return { ok: true, member };
  if (householdId === DEMO_HOUSEHOLD_ID) return { ok: true, member: { ...SAMPLE_MEMBER } };
  if (!member) {
    return { ok: false, response: NextResponse.json({ error: "Sign in first." }, { status: 401 }) };
  }
  return {
    ok: false,
    response: NextResponse.json({ error: "That household belongs to another account." }, { status: 403 }),
  };
}
