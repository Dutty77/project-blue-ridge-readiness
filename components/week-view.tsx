"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ShopRow, type WeekLine } from "@/components/shop-row";
import { useProgress } from "@/components/progress-provider";
import { nyToday, prettyDate, weekForDate } from "@/lib/dates";
import { money } from "@/lib/format";
import { PrintButton } from "@/components/print-button";
import { useLists } from "@/components/bundle";
import { ListFilters } from "@/components/list-filters";
import { RemovedSection, useHidden } from "@/components/hidden";
import { itemPassesFilters, type FilterState } from "@/lib/question-schema";
import { buildCategoryIndex, buildFoldGroups, foldLabel, foldSelectionKeys, weekLineCategory } from "@/lib/category-filter";

type Week = {
  week: number;
  date: string;
  theme: string;
  stores?: string[];
  items: WeekLine[];
  est_cost: number;
  cumulative: number;
  dog_items: WeekLine[];
  dog_cost: number;
  est_cost_with_dog?: number;
  note?: string;
};

const FOLD_VALUE = /^(grp|chip|macro|sub):/;

/** Groups this week's lines by category, so the folding filter only offers what is on this week's lists. */
function weekAsLists(lines: WeekLine[], kind: "food" | "health", index: Map<string, string>) {
  const byCategory = new Map<string, WeekLine[]>();
  for (const line of lines) {
    const category = weekLineCategory(kind, String(line.key), index);
    byCategory.set(category, [...(byCategory.get(category) ?? []), line]);
  }
  return { categories: [...byCategory].map(([category, items]) => ({ category, items: items as unknown as Record<string, unknown>[] })) };
}

