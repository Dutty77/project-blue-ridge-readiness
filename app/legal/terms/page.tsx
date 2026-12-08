import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";

export const metadata: Metadata = { title: "Terms of Service · Project Blue Ridge Readiness" };

export default function TermsPage() {
  return (
    <LegalDoc title="Terms of Service">
      <p>PLACEHOLDER. Counsel must replace this page before anyone is asked to pay or before the app is offered to the public.</p>
      <p>
        Project Blue Ridge Readiness is an emergency-preparedness and stockpile planning tool operated for its owner, Sarah Dutton. A finished terms page will cover who may create an account, acceptable use, the difference between Basic, Plus, and Premium, and that the lists are planning aids, not professional, medical, legal, or survival advice.
      </p>
      <p>
        A household needs a paid plan before the lists open. There is no free plan and no free trial. Intended prices: Basic $2.99 per month (monthly only); Plus $5.99 per month or $59.99 per year; Premium $9.99 per month or $99.99 per year. Premium households may invite other people to sign in to that same household. The demo household is a read-only sample. This preview does not take payment.
      </p>
      <p>Contact for questions about these placeholder terms: support@projectblueridgereadiness.com.</p>
    </LegalDoc>
  );
}
