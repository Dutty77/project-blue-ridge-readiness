import { notFound } from "next/navigation";
import { DealsView } from "@/components/deals-view";
import { TierLock } from "@/components/premium-lock";
import { hasFeature } from "@/lib/entitlements";
import { householdExists } from "@/lib/tenant";
import { readDefense } from "@/lib/catalog";
import { defenseSalesFor, resolveDefense, type DefenseFile } from "@/lib/defense";
import { profileAnswers } from "@/lib/inventory-sheet";
import { listDeals } from "@/lib/deals";
import { storesFor } from "@/lib/stores-file";
import { dealsFollowNote } from "@/lib/location";
import { householdLocation } from "@/lib/location-server";

export default async function DealsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "deals"))) return <TierLock title="Deals" householdId={id} feature="deals" detail="Deals and store Maps links are part of Plus." />;
  const loc = await householdLocation(id);
  const { deals, updatedAt } = await listDeals(id);
  const file = readDefense() as unknown as DefenseFile;
  const resolved = resolveDefense(file, id, await profileAnswers(id));
  const dealsNote = dealsFollowNote(id, loc);
  return <DealsView initialDeals={deals} updatedAt={updatedAt} area={storesFor(id, loc)} defenseSales={defenseSalesFor(file, id, resolved)} dealsNote={dealsNote} hideInStoreDeals={Boolean(dealsNote)} />;
}
