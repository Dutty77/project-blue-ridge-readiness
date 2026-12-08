import { notFound } from "next/navigation";
import { SHOW_PLANNER } from "@/lib/flags";
import { PowerPlanner } from "@/components/power-planner";
import { HOUSEHOLDS, householdById, loadQuestions } from "@/lib/households";
import { profileAnswers } from "@/lib/inventory-sheet";
import { readPlannerData } from "@/lib/power-planner-data";

export default async function PowerPlannerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!SHOW_PLANNER || !householdById(id)) notFound();
  const { planner: full, catalog } = readPlannerData();
  // other houses only contribute their starter appliance list; who lives there, health notes and CPAP details stay private to that house
  const planner = {
    ...full,
    household_defaults: Object.fromEntries(
      Object.entries(full.household_defaults).map(([hh, d]) => [
        hh,
        hh === id ? d : { appliances: d.appliances, defaults: d.defaults },
      ]),
    ),
  };
  const households = HOUSEHOLDS.map((h) => ({ id: h.id, name: h.name, place: h.place }));
  const answers = await profileAnswers(id);
  // option lists for the questions this wizard reuses from the Profile
  const questions = loadQuestions(id);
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
