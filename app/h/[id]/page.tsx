import { HomeOverview } from "@/components/home-overview";
import { loadHouseholdBundle } from "@/lib/households";
import { listDeals } from "@/lib/deals";
import { hasFeature } from "@/lib/entitlements";
import { notFound } from "next/navigation";

export default async function HouseholdHome({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = await loadHouseholdBundle(id);
  if (!bundle) notFound();
  const { deals, updatedAt } = (await hasFeature(id, "deals"))
    ? await listDeals(id).catch(() => ({ deals: [], updatedAt: null }))
    : { deals: [], updatedAt: null };
  return (
    <HomeOverview deals={deals} dealsUpdatedAt={updatedAt} />
  );
}
