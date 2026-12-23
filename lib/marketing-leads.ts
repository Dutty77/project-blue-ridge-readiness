import { randomBytes } from "node:crypto";
import { emailLooksValid, normalizeEmail } from "@/lib/accounts";
import { getStore } from "@/lib/db";

export const TOUR_DISCOUNT_PERCENT = 15;

export type LeadResult =
  | { ok: true; code: string }
  | { ok: false; status: number; error: string };

function newLeadCode(): string {
  return `PBR${TOUR_DISCOUNT_PERCENT}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

/** Save a remarketing email. Does not create an account or a session. */
export async function saveTourLead(emailRaw: string, consent: boolean): Promise<LeadResult> {
  const email = normalizeEmail(emailRaw);
  if (!emailLooksValid(email)) {
    return { ok: false, status: 400, error: "Enter a valid email address." };
  }
  if (!consent) {
    return { ok: false, status: 400, error: "Please agree to receive the code and later notes by email." };
  }

  const store = await getStore();
  const existing = await store.get("SELECT code FROM marketing_leads WHERE email_lower = ?", [email]);
  if (existing?.code) {
    return { ok: true, code: String(existing.code) };
  }

  const code = newLeadCode();
  try {
    await store.run(
      `INSERT INTO marketing_leads (id, email, email_lower, code, source, consent_remarketing, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [randomBytes(12).toString("hex"), email, email, code, "premium-tour", Date.now()],
    );
  } catch {
    const again = await store.get("SELECT code FROM marketing_leads WHERE email_lower = ?", [email]);
    if (again?.code) return { ok: true, code: String(again.code) };
    return { ok: false, status: 500, error: "Could not save that email. Try again." };
  }
  return { ok: true, code };
}
