import type { Metadata } from "next";
import { LegalDoc } from "@/components/legal-doc";

export const metadata: Metadata = { title: "Refund policy · Project Blue Ridge Readiness" };

export default function RefundsPage() {
  return (
    <LegalDoc title="Refund policy">
      <p>PLACEHOLDER. Do not treat this as the refund policy customers will receive. Review it before the first charge.</p>
      <p>
        The intended prices are Free, Premium $2.99 per month, $19.99 per year, and $39.99 lifetime. A finished policy will say how monthly and yearly subscriptions are canceled, whether a partial period is refunded, and how a lifetime purchase is handled. App Store and Google Play purchases, if the app is wrapped later, follow those stores&apos; rules and may be handled through RevenueCat rather than Stripe.
      </p>
      <p>This preview cannot charge a card. The local Premium switch does not create a payment.</p>
      <p>Refund questions: support@projectblueridgereadiness.com.</p>
    </LegalDoc>
  );
}
