import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";

export const metadata: Metadata = { title: "Privacy Policy · Project Blue Ridge Readiness" };

export default function PrivacyPage() {
  return (
    <LegalDoc title="Privacy Policy">
      <p>PLACEHOLDER. A privacy lawyer must review this before launch. It is not a privacy policy.</p>
      <p>
        The finished policy will say what Project Blue Ridge Readiness stores: email address, a password hash, household members&apos; labels and ages, pets, a location label and ZIP code, checklist progress, photos, and, for Premium, subscription status from Stripe or a later app-store billing provider. It will name the database host (a new Turso database, not any existing family database) and the host that serves the site.
      </p>
      <p>
        Each account can read and write only its own household. The demo household is sample content. Visitors can browse that sample with no account. If a visitor asks for the 15% tour code, this preview stores that email, the code, and the time of consent so the household can send the code and later notes. Those emails are not shown on the public site. This preview logs email confirmation and password reset links to the server console because no email provider is connected. A launch build must send those links by email and must not print them.
      </p>
      <p>Privacy questions: support@projectblueridgereadiness.com.</p>
    </LegalDoc>
  );
}
