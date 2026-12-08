"use client";

import { useEffect, useState } from "react";
import { Guide } from "@/components/guide";
import { SaveBox } from "@/components/save-box";
import { useProgress } from "@/components/progress-provider";
import { nyToday, prettyDate, weekForDate } from "@/lib/dates";
import { money, percent, plainNote } from "@/lib/format";
import { useLists } from "@/components/bundle";
import { TrailMeter } from "@/components/trail-meter";
import { useHidden } from "@/components/hidden";

export function HomeView() {
  const { food, health, weeklyFood: foodWeeks, weeklyHealth: healthWeeks, plan, meta } = useLists();
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    setToday(nyToday());
  }, []);
  const { week, phase } = weekForDate(today ?? "2026-12-04");
  const foodWeek =
    foodWeeks.weeks.find((entry) => entry.week === week) ?? foodWeeks.weeks[0];
  const healthWeek =
    healthWeeks.weeks.find((entry) => entry.week === week) ?? healthWeeks.weeks[0];
  const { isChecked, have } = useProgress();
  const { isHidden } = useHidden();
  const keep = (kind: string) => (item: { key: string }) => !isHidden(`${kind}:${item.key}`);
  const sumCost = (items: Array<{ cost: number }>) => items.reduce((s, i) => s + Number(i.cost || 0), 0);
  const foodItems = foodWeek.items.filter(keep("food"));
  const healthItems = healthWeek.items.filter(keep("health"));
  const foodCost = foodItems.length === foodWeek.items.length ? foodWeek.est_cost : sumCost(foodItems);
  const healthCost = healthItems.length === healthWeek.items.length ? healthWeek.est_cost : sumCost(healthItems);

  let plannedKcal = 0;
  let haveKcal = 0;
  for (const category of food.categories) {
    for (const item of category.items) {
      const total = "total_kcal" in item ? (item.total_kcal ?? 0) : 0;
      const packs = item.packs_needed ?? 0;
      if (!total || !packs || isHidden(`food:${item.key}`)) continue;
      plannedKcal += total;
      const got = Math.min(have(`food:${item.key}`), packs);
      haveKcal += (total * got) / packs;
    }
  }
  const foodLines = foodItems.length;
  const foodDone = foodItems.filter((item) => isChecked(`food:${week}:${item.key}`)).length;
  const healthLines = healthItems.length;
  const healthDone = healthItems.filter((item) => isChecked(`health:${week}:${item.key}`)).length;

  const foodSummary = food.summary as typeof food.summary & {
    kcal_per_person_per_day?: number;
    kcal_household_per_day?: number;
    dog_food_total_separate?: number;
  };
  const healthSummary = health.summary as typeof health.summary & {
    people_list_total?: number;
    people_cash_total?: number;
    cash_list_total?: number;
    pantry_gear_total?: number;
    dog_health_total_separate?: number;
  };
  const perPerson = foodSummary.kcal_per_person_per_day;
  const perHousehold = foodSummary.kcal_household_per_day;
  const categoryBars = food.categories.map((category) => {
    const visible = category.items.filter(keep("food"));
    const target = visible.reduce((sum, item) => sum + (item.est_year_cost ?? 0), 0);
    const logged = visible.reduce((sum, item) => {
      const packs = item.packs_needed ?? 0;
      if (!packs) return sum;
      const got = Math.min(have(`food:${item.key}`), packs);
      return sum + ((item.est_year_cost ?? 0) * got) / packs;
    }, 0);
    return { name: category.category, percent: percent(logged, target) };
  });

  void foodWeek; void healthWeek; void week; void phase; void foodLines; void foodDone; void healthLines; void healthDone;
  return (
    <>
      <section className="band green from-cream" id="progress">
        <div className="in">
          <p className="eyebrow">How far along</p>
          <h2 className="band-title">Our progress</h2>
          <div className="mt-8">
            <TrailMeter />
          </div>
          <div className="paper-card mt-6 p-5">
            <div className="flex items-end justify-between">
              <h3 className="font-display text-3xl">Estimated calories on the shelf</h3>
              <span className="price">{percent(haveKcal, plannedKcal)}%</span>
            </div>
            <div className="mt-2 h-3.5 overflow-hidden rounded-full bg-[#10190f]">
              <div className="h-full bg-[linear-gradient(90deg,var(--copper-d),var(--copper-l))]" style={{ width: `${percent(haveKcal, plannedKcal)}%` }} />
            </div>
            <p className="mt-3 text-lg leading-relaxed">
              About {Math.round(haveKcal).toLocaleString()} of {Math.round(plannedKcal).toLocaleString()}{" "}
              planned calories. The food file totals about {food.summary.kcal_year.toLocaleString()}{" "}
              calories for the year
              {perPerson
                ? `, about ${perPerson.toLocaleString()} a person a day`
                : perHousehold
                  ? `, about ${perHousehold.toLocaleString()} for the household a day`
                  : ""}
              . Type what you have on Full Inventory. The bars follow those numbers.
            </p>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {categoryBars.map((bar) => (
                <li key={bar.name}>
                  <div className="flex justify-between text-lg font-bold">
                    <span>{bar.name}</span>
                    <span>{bar.percent}%</span>
                  </div>
                  <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[#10190f22]">
                    <div className="h-full rounded-full bg-[var(--copper)]" style={{ width: `${bar.percent}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-lg leading-relaxed">
              People&apos;s food is about {money(food.summary.est_food_total)}. Health is{" "}
              {money(healthSummary.people_list_total ?? healthSummary.people_cash_total ?? healthSummary.cash_list_total)}
              , plus pantry gear {money(healthSummary.pantry_gear_total)}. Pet food{" "}
              {money(foodSummary.dog_food_total_separate ?? food.summary.dog_food_total)} and pet
              health {money(healthSummary.dog_health_total_separate)} are separate. {plainNote(food.summary.note)}
            </p>
          </div>
        </div>
      </section>

      <section className="band cream from-green" id="how">
        <div className="in">
          <p className="eyebrow">How it works</p>
          <h2 className="band-title">Three easy steps</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {[
              ["1", "Open This Week", "Shop the food list and the health list for the Friday you are in."],
              ["2", "Check the box", "Do it when the item is in the house. The price and the store are on the line."],
              ["3", "Type the shelf count", "Full Inventory is what the progress bars use. Several people can share it."],
            ].map(([step, title, copy]) => (
              <article key={step} className="paper-card p-5">
                <p className="price">{step}</p>
                <h3 className="mt-1 font-body text-2xl font-bold !tracking-normal" style={{ fontFamily: "var(--font-body)" }}>{title}</h3>
                <p className="mt-2 text-lg leading-relaxed">{copy}</p>
              </article>
            ))}
          </div>
          <SaveBox />
          <section className="mt-10">
            <Guide source={plan} />
          </section>
        </div>
      </section>
    </>
  );
}

