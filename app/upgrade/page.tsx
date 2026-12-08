import type { Metadata } from "next";

export const instant = false;
import Link from "next/link";
import { cookies } from "next/headers";
import { UpgradePanel } from "@/components/upgrade-panel";
import { ScriptTitle } from "@/components/r4";
import { LegalLinks } from "@/components/legal-links";
import { devBillingEnabled, stripeTestReady } from "@/lib/billing";
import { entitlementFor } from "@/lib/entitlements";
import { memberFromRequest } from "@/lib/session";

export const metadata: Metadata = { title: "Upgrade · Project Blue Ridge Readiness" };

export default async function UpgradePage() {
  const jar = await cookies();
  const session = jar.get("drp_session")?.value;
  const member = await memberFromRequest(
    new Request("http://localhost/upgrade", {
      headers: session ? { cookie: `drp_session=${session}` } : {},
    }),
  );
  const ent = member ? await entitlementFor(member.householdId) : null;
  return (
    <div>
      <nav className="nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <Link className="brand !block" href="/">
            Project Blue Ridge Readiness
          </Link>
          <ul style={{ justifyContent: "flex-end" }}>
            <li>
              <Link className="l" href={member ? `/h/${member.householdId}` : "/"}>
                <small>←</small>
                {member ? "Household" : "Home"}
              </Link>
            </li>
          </ul>
        </div>
      </nav>
      <main className="band cream from-green" style={{ minHeight: "80vh", paddingTop: "calc(var(--tear) + 120px)" }}>
        <div className="in">
          <ScriptTitle className="small" />
          <p className="eyebrow mt-4">Free and Premium</p>
          <h1 className="font-display text-6xl text-[var(--green)]">Upgrade</h1>
          <p className="mt-3 max-w-3xl text-xl leading-relaxed">
            Preview only. Stripe stays in test mode, and no live payment account is connected. Prices shown here are the ones to charge later: Free, Premium $2.99/month, $19.99/year, or $39.99 lifetime.
          </p>
          <UpgradePanel
            signedIn={Boolean(member)}
            tier={ent?.tier ?? "free"}
            devToggle={devBillingEnabled()}
            stripeReady={stripeTestReady().ok}
          />
          <div className="mt-8">
            <LegalLinks />
          </div>
        </div>
      </main>
    </div>
  );
}
