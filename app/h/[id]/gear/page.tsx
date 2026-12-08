import Link from "next/link";
import { GearView } from "@/components/gear-view";
import { loadHouseholdBundle } from "@/lib/households";
import { notFound } from "next/navigation";

export default async function GearPage({ params }: { params: Promise<{ id: string }> }) {
  const bundle = await loadHouseholdBundle((await params).id);
  if (!bundle) notFound();
  if (!bundle.gear) {
    return (
      <p className="text-lg">
        This household does not have a gear and skills file yet. The rest of the portal is unchanged.
      </p>
    );
  }
  const categories = (bundle.gear as { categories?: unknown[] }).categories;
  if (!Array.isArray(categories) || !categories.length) {
    const note = String((bundle.gear as { categories_note?: string }).categories_note ?? "The general gear plan for this house is not built yet.");
    return (
      <div className="text-lg">
        <h1 className="font-display text-4xl">Gear</h1>
        <p className="mt-2">{note}</p>
        {(bundle.gear as { livestock?: unknown }).livestock ? (
          <p className="mt-2">
            The livestock list is ready: <Link className="font-semibold underline" href={`/h/${bundle.meta.id}/livestock`}>Livestock</Link>.
          </p>
        ) : null}
        <p className="mt-2">
          Power gear is on <Link className="font-semibold underline" href={`/h/${bundle.meta.id}/power`}>Power</Link>.
        </p>
      </div>
    );
  }
  return <GearView gear={bundle.gear} />;
}
