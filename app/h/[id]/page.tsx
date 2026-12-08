import { HomeOverview } from "@/components/home-overview";
import { loadHouseholdBundle } from "@/lib/households";
import { listDeals } from "@/lib/deals";
import { notFound } from "next/navigation";

export default async function HouseholdHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = await loadHouseholdBundle(id);
  if (!bundle) notFound();
  const { deals, updatedAt } = await listDeals(id).catch(() => ({ deals: [], updatedAt: null }));
  return (
    <HomeOverview deals={deals} dealsUpdatedAt={updatedAt} />
  );
}
