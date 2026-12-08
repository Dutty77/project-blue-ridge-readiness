"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useProgress } from "@/components/progress-provider";
import { money, percent, statusLabel, plainNote } from "@/lib/format";
import { PrintButton } from "@/components/print-button";
import { useLists, type Bundle } from "@/components/bundle";
import { ListFilters } from "@/components/list-filters";
import { itemPassesFilters, type FilterState } from "@/lib/question-schema";
import { SnapButton } from "@/components/snap-button";
import { QtyStepper } from "@/components/qty-stepper";
import { TinSectionHeader } from "@/components/tin-signs";
import { HideButton, RemovedSection, useHidden } from "@/components/hidden";
import { NotForUsButton } from "@/components/not-for-us";
import { TrailMeter } from "@/components/trail-meter";
import { useHashTarget } from "@/components/use-hash-target";
import { SignTitle } from "@/components/r4";
import { SpreadsheetButton } from "@/components/spreadsheet-button";
import { ExternalLink } from "@/components/external-link";
import { Thumb } from "@/components/thumb";
import { JarButton, JarSupplies } from "@/components/jar-kit";
import { MeatSection } from "@/components/meat-kit";
import { FoodTargets } from "@/components/food-targets";
import { PantryView } from "@/components/pantry-view";
import { TierLock } from "@/components/premium-lock";
import { featureUnlocked } from "@/lib/pricing";
import { buildFoldGroups, foldLabel, foldSelectionKeys } from "@/lib/category-filter";
import { catalogItems, type GearItem } from "@/lib/gear-schedule";

type FoodItem = Bundle["food"]["categories"][number]["items"][number];
type HealthItem = Bundle["health"]["categories"][number]["items"][number];

