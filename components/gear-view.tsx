"use client";
import { TIER_SHORT, tierTheme } from "@/lib/tier-labels";

import { useMemo, useState } from "react";
import { SnapButton } from "@/components/snap-button";
import { QtyStepper } from "@/components/qty-stepper";
import { useHashTarget } from "@/components/use-hash-target";
import { PrintButton } from "@/components/print-button";
import { useProgress } from "@/components/progress-provider";
import { ListFilters } from "@/components/list-filters";
import { HideButton, RemovedSection, useHidden } from "@/components/hidden";
import { NotForUsButton } from "@/components/not-for-us";
import { money, statusLabel } from "@/lib/format";
import { Thumb } from "@/components/thumb";
import { catalogItems, monthSchedule, type GearItem } from "@/lib/gear-schedule";
import { activeSale, itemPassesFilters, type FilterState } from "@/lib/question-schema";
import { ExternalLink } from "@/components/external-link";

const GEAR_KINDS = ["gear"] as const;

export function GearView({ gear }: { gear: Record<string, unknown> }) {
  const [filters, setFilters] = useState<FilterState>({});
  const [view, setView] = useState<"months" | "catalog">("months");
  useHashTarget((hash) => {
    if (hash.startsWith("#item-gear-")) setView("catalog");
  });
  const fileBudget = Number(gear.budget_monthly ?? gear.budget_usd_per_month ?? 350) || 350;
  const [budget, setBudget] = useState(fileBudget);
  const items = useMemo(() => catalogItems(gear).map((item) => ({ ...item, listKind: "gear" })), [gear]);
  const preview = budget !== fileBudget;
  const schedule = useMemo(() => monthSchedule(gear, preview ? budget : undefined), [gear, budget, preview]);
  const { isHidden } = useHidden();
  const filtered = items.filter((item) => !isHidden(`gear:${item.key}`) && itemPassesFilters(item, filters));
  const months = schedule.months
    .map((month) => {
      const kept = month.items.filter((item) => !isHidden(`gear:${item.key}`));
      const dropped = month.items.length - kept.length;
      return {
        ...month,
        // Leave out the cost of anything marked "Don't need"
        cost: dropped ? kept.reduce((sum, item) => sum + Number(item.est_cost ?? item.price ?? 0), 0) : month.cost,
        items: kept.filter((item) => itemPassesFilters({ ...item, listKind: "gear" }, filters)),
      };
    })
    .filter((month) => month.items.length > 0);

  const title = String(gear.title ?? "Gear and skills");
  const updated = String(gear.updated ?? gear.priced ?? "");

  return (
    <div>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness</p>
        <p>{title}</p>
      </div>
      <h1 className="font-display text-5xl">{title}</h1>
      <p className="mt-2 text-lg">
        {money(fileBudget)} a month in this file. {String(gear.budget_note ?? "")}
        {updated ? ` Updated ${updated}.` : ""}
      </p>
      <label className="no-print mt-3 block text-base font-semibold">
        Monthly budget preview
        <input
          type="range"
          className="mt-1 w-full"
          min={0}
          max={1000}
          step={25}
          value={budget}
          onChange={(event) => setBudget(Number(event.target.value))}
        />
        <span className="mt-1 block text-lg">{money(budget)} a month</span>
      </label>
      {preview ? (
        <p className="mt-2 text-lg">
          Preview only. Months are repacked at {money(budget)} until the nightly update rewrites the
          saved schedule.
        </p>
      ) : null}
      <div className="no-print mt-3">
        <PrintButton label="Print gear list" />
      </div>
      <ListFilters value={filters} onChange={setFilters} foldCategories foldKinds={GEAR_KINDS} />
      <div className="no-print mt-4 flex gap-2">
        <Filter label="Monthly buys" on={view === "months"} click={() => setView("months")} />
        <Filter label="Whole list" on={view === "catalog"} click={() => setView("catalog")} />
      </div>
      {view === "months" ? (
        <div className="mt-6 space-y-8">
          {schedule.derived ? (
            <p className="text-lg">
              {preview
                ? "This preview packs priced lines that are not already owned."
                : "Months are packed from the priced lines because this file has no schedule yet."}
            </p>
          ) : (
            <p className="text-lg">The 12 months below follow the schedule in the gear file.</p>
          )}
          {months.map((month) => (
            <section key={month.month}>
              <h2 className="font-display text-3xl">
                Month {month.month}
                {month.theme ? ` · ${tierTheme(month.theme)}` : ""}
              </h2>
              <p className="text-lg">{money(month.cost)}</p>
              <ul className="mt-3 space-y-3">
                {month.items.map((item) => (
                  <GearRow key={`${month.month}-${item.key}`} item={item} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {filtered.map((item) => (
            <GearRow key={item.key} item={item} />
          ))}
        </ul>
      )}
      <RemovedSection prefixes={["gear"]} />
    </div>
  );
}

function GearRow({ item }: { item: GearItem }) {
  const { isChecked, toggle, checkedBy } = useProgress();
  const key = `gear:${item.key}`;
  const on = isChecked(key);
  const status = statusLabel(item.price_status ?? "listed");
  const extra = item.add_per_extra_adult || item.add_more;
  const sale = activeSale(item);
  const salePrice = sale?.sale_price ?? sale?.price;
  const wasPrice = sale?.was_price ?? sale?.was;
  return (
    <li className={`sign-panel scroll-mt-28 p-4 ${on ? "bg-[#f3ead0]" : ""}`} id={`item-gear-${item.key}`}>
      <div className="row-actions">
        <span className="item-actions no-print">
          <HideButton itemKey={key} name={item.name} />
          <NotForUsButton draft={{ productName: item.name, itemKey: key, store: item.best_store ?? null, url: item.url ?? null, source: "list" }} />
        </span>
      </div>
      <label className="flex items-start gap-4">
        <input
          type="checkbox"
          className="mt-1 size-8 shrink-0"
          checked={on}
          onChange={() => toggle(key)}
          aria-label={`Bought ${item.name}`}
        />
        <Thumb name={item.name} list="gear" />
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-semibold">{item.name}</span>
          <span className="mt-1 block text-base">
            {item.pick ? `${item.pick}. ` : ""}
            {item.category ? `${item.category}. ` : ""}
            {item.tier ? (TIER_SHORT[item.tier] ?? item.tier.replaceAll("_", " ")) : ""} · {item.scenario?.replaceAll("_", " ")} ·{" "}
            {item.season?.replaceAll("_", " ")}
          </span>
          {extra ? <span className="mt-1 block text-base">Add per extra adult: {extra}</span> : null}
          {item.rating ? <span className="mt-1 block text-base">Rating {item.rating}</span> : null}
          {item.already_have ? <span className="mt-1 block text-base font-semibold">Marked as already owned in the gear file.</span> : null}
          {checkedBy(key) ? <span className="mt-1 block text-base">Checked by {checkedBy(key)}</span> : null}
        </span>
      </label>
      <p className="mt-2 pl-12 text-lg font-semibold">
        {item.price == null ? "Not priced" : money(item.est_cost ?? item.price)} · {status.short}
        {item.best_store ? ` · ${item.best_store}` : ""}
        {item.price_checked ? ` · checked ${item.price_checked}` : ""}
      </p>
      {sale ? (
        <p className="mt-2 pl-12">
          <span className="inline-block bg-[var(--ember)] px-2 py-1 text-sm font-semibold text-[var(--cream)]">
            On sale
            {salePrice != null ? ` ${money(salePrice)}` : ""}
            {wasPrice != null ? ` was ${money(wasPrice)}` : ""}
            {sale.savings ? ` · save ${money(sale.savings)}` : ""}
          </span>
          {sale.seller ? <span className="mt-1 block text-base">{sale.seller}</span> : null}
          {sale.promo ? <span className="block text-base">{sale.promo}</span> : null}
          {sale.notes ? <span className="block text-base">{sale.notes}</span> : null}
        </p>
      ) : null}
      {item.notes ? <p className="pl-12 text-base">{item.notes}</p> : null}
      {sale?.url || item.url ? (
        <ExternalLink className="mt-1 inline-flex pl-12 font-semibold underline" href={sale?.url || item.url || ""}>
          Product page
        </ExternalLink>
      ) : null}
      <div className="pl-12">
        <QtyStepper itemKey={key} mode="check" label={item.name} />
        <SnapButton itemKey={key} />
      </div>
    </li>
  );
}

function Filter({ label, on, click }: { label: string; on: boolean; click: () => void }) {
  return (
    <button
      type="button"
      onClick={click}
      className={`min-h-12 border-2 border-[var(--ink)] px-3 text-base font-semibold ${on ? "bg-[var(--ember)] text-[var(--cream)]" : "bg-[var(--card)]"}`}
    >
      {label}
    </button>
  );
}
