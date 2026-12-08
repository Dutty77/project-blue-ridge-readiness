import { Guide } from "@/components/guide";
import { loadHouseholdBundle } from "@/lib/households";
import { notFound } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const bundle = await loadHouseholdBundle((await params).id);
  if (!bundle) notFound();
  return (
    <>
      <h1 className="font-display text-5xl">Stores and deals</h1>
      <p className="mt-2 text-lg">{bundle.meta.place}</p>
      <Guide source={bundle.stores} />
    </>
  );
}
