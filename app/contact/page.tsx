import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";

export const metadata: Metadata = { title: "Contact · Project Blue Ridge Readiness" };

export default function ContactPage() {
  return (
    <LegalDoc title="Contact">
      <p>PLACEHOLDER. This address is the support contact to publish. It is not a monitored inbox until launch.</p>
      <p>
        Email <a href="mailto:support@projectblueridgereadiness.com">support@projectblueridgereadiness.com</a> for account help, billing questions, and privacy requests.
      </p>
      <p>Owner: Sarah Dutton. Product name: Project Blue Ridge Readiness.</p>
    </LegalDoc>
  );
}
