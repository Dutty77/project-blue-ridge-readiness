import { notFound } from "next/navigation";
import { SHOW_PLANNER } from "@/lib/flags";
import { PowerPlanner } from "@/components/power-planner";
import { TierLock } from "@/components/premium-lock";
import { hasFeature } from "@/lib/entitlements";
import { loadQuestions } from "@/lib/households";
import { householdExists, resolveHousehold } from "@/lib/tenant";
import { profileAnswers } from "@/lib/inventory-sheet";
import { readPlannerData } from "@/lib/power-planner-data";
import { applyLocationToPlanner, resolveLocation } from "@/lib/location";

export default async function PowerPlannerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "power-planner"))) return <TierLock title="Blackout power planner" householdId={id} feature="power-planner" detail="Basic can browse the power list. Plus opens the blackout power planner." />;
  if (!SHOW_PLANNER) notFound();
  const { planner: full, catalog } = readPlannerData();
  const answers = await profileAnswers(id);
  const meta = await resolveHousehold(id);
  const loc = resolveLocation(id, answers, meta?.place);
  // other houses only contribute their starter appliance list; who lives there, health notes and CPAP details stay private to that house
  const planner = applyLocationToPlanner({
    ...full,
    household_defaults: Object.fromEntries(
      Object.entries(full.household_defaults).map(([hh, d]) => [
        hh,
        hh === id ? d : { appliances: d.appliances, defaults: d.defaults },
      ]),
    ),
  }, id, loc);
  const households = meta ? [{ id: meta.id, name: meta.name, place: loc.place || meta.place }] : [];
  // option lists for the questions this wizard reuses from the Profile
  const questions = loadQuestions(id, answers);
  const options: Record<string, Array<{ value: string; label: string }>> = {};
  for (const s of questions.sections) {
    for (const q of s.questions) {
      if (["power_already_owned", "panel_brand", "water_source", "own_or_rent", "wind_site", "climate_priorities"].includes(q.id) && Array.isArray((q as { options?: unknown }).options)) {
        options[q.id] = (q as unknown as { options: Array<{ value: string; label: string }> }).options.map((o) => ({ value: String(o.value), label: o.label }));
      }
    }
  }
  return <PowerPlanner householdId={id} planner={planner} catalog={catalog} answers={answers} options={options} households={households} />;
}
