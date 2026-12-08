import { Guide } from "@/components/guide";
import { PrintButton } from "@/components/print-button";
import { loadHouseholdBundle } from "@/lib/households";
import { notFound } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const bundle = await loadHouseholdBundle((await params).id);
  if (!bundle) notFound();
  return (
    <>
      <PrintButton label="Print meals" addedLink={false} />
      <Guide source={bundle.meals} />
    </>
  );
}
