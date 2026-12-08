import { notFound } from "next/navigation";
import { LivestockView } from "@/components/livestock-view";
import { TierLock } from "@/components/premium-lock";
import { hasFeature } from "@/lib/entitlements";
import { householdById, loadHouseholdBundle } from "@/lib/households";
import { householdExists } from "@/lib/tenant";

export default async function LivestockPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "livestock"))) return <TierLock title="Livestock" householdId={id} feature="livestock" detail="Basic can browse the supply lists. Plus opens the livestock planner." />;
  const bundle = await loadHouseholdBundle(id);
  if (!bundle) notFound();
  const livestock = (bundle.gear as { livestock?: Record<string, unknown> } | null)?.livestock;
  if (!livestock) {
    return <p className="text-lg">There is no livestock list for this household.</p>;
  }
  const partners = ((livestock.shared_with as string[] | undefined) ?? []).map((p) => householdById(p)?.name ?? p);
  return <LivestockView livestock={livestock} partners={partners} />;
}
