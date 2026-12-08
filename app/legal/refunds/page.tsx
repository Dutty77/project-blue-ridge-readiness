import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";

export const metadata: Metadata = { title: "Refund policy · Project Blue Ridge Readiness" };

export default function RefundsPage() {
  return (
    <LegalDoc title="Refund policy">
      <p>PLACEHOLDER. Do not treat this as the refund policy customers will receive. Review it before the first charge.</p>
      <p>
        The intended prices are Basic $2.99 per month, Plus $5.99 per month or $59.99 per year, and Premium $9.99 per month or $99.99 per year. There is no free plan and no lifetime price. A finished policy will say how a monthly or yearly subscription is canceled, whether a partial period is refunded, and what happens on a downgrade. App Store and Google Play purchases, if the app is wrapped later, follow those stores&apos; rules and may be handled through RevenueCat rather than Stripe.
      </p>
      <p>This preview cannot charge a card. The local plan switch does not create a payment.</p>
      <p>Refund questions: support@projectblueridgereadiness.com.</p>
    </LegalDoc>
  );
}
