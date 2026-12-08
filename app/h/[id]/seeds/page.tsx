import { notFound } from "next/navigation";
import { TierLock } from "@/components/premium-lock";
import { SeedBankViewClient } from "@/components/seed-bank-view";
import { hasFeature } from "@/lib/entitlements";
import { householdExists } from "@/lib/tenant";
import { profileAnswers } from "@/lib/inventory-sheet";
import { buildSeedBankView } from "@/lib/seed-bank";
import { withDbSeedPrices } from "@/lib/seed-prices";


export default async function SeedsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "seeds"))) return <TierLock title="Seed Bank" householdId={id} feature="seeds" detail="Basic can browse the supply lists. Plus opens the seed bank planner." />;
  const answers = await profileAnswers(id).catch(() => ({}));
  const base = buildSeedBankView(id, answers);
  if (!base) return <p className="text-lg">The Seed Bank is not set up for this house yet.</p>;
  const view = await withDbSeedPrices(base);
  return <SeedBankViewClient view={view} />;
}
