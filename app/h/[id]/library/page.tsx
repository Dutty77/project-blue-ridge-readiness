import { LibraryView } from "@/components/library-view";
import { loadHouseholdBundle } from "@/lib/households";
import { notFound } from "next/navigation";

export default async function LibraryPage({ params }: { params: Promise<{ id: string }> }) {
  const bundle = await loadHouseholdBundle((await params).id);
  if (!bundle) notFound();
  if (!bundle.library) {
    return (
      <p className="text-lg">
        The library has not arrived yet. This page stays quiet until shared/library.json is in
        the data folder.
      </p>
    );
  }
  return <LibraryView library={bundle.library} />;
}
