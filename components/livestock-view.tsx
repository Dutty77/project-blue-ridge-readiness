"use client";
import { TierHint } from "@/components/tier-hint";
import { TIER_SHORT } from "@/lib/tier-labels";
import { QtyStepper } from "@/components/qty-stepper";

import { useState } from "react";
import { useProgress } from "@/components/progress-provider";
import { PrintButton } from "@/components/print-button";
import { SignTitle } from "@/components/r4";
import { HideButton, RemovedSection, useHidden } from "@/components/hidden";
import { Thumb } from "@/components/thumb";
import { NotForUsButton } from "@/components/not-for-us";
import { useHashTarget } from "@/components/use-hash-target";
import { money } from "@/lib/format";
import { ExternalLink } from "@/components/external-link";

type Item = {
  key: string; name: string; pick?: string; rating?: string; year_qty?: number; unit?: string; price?: number | null; est_cost?: number | null;
  best_store?: string; url?: string | null; price_status?: string; tier?: string; notes?: string; add_more?: string;
};
type Part = { label: string; categories: Array<{ category: string; items: Item[] }>; summary?: Record<string, number>; on_sale?: Array<{ key: string; was_price?: number }> };

const TIER = TIER_SHORT;

export function LivestockView({ livestock, partners }: { livestock: Record<string, unknown>; partners: string[] }) {
  const [part, setPart] = useState<"chickens" | "bees">("chickens");
  useHashTarget((hash) => {
    if (hash.startsWith("#item-livestock-b")) setPart("bees");
    else if (hash.startsWith("#item-livestock-c")) setPart("chickens");
  });
  const { isChecked } = useProgress();
  const { isHidden } = useHidden();
  const raw = livestock[part] as Part;
  const removed = raw.categories.flatMap((c) => c.items).filter((i) => isHidden(`livestock:${i.key}`));
  const data: Part = {
    ...raw,
    categories: raw.categories
      .map((c) => ({ ...c, items: c.items.filter((i) => !isHidden(`livestock:${i.key}`)) }))
      .filter((c) => c.items.length),
  };
  const removedEssential = removed.filter((i) => i.tier === "essential").reduce((s, i) => s + Number(i.est_cost ?? i.price ?? 0), 0);
  const removedAll = removed.reduce((s, i) => s + Number(i.est_cost ?? i.price ?? 0), 0);
  const combined = (livestock.summary as { combined?: { essential_total?: number; all_priced_total?: number } } | undefined)?.combined;
  const all = data.categories.flatMap((c) => c.items);
  const done = all.filter((i) => isChecked(`livestock:${i.key}`)).length;
  const was = new Map((data.on_sale ?? []).map((s) => [s.key, s.was_price]));
  const shareWith = partners.join(" and ");

  return (
    <div>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness · Livestock</p>
      </div>
      <SignTitle kicker="Livestock list" title="Livestock" sub={String(livestock.shared_note ?? "")} />
      <TierHint />
      <section className="paper-card relative mb-6 p-5">
        <h2 className="font-display text-2xl">Livestock list</h2>
        <p className="mt-1 text-lg">
          This list is shared with {shareWith || "other households"}. A check here shows up on their portal too, so nothing is bought twice.
          {combined?.essential_total
            ? ` Buy first items for both flocks and hives come to ${money(combined.essential_total)}, about ${money(combined.essential_total / 2)} per house if you split it evenly.`
            : ""}
          {combined?.all_priced_total ? ` Everything priced: ${money(combined.all_priced_total)} (${money(combined.all_priced_total / 2)} each).` : ""}
        </p>
        {Array.isArray(livestock.assumptions) ? (
          <ul className="mt-2 list-disc pl-6 text-base text-[var(--ink-soft)]">
            {(livestock.assumptions as string[]).map((a) => <li key={a}>{a}</li>)}
          </ul>
        ) : null}
      </section>
      <div className="no-print mb-5 flex flex-wrap items-center gap-2">
        <button type="button" className="chip" data-on={part === "chickens"} onClick={() => setPart("chickens")}>Chickens</button>
        <button type="button" className="chip" data-on={part === "bees"} onClick={() => setPart("bees")}>Bees</button>
        <PrintButton label="Print this list" />
      </div>
      <h2 className="font-display text-3xl">{data.label}</h2>
      <p className="text-lg">
        {done} of {all.length} bought
        {data.summary?.essential_total ? ` · Buy first ${money(data.summary.essential_total - removedEssential)}` : ""}
        {data.summary?.all_priced_total ? ` · all ${money(data.summary.all_priced_total - removedAll)}` : ""}
      </p>
      {data.categories.map((c) => (
        <section key={c.category} className="mt-8">
          <h3 className="font-display text-2xl">{c.category}</h3>
          <ul className="mt-3 grid gap-4">
            {c.items.map((item) => <Row key={item.key} item={item} was={was.get(item.key)} />)}
          </ul>
        </section>
      ))}
      <RemovedSection prefixes={["livestock"]} label="Removed items (both houses)" />
    </div>
  );
}

function Row({ item, was }: { item: Item; was?: number }) {
  const { isChecked, toggle, checkedBy } = useProgress();
  const key = `livestock:${item.key}`;
  const on = isChecked(key);
  const sale = item.price_status === "sale";
  return (
    <li id={`item-livestock-${item.key}`} className={`sign-panel relative scroll-mt-28 p-4 ${on ? "bg-[#eef0dc]" : ""}`}>
      <div className="row-actions">
        <span className="item-actions no-print">
          <HideButton itemKey={key} name={item.name} />
          <NotForUsButton draft={{ productName: item.name, itemKey: key, store: item.best_store ?? null, url: item.url ?? null, source: "list" }} />
        </span>
      </div>
      <label className="flex items-start gap-4">
        <input type="checkbox" className="mt-1 size-8 shrink-0" checked={on} onChange={() => toggle(key)} aria-label={`Bought ${item.name}`} />
        <Thumb name={item.name} list="livestock" />
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-semibold">{item.name}</span>
          <span className="mt-1 block text-base">
            {item.pick ? `${item.pick}. ` : ""}
            {item.year_qty ? `${item.year_qty} × ${item.unit ?? ""}` : ""}
          </span>
          {on && checkedBy(key) ? <span className="block text-base">Checked by {checkedBy(key)}</span> : null}
        </span>
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
        <span className="text-lg font-semibold">{item.price == null ? "Buy locally" : money(item.price)}</span>
        {sale ? <span className="pill sale">Sale</span> : null}
        {sale && was ? <span className="deal-was">{money(was)}</span> : null}
        {item.est_cost && item.year_qty && item.year_qty > 1 ? <span className="text-base">{money(item.est_cost)} total</span> : null}
        {item.tier ? <span className="pill">{TIER[item.tier] ?? item.tier}</span> : null}
        {item.best_store ? <span className="text-base text-[var(--ink-soft)]">{item.best_store}</span> : null}
        {item.url ? <ExternalLink className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={item.url}>Product page</ExternalLink> : null}
      </div>
      {item.notes ? <p className="mt-1 pl-12 text-base">{item.notes}</p> : null}
      <div className="pl-12">
        <QtyStepper itemKey={key} mode="check" label={item.name} />
      </div>
    </li>
  );
}
