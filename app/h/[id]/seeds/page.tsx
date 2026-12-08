import { notFound } from "next/navigation";
import { SeedBankViewClient } from "@/components/seed-bank-view";
import { householdById } from "@/lib/households";
import { profileAnswers } from "@/lib/inventory-sheet";
import { buildSeedBankView } from "@/lib/seed-bank";
import { withDbSeedPrices } from "@/lib/seed-prices";


export default async function SeedsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!householdById(id)) notFound();
  const answers = await profileAnswers(id).catch(() => ({}));
  const base = buildSeedBankView(id, answers);
  if (!base) return <p className="text-lg">The Seed Bank is not set up for this house yet.</p>;
  const view = await withDbSeedPrices(base);
  return <SeedBankViewClient view={view} />;
}
