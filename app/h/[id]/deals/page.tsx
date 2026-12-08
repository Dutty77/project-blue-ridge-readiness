import { notFound } from "next/navigation";
import { DealsView } from "@/components/deals-view";
import { readDefense } from "@/lib/catalog";
import { defenseSalesFor, resolveDefense, type DefenseFile } from "@/lib/defense";
import { profileAnswers } from "@/lib/inventory-sheet";
import { householdById } from "@/lib/households";
import { listDeals } from "@/lib/deals";
import { storesFor } from "@/lib/stores-file";

export default async function DealsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!householdById(id)) notFound();
  const { deals, updatedAt } = await listDeals(id);
  const file = readDefense() as unknown as DefenseFile;
  const resolved = resolveDefense(file, id, await profileAnswers(id));
  return <DealsView initialDeals={deals} updatedAt={updatedAt} area={storesFor(id)} defenseSales={defenseSalesFor(file, id, resolved)} />;
}
