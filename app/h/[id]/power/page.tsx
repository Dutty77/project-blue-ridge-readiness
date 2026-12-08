import { notFound } from "next/navigation";
import { PowerView } from "@/components/power-view";
import { readPower } from "@/lib/catalog";
import { loadQuestions } from "@/lib/households";
import { householdExists } from "@/lib/tenant";
import { profileAnswers } from "@/lib/inventory-sheet";
import { resolvePower, type PowerFile } from "@/lib/power";

export default async function PowerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  const power = readPower() as unknown as PowerFile & { summary?: unknown; priced?: string };
  const answers = await profileAnswers(id);
  const resolved = resolvePower(power, id, answers);
  const items = resolved.items.map((i) => ({
    key: i.key, name: i.name, generic_name: i.generic_name, pick: i.pick, rating: i.rating, year_qty: i.year_qty, add_more: i.add_more,
    unit: i.unit, price: i.price ?? null, est_cost: i.est_cost ?? null, best_store: i.best_store, url: i.url ?? null, price_status: i.price_status,
    tier: i.tier, scenario: i.scenario, season: i.season, notes: i.notes, sale: i.sale ?? null, category: i.category, fit: i.fit,
    openQuestions: i.openQuestions, owned: i.owned, ownedNote: i.ownedNote ?? null, dupOf: i.dupOf ?? null, related: i.related ?? null,
    isAlternative: i.isAlternative, alternative_to: i.alternative_to ?? null, counted: i.counted, count_in_totals: i.count_in_totals !== false, cost: i.cost,
  }));
  const questions = new Map(loadQuestions(id).sections.flatMap((s) => s.questions.map((q) => [q.id, q.label] as const)));
  return (
    <PowerView
      items={items}
      totals={resolved.totals}
      countedItems={resolved.countedItems}
      cpapCount={resolved.cpapCount}
      maintenance={resolved.maintenance.map((m) => ({ id: m.id, task: m.task, frequency: m.frequency, season: m.season ?? "", items: m.items ?? [], note: m.note ?? "", fit: m.fit }))}
      sizing={resolved.sizing ?? null}
      priced={power.priced ?? ""}
      questionLabels={Object.fromEntries(questions)}
    />
  );
}
