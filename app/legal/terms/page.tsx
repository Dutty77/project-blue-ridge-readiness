import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";

export const metadata: Metadata = { title: "Terms of Service · Project Blue Ridge Readiness" };

export default function TermsPage() {
  return (
    <LegalDoc title="Terms of Service">
      <p>PLACEHOLDER. Counsel must replace this page before anyone is asked to pay or before the app is offered to the public.</p>
      <p>
        Project Blue Ridge Readiness is an emergency-preparedness and stockpile planning tool operated for its owner, Sarah Dutton. A finished terms page will cover who may create an account, acceptable use, the difference between Free and Premium, and that the lists are planning aids, not professional, medical, legal, or survival advice.
      </p>
      <p>
        Accounts are one household each. The demo household is a read-only sample. Do not upload someone else&apos;s personal information. Premium prices intended for launch are $2.99 per month, $19.99 per year, and $39.99 lifetime, billed later through a real Stripe account in live mode or through the app stores. This preview does not take payment.
      </p>
      <p>Contact for questions about these placeholder terms: support@projectblueridgereadiness.com.</p>
    </LegalDoc>
  );
}