export function WeekView() {
  const bundle = useLists();
  const food = bundle.weeklyFood.weeks as Week[];
  const health = bundle.weeklyHealth.weeks as Week[];
  const foodData = bundle.food;
  const healthData = bundle.health;
  const { meta } = bundle;
  const router = useRouter();
  const params = useSearchParams();
  const [today, setToday] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>({});
  useEffect(() => {
    setToday(nyToday());
  }, []);
  const auto = weekForDate(today ?? "2026-12-04");
  const maxWeek = Math.max(food.length, health.length, 1);
  const requested = Number(params.get("week"));
  const week = requested >= 1 && requested <= maxWeek ? requested : Math.min(auto.week, maxWeek);
  const { isHidden } = useHidden();
  // Leave "Don't need" items out of the lines, the week cost and the running total.
  const trim = (w: Week, kind: "food" | "health"): Week => {
    const items = w.items.filter((i) => !isHidden(`${kind}:${i.key}`));
    const dog = (w.dog_items ?? []).filter((i) => !isHidden(`dog${kind}:${i.key}`));
    if (items.length === w.items.length && dog.length === (w.dog_items ?? []).length) return w;
    const est = items.reduce((s, i) => s + Number(i.cost || 0), 0);
    const dogCost = dog.reduce((s, i) => s + Number(i.cost || 0), 0);
    return { ...w, items, dog_items: dog, est_cost: Math.round(est * 100) / 100, dog_cost: Math.round(dogCost * 100) / 100, est_cost_with_dog: est + dogCost };
  };
  const removedSoFar = (weeks: Week[], kind: "food" | "health", upTo: number) =>
    weeks.filter((w) => w.week <= upTo).reduce((s, w) => s + (w.est_cost - trim(w, kind).est_cost), 0);
  const foodRaw = food.find((entry) => entry.week === week) ?? emptyWeek(week);
  const healthRaw = health.find((entry) => entry.week === week) ?? emptyWeek(week);
  const foodWeek = { ...trim(foodRaw, "food"), cumulative: foodRaw.cumulative - removedSoFar(food, "food", week) };
  const healthWeek = { ...trim(healthRaw, "health"), cumulative: healthRaw.cumulative - removedSoFar(health, "health", week) };
  const { isChecked } = useProgress();
  // Folding category filter, built from this week's lines. Progress is how many of them are checked this week.
  const categoryIndex = useMemo(() => buildCategoryIndex(bundle.food as never, bundle.health as never), [bundle.food, bundle.health]);
  const weekGroups = useMemo(
    () => buildFoldGroups({ food: weekAsLists(foodWeek.items, "food", categoryIndex), health: weekAsLists(healthWeek.items, "health", categoryIndex) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [week, foodWeek.items.length, healthWeek.items.length, categoryIndex],
  );
  const foldStat = (key: string) => {
    const [kind, ...rest] = key.split(":");
    return { need: 1, have: isChecked(`${kind}:${week}:${rest.join(":")}`) ? 1 : 0 };
  };
  const foldValue = (Array.isArray(filters.category) ? filters.category : filters.category ? [filters.category] : []).find((v) => FOLD_VALUE.test(v)) ?? null;
  const foldId = foldValue ? foldValue.split("|")[0] : null;
  const foldKeys = foldId ? foldSelectionKeys(weekGroups, foldId) : null;
  // A category picked on another week that is not on this week's lists: clear it.
  useEffect(() => {
    if (foldId && !foldKeys) setFilters((f) => ({ ...f, category: [] }));
  }, [foldId, foldKeys]);
  const rest: FilterState = foldId ? { ...filters, category: [] } : filters;
  const inFold = (kind: "food" | "health", key: string) => !foldKeys || foldKeys.has(`${kind}:${key}`);
  const foodLines = foodWeek.items.filter(
    (item) => inFold("food", String(item.key)) && itemPassesFilters({ ...item, listKind: "food" } as Record<string, unknown>, rest),
  );
  const healthLines = healthWeek.items.filter(
    (item) => inFold("health", String(item.key)) && itemPassesFilters({ ...item, listKind: "health" } as Record<string, unknown>, rest),
  );
  const foldName = foldId && foldKeys ? foldLabel(weekGroups, foldId) : "";

  function go(next: number) {
    router.push(`/h/${meta.id}/week?week=${next}`);
  }

  const foodChecked = foodLines.filter((item) => isChecked(`food:${week}:${item.key}`)).length;
  const healthChecked = healthLines.filter((item) => isChecked(`health:${week}:${item.key}`)).length;

  return (
    <div>
      <p className="eyebrow no-print" style={{ textAlign: "center" }}>
        Week {week} of {maxWeek}
      </p>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness</p>
        <p>
          {meta.name}
          {meta.relation ? ` · ${meta.relation}` : ""} · {meta.place} · Week {week} ·{" "}
          {prettyDate(foodWeek.date)}
        </p>
      </div>
      <h1 className="font-display mt-1 text-4xl text-[var(--forest)]">
        Week of {prettyDate(foodWeek.date)}
      </h1>
      <div className="mt-3 flex justify-center">
        <PrintButton label="Print this week's lists" />
      </div>
      {auto.phase === "before" && week === auto.week ? (
        <p className="mt-3 rounded-2xl bg-[#f3e0c4] px-4 py-3 text-lg leading-relaxed">
          Coming up. Week 1 starts Friday, January 1, 2027. You can look through the later weeks
          now. The boxes wait until you shop.
        </p>
      ) : null}
      {auto.phase === "after" ? (
        <p className="mt-3 rounded-2xl bg-[#f3e0c4] px-4 py-3 text-lg leading-relaxed">
          The 52 weeks ended with the week of December 24, 2027. Keep rotating what you eat, and
          use Full Inventory to see what is still short.
        </p>
      ) : null}
      {week !== auto.week ? (
        <p className="mt-3 text-lg">
          <Link className="font-semibold text-[var(--campfire-deep)] underline" href={`/h/${meta.id}/week`}>
            Back to {auto.phase === "before" ? "the coming week" : `week ${auto.week}`}
          </Link>
        </p>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-14 bg-[var(--card)] text-base"
          disabled={week <= 1}
          onClick={() => go(week - 1)}
        >
          Previous week
        </Button>
        <Button type="button" className="h-14 text-base" disabled={week >= maxWeek} onClick={() => go(week + 1)}>
          Next week
        </Button>
      </div>

      {week === 1 ? <BeforeWeek bundle={bundle} /> : null}
      <ListFilters value={filters} onChange={setFilters} foldCategories foldGroups={weekGroups} foldStat={foldStat} />

      <section className="mt-8">
        <h2 className="font-display text-3xl">Food · {foodWeek.theme}</h2>
        <p className="mt-1 text-lg">
          {money(foodWeek.est_cost)} this week · {money(foodWeek.cumulative)} of food so far ·{" "}
          {foodChecked} of {foodLines.length} checked
        </p>
        {foodWeek.stores?.length ? (
          <p className="text-base text-[var(--ink-soft)]">Stores: {foodWeek.stores.join(", ")}</p>
        ) : null}
        {foldName && foodLines.length === 0 ? (
          <p className="mt-3 text-lg leading-relaxed">No food lines this week are in {foldName}.</p>
        ) : null}
        <ul className="mt-4 space-y-3">
          {foodLines.map((item) => (
            <ShopRow
              key={item.key}
              checkKey={`food:${week}:${item.key}`}
              line={item}
              codes={foodData.status_codes}
            />
          ))}
        </ul>
        {foodWeek.note ? <p className="mt-3 text-lg leading-relaxed">{foodWeek.note}</p> : null}
        {meta.hasDog ? (
          <DogBlock
            title="Dog food this week"
            cost={foodWeek.dog_cost}
            withDog={foodWeek.est_cost_with_dog ?? foodWeek.est_cost + foodWeek.dog_cost}
            lines={foodWeek.dog_items ?? []}
            prefix={`food-dog:${week}`}
            codes={foodData.status_codes}
          />
        ) : null}
      </section>

      <section className="mt-10">
        <h2 className="font-display text-3xl">Health and gear · {healthWeek.theme}</h2>
        <p className="mt-1 text-lg">
          {money(healthWeek.est_cost)} this week · {money(healthWeek.cumulative)} of health and gear
          so far · {healthChecked} of {healthLines.length} checked
        </p>
        {healthLines.length === 0 ? (
          <p className="mt-3 text-lg leading-relaxed">
            {foldName ? `No health or gear lines this week are in ${foldName}.` : healthWeek.note || "Nothing new on the people list this week."}
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {healthLines.map((item) => (
              <ShopRow
                key={item.key}
                checkKey={`health:${week}:${item.key}`}
                line={item}
                codes={healthData.status_codes}
              />
            ))}
          </ul>
        )}
        {healthWeek.note && healthLines.length > 0 ? (
          <p className="mt-3 text-lg leading-relaxed">{healthWeek.note}</p>
        ) : null}
        {meta.hasDog ? (
          <DogBlock
            title="Dog health this week"
            cost={healthWeek.dog_cost}
            withDog={healthWeek.est_cost_with_dog ?? healthWeek.est_cost + healthWeek.dog_cost}
            lines={healthWeek.dog_items ?? []}
            prefix={`health-dog:${week}`}
            codes={healthData.status_codes}
          />
        ) : week === 1 ? (
          <p className="mt-4 text-lg">
            <Link className="font-semibold underline" href={`/h/${meta.id}/profile`}>
              Add your pet in your profile.
            </Link>
          </p>
        ) : null}
      </section>
      <RemovedForWeek />
    </div>
  );
}

function DogBlock({
  title,
  cost,
  withDog,
  lines,
  prefix,
  codes,
}: {
  title: string;
  cost: number;
  withDog: number;
  lines: WeekLine[];
  prefix: string;
  codes: Record<string, string>;
}) {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-[var(--bark)] p-4">
      <h3 className="text-xl font-semibold">
        {title} · {money(cost)}
      </h3>
      <p className="mt-1 text-base">
        Outside the $50 people total. With the dog, this week is {money(withDog)}. EBT does not buy
        pet food or pet medicine.
      </p>
      {lines.length === 0 ? (
        <p className="mt-2 text-base">No dog items this week.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {lines.map((item) => (
            <ShopRow key={item.key} checkKey={`${prefix}:${item.key}`} line={item} codes={codes} />
          ))}
        </ul>
      )}
    </div>
  );
}

function RemovedForWeek() {
  return <RemovedSection prefixes={["food", "health", "dogfood", "doghealth", "gear"]} />;
}

function emptyWeek(week: number): Week {
  return {
    week,
    date: "",
    theme: "Nothing scheduled this week",
    items: [],
    est_cost: 0,
    cumulative: 0,
    dog_items: [],
    dog_cost: 0,
  };
}

function BeforeWeek({ bundle }: { bundle: ReturnType<typeof useLists> }) {
  const foodPre = (bundle.weeklyFood as { pre_start?: { note?: string; gear_total?: number; date?: string; total?: number; items?: WeekLine[] } }).pre_start;
  const healthPre = (bundle.weeklyHealth as { pre_start?: { note?: string; date?: string; total?: number; items?: WeekLine[] } }).pre_start;
  const gear = Array.isArray(bundle.food.gear) ? bundle.food.gear : [];
  if (!foodPre && !healthPre && gear.length === 0) return null;
  return (
    <section className="sign-panel mt-6 p-4">
      <h2 className="font-display text-3xl">Before Week 1</h2>
      {foodPre?.note ? <p className="mt-2 text-lg">{foodPre.note}</p> : null}
      {foodPre?.gear_total ? (
        <p className="mt-2 text-lg">Pantry gear {money(foodPre.gear_total)}, outside the weekly $50.</p>
      ) : null}
      {gear.length > 0 ? (
        <ul className="mt-3 space-y-3">
          {gear.map((item) => (
            <ShopRow
              key={item.key}
              checkKey={`pre:gear:${item.key}`}
              line={{
                key: item.key,
                item: item.name,
                packs: item.qty ?? 1,
                pack: item.pack,
                cost: item.est_cost ?? item.pack_price ?? 0,
                store: item.best_store ?? "",
                url: item.url,
                status: item.price_status ?? "",
              }}
              codes={bundle.food.status_codes}
            />
          ))}
        </ul>
      ) : null}
      {healthPre?.note ? (
        <p className="mt-4 text-lg">
          {healthPre.date ? `${healthPre.date}. ` : ""}
          {healthPre.note}
          {healthPre.total ? ` ${money(healthPre.total)}.` : ""}
        </p>
      ) : null}
      {healthPre?.items?.length ? (
        <ul className="mt-3 space-y-3">
          {healthPre.items.map((item) => (
            <ShopRow
              key={item.key}
              checkKey={`pre:health:${item.key}`}
              line={item}
              codes={bundle.health.status_codes}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