export function InventoryView({ initialTab = "food" }: { initialTab?: "food" | "health" }) {
  const { food, health, meta } = useLists();
  const { user, have } = useProgress();
  const [tab, setTabState] = useState<"food" | "health">(initialTab);
  // Which Food/Health tab was showing before a category pick moved it, so "All categories" can put it back.
  const tabBeforeFold = useRef<"food" | "health" | null>(null);
  // Set when the person taps the Food or Health & Medicine tab while a category is picked.
  const tabPickedByUser = useRef(false);
  const setTab = (next: "food" | "health") => {
    tabPickedByUser.current = true;
    tabBeforeFold.current = null;
    setTabState(next);
  };
  useHashTarget((hash) => {
    if (hash.startsWith("#item-health-")) setTab("health");
    else if (hash.startsWith("#item-food-")) setTab("food");
  });
  const [filters, setFilters] = useState<FilterState>({});
  const { isHidden } = useHidden();
  const calories = useMemo(() => calorieProgress(have, food, isHidden), [have, food, isHidden]);
  // Calories from products saved in Food by macros (not linked to a food list line), so the totals move as soon as one is added.
  const [pantryKcal, setPantryKcal] = useState(0);
  const kcalHave = calories.have + pantryKcal;
  const kcalPercent = percent(kcalHave, calories.planned);
  const lists = useLists();

  // Folding category filter: which items it selects, and whether they are food or health (to open that tab).
  const foldValue = (Array.isArray(filters.category) ? filters.category : filters.category ? [filters.category] : []).find((v) => /^(grp|chip|macro|sub):/.test(v)) ?? null;
  const foldGroups = useMemo(
    () => buildFoldGroups({ food: lists.food as never, health: lists.health as never, gear: lists.gear as never }, isHidden),
    [lists.food, lists.health, lists.gear, isHidden],
  );
  const foldKeys = useMemo(() => (foldValue ? foldSelectionKeys(foldGroups, foldValue.split("|")[0]) : null), [foldValue, foldGroups]);
  const gearShown = useMemo(() => {
    if (!foldKeys || !lists.gear) return [];
    const seen = new Set<string>();
    return catalogItems(lists.gear).filter((item) => {
      const k = String(item.key ?? "");
      const mk = String((item as { merge_key?: string }).merge_key ?? "");
      if (!k || seen.has(k)) return false;
      const hit = foldKeys.has(`gear:${k}`) || (mk && foldKeys.has(`gear:${mk}`));
      if (!hit || isHidden(`gear:${mk || k}`)) return false;
      seen.add(k);
      return true;
    });
  }, [foldKeys, lists.gear, isHidden]);
  const foldHasFood = Boolean(foldKeys && [...foldKeys].some((k) => k.startsWith("food:")));
  const foldHasHealth = Boolean(foldKeys && [...foldKeys].some((k) => k.startsWith("health:")));
  // Meat & game belongs with protein; Food preservation belongs with the "Food gear and preservation" category.
  const foldId = foldValue ? foldValue.split("|")[0] : "";
  const foldIsProtein = !foldKeys || foldId === "grp:grp_food" || foldId === "macro:protein" || foldId.startsWith("sub:") && ["canned_meat", "fresh_meat"].includes(foldId.slice(4));
  const foldIsPreservation = !foldKeys || foldId === "grp:grp_gear" || foldId === "chip:food_gear";
  useEffect(() => {
    if (!foldKeys) {
      // "All categories": go back to the tab that was showing before the category pick.
      if (tabBeforeFold.current && !tabPickedByUser.current) setTabState(tabBeforeFold.current);
      tabBeforeFold.current = null;
      tabPickedByUser.current = false;
      return;
    }
    if (tab === "food" && !foldHasFood && foldHasHealth) {
      tabBeforeFold.current = "food";
      setTabState("health");
    } else if (tab === "health" && !foldHasHealth) {
      // Food, water, gear and other non-health categories live on the Food tab.
      if (tabBeforeFold.current === null) tabBeforeFold.current = "health";
      setTabState("food");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [foldValue]);

  return (
    <div>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness</p>
        <p>
          {meta.name}
          {meta.relation ? ` · ${meta.relation}` : ""} · {meta.place} inventory · check the box by
          writing a count
        </p>
      </div>
      <SignTitle
        kicker={tab === "health" ? "First aid, medicine and hygiene" : "Food, water and pantry gear"}
        title={tab === "health" ? "Health & Medicine" : "Inventory"}
      />
      <div className="no-print">
        <TrailMeter />
      </div>
      <div className="no-print mt-3 flex flex-wrap gap-3">
        <PrintButton label="Print inventory" />
        <SpreadsheetButton />
      </div>
      <p className="mt-2 text-lg leading-relaxed">
        Type how many packs are on the shelf. The week check boxes do not change these numbers.
        {" "}{plainNote(food.summary.note)}
      </p>

      <section className="paper-card mt-6 p-5">
        <div className="flex items-end justify-between gap-3">
          <h2 className="font-display text-2xl">Calories</h2>
          <p className="text-lg font-semibold">{kcalPercent}%</p>
        </div>
        <Progress value={kcalPercent} className="mt-3" />
        <p className="mt-3 text-base leading-relaxed">
          About {kcalHave.toLocaleString()} of {calories.planned.toLocaleString()} calories are
          logged{pantryKcal > 0 ? (calories.have > 0 ? ` (${calories.have.toLocaleString()} on the food list and ${pantryKcal.toLocaleString()} from products in Food by macros)` : ", all from products in Food by macros") : ""}. The food file totals {food.summary.kcal_year.toLocaleString()} calories for the
          year
          {food.summary.kcal_per_person_per_day
            ? `, about ${food.summary.kcal_per_person_per_day.toLocaleString()} a person a day`
            : (food.summary as { kcal_household_per_day?: number }).kcal_household_per_day
              ? `, about ${(food.summary as { kcal_household_per_day?: number }).kcal_household_per_day?.toLocaleString()} for the household a day`
              : ""}
          .
        </p>
      </section>

      {tab === "food" ? (
        <div className="no-print">
          <FoodTargets householdId={meta.id} kcalOnHand={kcalHave} planKcalYear={food.summary.kcal_year} />
          {meta.id === "demo" || featureUnlocked(user?.tier, "macros") ? (
            <PantryView onKcal={setPantryKcal} />
          ) : (
            <TierLock
              title="Food by macros"
              householdId={meta.id}
              feature="macros"
              detail="Plus includes the planners. Premium adds Food by macros, barcode scanning, receipt photos, and family invites."
            />
          )}
        </div>
      ) : null}

      <div className="mt-6 grid grid-cols-2 gap-3">
        <Button
          type="button"
          variant={tab === "food" ? "default" : "outline"}
          className="h-12 text-base"
          onClick={() => setTab("food")}
        >
          Food
        </Button>
        <Button
          type="button"
          variant={tab === "health" ? "default" : "outline"}
          className="h-12 bg-[var(--card)] text-base"
          onClick={() => setTab("health")}
        >
          Health &amp; Medicine
        </Button>
      </div>
      <ListFilters value={filters} onChange={setFilters} foldCategories />

      {tab === "food"
        ? food.categories.map((category) => {
            const items = category.items.filter(
              (item) =>
                !isHidden(`food:${item.key}`) &&
                itemPassesFilters(
                  { ...item, category: category.category, listKind: "food" } as Record<string, unknown>,
                  filters,
                ),
            );
            if (!items.length) return null;
            return (
            <section key={category.category} className="mt-8">
              <CategoryHead
                name={category.category}
                percentValue={categoryPercent(
                  category.items.filter((item) => !isHidden(`food:${item.key}`)).map((item) => ({
                    cost: item.est_year_cost ?? 0,
                    packs: item.packs_needed ?? 0,
                    have: have(`food:${item.key}`),
                  })),
                )}
              />
              {"note" in category && category.note ? (
                <p className="mt-2 text-base leading-relaxed">{category.note}</p>
              ) : null}
              <ul className="mt-4 space-y-4">
                {items.map((item) => (
                  <FoodCard key={item.key} item={item} />
                ))}
              </ul>
            </section>
            );
          })
        : null}

      {tab === "food" && foldIsProtein ? <MeatSection /> : null}
      {tab === "food" && foldIsPreservation ? <PreservationSection /> : null}

      {foldKeys && gearShown.length ? <GearMatches items={gearShown} /> : null}
      {foldKeys && !foldHasFood && !foldHasHealth && !gearShown.length ? (
        <p className="mt-6 text-lg">Nothing on this page is in {foldLabel(foldGroups, foldValue!.split("|")[0])}.</p>
      ) : null}

      {tab === "health" ? <HealthTab filters={filters} /> : null}

      <RemovedSection prefixes={tab === "health" ? ["health"] : ["food"]} />
    </div>
  );
}

function HealthTab({ filters }: { filters: FilterState }) {
  const { health } = useLists();
  const { have } = useProgress();
  const { isHidden } = useHidden();
  return (
    <>
      <section className="paper-card mt-8 p-5" id="otc-card">
        <h2 className="font-display text-3xl">OTC benefits card</h2>
        <p className="mt-2 text-lg leading-relaxed">{health.optional_benefits.otc_benefits_card}</p>
        <p className="mt-2 text-lg leading-relaxed">{health.optional_benefits.ebt}</p>
        <ul className="mt-4 space-y-2">
          {health.categories.flatMap((category) =>
            category.items
              .filter((item) => item.otc_benefits_card !== "no" && !isHidden(`health:${item.key}`))
              .map((item) => (
                <li key={item.key} className="text-base">
                  <strong>{item.name}.</strong> {item.otc_benefits_card}
                </li>
              )),
          )}
        </ul>
      </section>

      <section className="mt-8" id="children">
        <h2 className="font-display text-3xl">Children, optional</h2>
        <p className="mt-2 text-lg leading-relaxed">{health.children_optional.note}</p>
        {health.children_optional.bands.map((band) => (
          <div key={band.band} className="mt-4">
            <h3 className="text-xl font-semibold">{band.band}</h3>
            <ul className="mt-2 space-y-3">
              {band.items.map((item) => (
                <li key={`${band.band}-${item.item}`} className="paper-card p-4">
                  <h4 className="text-lg font-semibold">{item.item}</h4>
                  <p className="mt-1 text-base">{item.clean_pick}</p>
                  <p className="mt-2 text-base">
                    {item.per_child_per_year} per child a year ·{" "}
                    {item.price === null ? "Price not listed" : money(item.price)} ·{" "}
                    {statusLabel(item.price_status, health.status_codes).short}
                    {item.est_per_child ? ` · ${money(item.est_per_child)} for the year` : ""}
                  </p>
                  <p className="mt-1 text-base leading-relaxed">{item.notes}</p>
                  {item.url ? (
                    <ExternalLink className="font-semibold text-[var(--campfire-deep)] underline" href={item.url}>
                      Product page
                    </ExternalLink>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="mt-8">
        <h2 className="font-display text-3xl">Other optional lines</h2>
        <ul className="mt-3 space-y-3">
          {health.optional_extras.map((item) => (
            <li key={item.name} className="paper-card p-4">
              <h3 className="text-xl font-semibold">{item.name}</h3>
              <p className="mt-1 text-base">{item.clean_pick}</p>
              <p className="mt-1 text-base">{statusLabel(item.price_status, health.status_codes).short}</p>
              <p className="mt-1 text-base leading-relaxed">{item.notes}</p>
            </li>
          ))}
        </ul>
      </section>

      {health.categories.map((category) => {
        const items = category.items.filter(
          (item) =>
            !isHidden(`health:${item.key}`) &&
            itemPassesFilters(
              { ...item, category: category.category, listKind: "health" } as Record<string, unknown>,
              filters,
            ),
        );
        if (!items.length) return null;
        return (
        <section key={category.category} className="mt-8">
          <CategoryHead
            name={category.category}
            percentValue={categoryPercent(
              category.items.filter((item) => !isHidden(`health:${item.key}`)).map((item) => ({
                cost: item.est_year_cost,
                packs: item.year_qty_for_3,
                have: have(`health:${item.key}`),
              })),
            )}
          />
          <ul className="mt-4 space-y-4">
            {items.map((item) => (
              <HealthCard key={item.key} item={item} />
            ))}
          </ul>
        </section>
        );
      })}
    </>
  );
}


type PreservationItem = {
  key: string;
  name: string;
  qty: number;
  unit: string;
  pack?: string;
  notes?: string;
  already_listed?: boolean;
  merge_key?: string | null;
};

function PreservationSection() {
  const { food } = useLists();
  const block = (food as { preservation?: { title?: string; note?: string; recommended_baseline?: boolean; items?: PreservationItem[] } }).preservation;
  const { isHidden } = useHidden();
  const items = (block?.items ?? []).filter((item) => !isHidden(`gear:${item.merge_key || item.key}`));
  if (!items.length) return null;
  return (
    <section className="mt-8">
      <TinSectionHeader title={block?.title ?? "Food Preservation"} />
      {block?.recommended_baseline ? (
        <p className="mt-1 text-base font-semibold">Recommended baseline for this household.</p>
      ) : null}
      {block?.note ? <p className="mt-2 text-lg leading-relaxed">{block.note}</p> : null}
      <ul className="mt-4 space-y-4">
        {items.map((item) => {
          const haveKey = `gear:${item.merge_key || item.key}`;
          return (
            <li key={item.key} className="paper-card p-4">
              <div className="item-head">
                <span className="flex min-w-0 items-start gap-3"><Thumb name={item.name} list="jars" /><h3 className="min-w-0 text-xl font-semibold">{item.name}</h3></span>
                <span className="item-actions no-print">
                  <HideButton itemKey={haveKey} name={item.name} />
                  <NotForUsButton draft={{ productName: item.name, itemKey: haveKey, source: "list" }} />
                </span>
              </div>
              <p className="mt-1 text-base leading-snug">
                {item.qty} {item.unit}
                {item.pack ? ` · ${item.pack}` : ""}
              </p>
              {item.already_listed ? (
                <p className="mt-1 text-base font-semibold">Already on the packing-kit or gear list; check it off once.</p>
              ) : null}
              {item.notes ? <p className="mt-1 text-base leading-relaxed">{item.notes}</p> : null}
              <Count haveKey={haveKey} target={item.qty} unit={item.unit} label={item.name} />
            </li>
          );
        })}
      </ul>
      <JarSupplies />
    </section>
  );
}

function calorieProgress(have: (key: string) => number, food: Bundle["food"], isHidden: (key: string) => boolean = () => false) {
  let planned = 0;
  let onHand = 0;
  for (const category of food.categories) {
    for (const item of category.items) {
      const total = "total_kcal" in item ? (item.total_kcal ?? 0) : 0;
      const packs = item.packs_needed ?? 0;
      if (!total || !packs || isHidden(`food:${item.key}`)) continue;
      planned += total;
      onHand += (total * Math.min(have(`food:${item.key}`), packs)) / packs;
    }
  }
  return {
    planned: Math.round(planned),
    have: Math.round(onHand),
    percent: percent(onHand, planned),
  };
}

function categoryPercent(rows: Array<{ cost: number; packs: number; have: number }>) {
  const target = rows.reduce((sum, row) => sum + row.cost, 0);
  const logged = rows.reduce((sum, row) => {
    if (!row.packs) return sum;
    return sum + (row.cost * Math.min(row.have, row.packs)) / row.packs;
  }, 0);
  return percent(logged, target);
}

function CategoryHead({ name, percentValue }: { name: string; percentValue: number }) {
  return (
    <>
      <TinSectionHeader
        title={name}
        extra={<p className="mt-1 text-lg font-semibold">{percentValue}%</p>}
      />
      <Progress value={percentValue} className="mt-2" />
    </>
  );
}

function Count({
  haveKey,
  target,
  unit,
  label,
}: {
  haveKey: string;
  target: number;
  unit: string;
  label: string;
}) {
  const { have, haveBy } = useProgress();
  const qty = have(haveKey);
  const by = haveBy(haveKey);
  return (
    <div className="mt-3">
      <Progress value={percent(qty, target)} />
      <p className="mt-1 text-base">
        {qty} of {target} {unit}
      </p>
      <QtyStepper itemKey={haveKey} label={label} unit={unit} target={target} />
      {by ? <p className="mt-1 text-base text-[var(--ink-soft)]">On the shelf · set by {by}</p> : null}
    </div>
  );
}

function FoodCard({ item }: { item: FoodItem }) {
  const { food } = useLists();
  const status = statusLabel(item.price_status, food.status_codes);
  const yearQty = "year_qty_for_3" in item ? item.year_qty_for_3 : item.year_qty;
  return (
    <li className="paper-card scroll-mt-28 p-4" id={`item-food-${item.key}`}>
      <div className="item-head">
        <span className="flex min-w-0 items-start gap-3"><Thumb name={item.name} list="food" /><h3 className="min-w-0 text-xl font-semibold">{item.name}</h3></span>
        <span className="item-actions no-print">
          <HideButton itemKey={`food:${item.key}`} name={item.name} />
          <NotForUsButton draft={{ productName: item.name, itemKey: `food:${item.key}`, store: item.best_store || null, url: item.url ?? null, source: "list" }} />
        </span>
      </div>
      <p className="mt-1 text-base leading-snug">{item.pack}</p>
      <p className="mt-1 text-base text-[var(--ink-soft)]">
        {yearQty} {item.unit} for the year · {item.packs_needed} packs
      </p>
      <p className="mt-2 text-lg font-semibold">
        {money(item.pack_price)} a pack · {money(item.est_year_cost)} for the year
        <span className="mt-1 block text-sm font-medium text-[var(--ink-soft)]" title={status.detail}>
          {status.short} · {item.ebt_eligible ? "EBT" : "Not EBT"}
          {item.rotation ? " · Rotate" : ""}
          {"organic" in item && item.organic ? " · Organic" : ""}
        </span>
      </p>
      <Count
        haveKey={`food:${item.key}`}
        target={item.packs_needed ?? 0}
        unit="packs"
        label={item.name}
      />
      <SnapButton itemKey={`food:${item.key}`} />
      <JarButton itemKey={`food:${item.key}`} />
      <p className="mt-3 text-base leading-relaxed">
        <strong>Shelf life. </strong>
        {item.shelf_life}
      </p>
      <p className="mt-1 text-base leading-relaxed">
        <strong>Storage. </strong>
        {item.storage}
      </p>
      {item.notes ? <p className="mt-1 text-base leading-relaxed">{item.notes}</p> : null}
      <p className="mt-2 text-base">
        {item.best_store}
        {item.url ? (
          <>
            {" · "}
            <ExternalLink className="font-semibold text-[var(--campfire-deep)] underline" href={item.url}>
              Product page
            </ExternalLink>
          </>
        ) : null}
      </p>
    </li>
  );
}

function HealthCard({ item }: { item: HealthItem }) {
  const { health } = useLists();
  const status = statusLabel(item.price_status, health.status_codes);
  return (
    <li className="paper-card scroll-mt-28 p-4" id={`item-health-${item.key}`}>
      <div className="item-head">
        <span className="flex min-w-0 items-start gap-3"><Thumb name={item.name} list="health" /><h3 className="min-w-0 text-xl font-semibold">{item.name}</h3></span>
        <span className="item-actions no-print">
          <HideButton itemKey={`health:${item.key}`} name={item.name} />
          <NotForUsButton draft={{ productName: item.name, itemKey: `health:${item.key}`, store: item.best_store || null, url: item.url ?? null, source: "list" }} />
        </span>
      </div>
      <p className="mt-1 text-base leading-snug">{item.clean_pick}</p>
      <p className="mt-2 text-lg font-semibold">
        {item.price == null ? "Not priced yet" : `${money(item.price)} each · ${money(item.est_year_cost)} for the year`}
        <span className="mt-1 block text-sm font-medium text-[var(--ink-soft)]" title={status.detail}>
          {status.short} · {item.ebt_eligible ? "EBT" : "Not EBT"}
          {item.rotation ? " · Rotate" : ""} · OTC card: {item.otc_benefits_card}
        </span>
      </p>
      <Count
        haveKey={`health:${item.key}`}
        target={item.year_qty_for_3}
        unit={item.unit}
        label={item.name}
      />
      <SnapButton itemKey={`health:${item.key}`} />
      <p className="mt-3 text-base leading-relaxed">
        <strong>Shelf life. </strong>
        {item.shelf_life}
      </p>
      <p className="mt-1 text-base leading-relaxed">
        <strong>Storage. </strong>
        {item.storage}
      </p>
      {item.clean_notes ? <p className="mt-1 text-base leading-relaxed">{item.clean_notes}</p> : null}
      {item.notes ? <p className="mt-1 text-base leading-relaxed">{item.notes}</p> : null}
      <p className="mt-2 text-base">
        {item.best_store}
        {item.url ? (
          <>
            {" · "}
            <ExternalLink className="font-semibold text-[var(--campfire-deep)] underline" href={item.url}>
              Product page
            </ExternalLink>
          </>
        ) : null}
      </p>
    </li>
  );
}

/** Gear-list items in the chosen folding category, shown on the Inventory page so gear categories are not empty. */
function GearMatches({ items }: { items: GearItem[] }) {
  const { isChecked } = useProgress();
  return (
    <section className="mt-8" data-gear-matches>
      <TinSectionHeader title="From the gear list" extra={<p className="mt-1 text-lg font-semibold">{items.filter((i) => isChecked(`gear:${i.key}`)).length} of {items.length} bought</p>} />
      <ul className="mt-4 space-y-3">
        {items.map((item) => {
          const key = `gear:${item.key}`;
          const on = isChecked(key);
          return (
            <li key={item.key} className={`sign-panel scroll-mt-28 p-4 ${on ? "bg-[#f3ead0]" : ""}`} id={`item-gear-${item.key}`}>
              <div className="flex items-start gap-3">
                <Thumb name={item.name} list="gear" />
                <p className="min-w-0 text-xl font-semibold">{item.name}</p>
              </div>
              {item.pick ? <p className="mt-1 text-base">{item.pick}</p> : null}
              <p className="mt-2 text-lg font-semibold">{item.price == null ? "Not priced" : money(item.est_cost ?? item.price)}</p>
              <div className="mt-2">
                <QtyStepper itemKey={key} mode="check" label={item.name} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
