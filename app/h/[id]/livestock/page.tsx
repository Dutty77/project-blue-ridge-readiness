import { notFound } from "next/navigation";
import { LivestockView } from "@/components/livestock-view";
import { householdById, loadHouseholdBundle } from "@/lib/households";

export default async function LivestockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = await loadHouseholdBundle(id);
  if (!bundle) notFound();
  const livestock = (bundle.gear as { livestock?: Record<string, unknown> } | null)?.livestock;
  if (!livestock) {
    return <p className="text-lg">There is no livestock list for this household.</p>;
  }
  const partners = ((livestock.shared_with as string[] | undefined) ?? []).map((p) => householdById(p)?.name ?? p);
  return <LivestockView livestock={livestock} partners={partners} />;
}
