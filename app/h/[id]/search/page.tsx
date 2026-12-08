import { SearchView } from "@/components/search-view";
import { readDefense, readPower } from "@/lib/catalog";
import { resolveDefense, type DefenseFile } from "@/lib/defense";
import { profileAnswers } from "@/lib/inventory-sheet";
import { buildSeedBankView } from "@/lib/seed-bank";

export default async function SearchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const power = readPower() as { categories: Array<{ category: string; items: Array<{ key: string; name: string; generic_name?: string; pick?: string }> }> };
  const items = power.categories.flatMap((c) =>
    c.items.map((i) => ({ key: `power:${i.key}`, name: i.name, extra: [i.generic_name, i.pick].filter(Boolean).join(" "), section: `Power · ${c.category}` })),
  );
  // Hunting & Defense: leave out what this house never sees (e.g. df016 and df029 in Virginia)
  const defense = resolveDefense(readDefense() as unknown as DefenseFile, id, await profileAnswers(id));
  const defenseItems = defense.items
    .filter((i) => i.fit !== "no")
    .map((i) => ({ key: `defense:${i.key}`, name: i.name, extra: [i.generic_name, i.pick].filter(Boolean).join(" "), section: `Hunting & Defense · ${i.category}` }));
  // Garden Seed Bank: only what this house sees (its region, and the crops it eats)
  const seedView = buildSeedBankView(id, await profileAnswers(id));
  const seedItems = (seedView?.categories ?? []).flatMap((c) =>
    c.items.map((i) => ({ key: i.key, name: i.name, extra: i.varieties.map((v) => v.name).join(" "), section: `Seed Bank · ${c.label}` })),
  );
  return <SearchView extra={[...items, ...defenseItems, ...seedItems]} />;
}
