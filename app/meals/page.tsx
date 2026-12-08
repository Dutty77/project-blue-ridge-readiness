import { Guide } from "@/components/guide";
import { PrintButton } from "@/components/print-button";
import { readGuide } from "@/lib/read-guide";

export default function MealsPage() {
  return (
    <>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness</p>
        <p>Example Town pantry meals for three adults</p>
      </div>
      <div className="mb-4">
        <PrintButton label="Print meals" addedLink={false} />
      </div>
      <Guide source={readGuide("meals.md")} />
    </>
  );
}
