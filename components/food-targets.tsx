"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { householdNeeds, peopleFromAnswers, type PersonInput } from "@/lib/household-needs";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const MACROS = [
  { name: "Carbs", color: "#8a5a12" },
  { name: "Protein", color: "#2d5a3c" },
  { name: "Fat", color: "#9a3f16" },
];

/**
 * Daily calorie and macro targets for each person, worked out from the household questionnaire
 * (age, sex, weight, height and activity level). The answers are read from the members-only
 * profile API, so weight and height never leave the signed-in household.
 */
export function FoodTargets({ householdId, kcalOnHand, planKcalYear }: { householdId: string; kcalOnHand: number; planKcalYear: number }) {
  const [people, setPeople] = useState<PersonInput[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/households/${householdId}/profile`, { credentials: "include" })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((body: { answers?: Record<string, unknown> }) => {
        if (live) setPeople(peopleFromAnswers(body.answers ?? {}));
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [householdId]);

  const needs = useMemo(() => (people && people.length ? householdNeeds(people) : null), [people]);
  const profileHref = `/h/${householdId}/profile`;

  return (
    <section className="paper-card mt-6 p-5" data-testid="food-targets">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-2xl">Daily food targets</h2>
        {needs ? <p className="text-lg font-semibold">{fmt(needs.kcalDay)} kcal a day</p> : null}
      </div>
      {!people && !failed ? <p className="mt-3 text-base">Loading your household…</p> : null}
      {failed ? <p className="mt-3 text-base">The household answers could not be loaded right now, so the targets are not shown.</p> : null}
      {people && !people.length ? (
        <p className="mt-3 text-base leading-relaxed">
          Add the people who live here on the{" "}
          <Link className="font-semibold underline" href={profileHref}>Profile</Link> page (Tell us about your household) to see each person&apos;s daily calories and macros.
        </p>
      ) : null}
      {needs ? (
        <>
          <ul className="mt-3 divide-y-2 divide-[var(--taupe)]">
            {needs.people.map((person) => (
              <li key={person.id} className="py-3" data-person={person.name}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-lg font-semibold">
                    {person.name}
                    {person.detail ? <span className="font-normal"> · {person.detail}</span> : null}
                  </p>
                  <p className="text-lg font-semibold">{fmt(person.kcalDay)} kcal</p>
                </div>
                <p className="mt-1 text-base">
                  {person.gramsDay.map((grams, i) => (
                    <span key={MACROS[i].name} className="mr-3 inline-block">
                      <span style={{ color: MACROS[i].color, fontWeight: 700 }}>{MACROS[i].name}</span> {fmt(grams)} g
                    </span>
                  ))}
                </p>
                <p className="mt-1 text-sm">
                  {person.source === "entered" ? "From your answers" : "Default"} · {person.basis}
                  {person.source === "entered" && person.proteinDefault ? ". Add a weight to make the protein target more exact." : ""}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-base leading-relaxed">
            The household needs about {fmt(needs.kcalDay)} calories a day ({fmt(needs.gramsDay[0])} g carbs, {fmt(needs.gramsDay[1])} g
            protein and {fmt(needs.gramsDay[2])} g fat), or {fmt(needs.kcalYear)} calories a year. The food plan totals {fmt(planKcalYear)} calories.
            {kcalOnHand > 0 && needs.kcalDay > 0
              ? ` The calories logged so far would last about ${(kcalOnHand / needs.kcalDay).toLocaleString("en-US", { maximumFractionDigits: 1 })} days at this rate.`
              : " No calories are logged in the food inventory yet."}
          </p>
          {!needs.allEntered ? (
            <p className="mt-2 text-base leading-relaxed">
              People marked Default use the site&apos;s standard targets (2,200 kcal for an adult and 1,200 for a young child). Add sex, weight,
              height and activity level on the <Link className="font-semibold underline" href={profileHref}>Profile</Link> page to tailor them.
            </p>
          ) : null}
          <p className="mt-2 text-sm leading-relaxed">
            Adults: daily calories are the Mifflin-St Jeor resting calories × activity level, protein is 0.8 g per kg of body weight, fat is 30% of calories, and carbs
            make up the rest. Children: calories come from the Dietary Guidelines calorie table. These are estimates, not medical advice.
          </p>
        </>
      ) : null}
    </section>
  );
}
