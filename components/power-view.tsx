"use client";
import { TierHint } from "@/components/tier-hint";
import { TIER_SHORT } from "@/lib/tier-labels";
import { QtyStepper } from "@/components/qty-stepper";

import Link from "next/link";
import { useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { PrintButton } from "@/components/print-button";
import { Icon, SignTitle } from "@/components/r4";
import { HideButton, RemovedSection, useHidden } from "@/components/hidden";
import { NotForUsButton } from "@/components/not-for-us";
import { Thumb } from "@/components/thumb";
import { useHashTarget } from "@/components/use-hash-target";
import { money } from "@/lib/format";
import { SHOW_PLANNER } from "@/lib/flags";
import { ExternalLink } from "@/components/external-link";

export type PowerRow = {
  key: string; name: string; generic_name?: string; pick?: string; rating?: string; year_qty?: number; add_more?: string; unit?: string;
  price: number | null; est_cost: number | null; best_store?: string; url: string | null; price_status?: string; tier?: string; scenario?: string;
  season?: string; notes?: string; sale: Record<string, unknown> | null; category: string; fit: "fits" | "maybe" | "no"; openQuestions: string[];
  owned: boolean; ownedNote: string | null; dupOf: { key: string; household: string } | null; related: Array<{ key: string; why?: string }> | null;
  isAlternative: boolean; alternative_to: string | null; counted: boolean; count_in_totals: boolean; cost: number;
};
type Task = { id: string; task: string; frequency: string; season: string; items: string[]; note: string; fit: "fits" | "maybe" | "no" };

const TIER = TIER_SHORT;
const FREQ: Record<string, string> = { monthly: "Every month", quarterly: "Every 3 months", seasonal: "Each season" };
const SEASON: Record<string, string> = { all_year: "All year", cold: "Before cold weather", hot: "Before hot weather" };

export function PowerView({
  items: allItems, totals: fileTotals, countedItems: fileCounted, cpapCount, maintenance, sizing, priced, questionLabels,
}: {
  items: PowerRow[]; totals: Record<string, number>; countedItems: number; cpapCount: number | null; maintenance: Task[];
  sizing: { sizing_notes?: string[]; buy_order_hint?: string[] } | null; priced: string; questionLabels: Record<string, string>;
}) {
  const { meta } = useLists();
  const base = `/h/${meta.id}`;
  const [tab, setTab] = useState<"list" | "maint">("list");
  const [showNo, setShowNo] = useState(false);
  useHashTarget((hash) => {
    if (hash.startsWith("#item-power-")) {
      setTab("list");
      setShowNo(true);
    }
    if (hash === "#maintenance") setTab("maint");
  });
  const { isHidden } = useHidden();
  const removedCounted = allItems.filter((i) => i.counted && isHidden(`power:${i.key}`));
  // Leave "Don't need" items out of the totals
  const totals: Record<string, number> = { ...fileTotals };
  for (const i of removedCounted) {
    totals.all = (totals.all ?? 0) - i.cost;
    if (i.tier && totals[i.tier] != null) totals[i.tier] -= i.cost;
  }
  const countedItems = fileCounted - removedCounted.length;
  const items = allItems.filter((i) => !isHidden(`power:${i.key}`));
  const categories = [...new Set(items.map((i) => i.category))];
  const names = new Map(allItems.map((i) => [i.key, i.generic_name ?? i.name]));
  const hidden = items.filter((i) => i.fit === "no").length;
  const unanswered = [...new Set(items.flatMap((i) => i.openQuestions))];

  return (
    <div>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness · Power</p>
        <p>{meta.name} · {meta.place}</p>
      </div>
      <SignTitle kicker={`Priced ${priced.split("(")[0].trim()}`} title="Power" sub="Light, phones, CPAP and medicine cold first. Then backup power, then the big systems. Items fit to your answers on Profile." />
      <TierHint />
      {SHOW_PLANNER ? (
        <Link href={`${base}/power-planner`} className="pp-promo no-print">
          <Icon name="plug" className="ico" />
          <span>
            <b>Plan your blackout power</b>
            <small>A few plain questions. We work out the size, the cost and what to buy first.</small>
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      ) : null}
      <div className="no-print mb-5 flex flex-wrap gap-2">
        <button type="button" className="chip" data-on={tab === "list"} onClick={() => setTab("list")}>Buy list</button>
        <button type="button" className="chip" data-on={tab === "maint"} onClick={() => setTab("maint")}>Maintenance schedule</button>
        <PrintButton label="Print power list" />
      </div>

      {tab === "list" ? (
        <>
          <section className="paper-card relative mb-6 p-5">
            <h2 className="font-display text-2xl">What it adds up to</h2>
            <p className="mt-1 text-lg">
              From your answers: <b>{money(totals.all)}</b> for {countedItems} items
              {totals.essential ? ` · Buy first ${money(totals.essential)}` : ""}
              {totals.next_tier ? ` · Buy next ${money(totals.next_tier)}` : ""}
              {totals.full_self_sufficiency ? ` · Buy later ${money(totals.full_self_sufficiency)}` : ""}.
            </p>
            {cpapCount !== null ? (
              <p className="mt-1 text-base">
                {cpapCount ? `CPAP: ${cpapCount} machine in this house, so CPAP batteries and cables are included.` : "No CPAP in this house, so CPAP batteries and cables are left out."}
              </p>
            ) : null}
            <p className="mt-1 text-base text-[var(--ink-soft)]">
              Totals leave out alternatives, items already on your Gear list, and things you own. Prices exclude tax and shipping.
            </p>
            {unanswered.length ? (
              <p className="mt-2 text-base">
                <b>{unanswered.length} questions</b> would sharpen this list:{" "}
                {unanswered.slice(0, 6).map((q) => questionLabels[q] ?? q).join("; ")}
                {unanswered.length > 6 ? "…" : ""}.{" "}
                <Link className="font-semibold text-[var(--rust-deep)] underline" href={`${base}/profile`}>Answer them on Profile</Link>
              </p>
            ) : null}
            {sizing?.sizing_notes?.length ? (
              <details className="mt-3">
                <summary className="min-h-11 cursor-pointer text-lg font-semibold">Sizing notes for this house</summary>
                <ul className="mt-2 list-disc pl-6 text-base">
                  {sizing.sizing_notes.map((n) => <li key={n}>{n}</li>)}
                </ul>
              </details>
            ) : null}
            {sizing?.buy_order_hint?.length ? (
              <details className="mt-2">
                <summary className="min-h-11 cursor-pointer text-lg font-semibold">Suggested buying order</summary>
                <ol className="mt-2 list-decimal pl-6 text-base">
                  {sizing.buy_order_hint.map((n) => <li key={n}>{n}</li>)}
                </ol>
              </details>
            ) : null}
          </section>
          <div className="no-print mb-4 flex flex-wrap gap-2">
            {categories.map((c) => (
              <a key={c} className="chip" href={`#cat-${c.replace(/\W+/g, "-")}`}>{c}</a>
            ))}
          </div>
          {hidden ? (
            <label className="no-print mb-4 flex min-h-12 items-center gap-3 text-lg">
              <input type="checkbox" className="size-6" checked={showNo} onChange={(e) => setShowNo(e.target.checked)} />
              Show {hidden} items that don’t fit your answers
            </label>
          ) : null}
          {categories.map((c) => {
            const list = items.filter((i) => i.category === c && (showNo || i.fit !== "no"));
            if (!list.length) return null;
            return (
              <section key={c} id={`cat-${c.replace(/\W+/g, "-")}`} className="mt-8 scroll-mt-28">
                <h2 className="font-display text-3xl">{c}</h2>
                <ul className="mt-3 grid gap-4">
                  {list.map((item) => <PowerItem key={item.key} item={item} names={names} questionLabels={questionLabels} />)}
                </ul>
              </section>
            );
          })}
          <RemovedSection prefixes={["power"]} />
        </>
      ) : (
        <section id="maintenance">
          <p className="mb-4 text-lg">Keep the gear ready. Tasks that don’t fit your answers are greyed out.</p>
          {["monthly", "quarterly", "seasonal"].map((f) => {
            const list = maintenance.filter((m) => m.frequency === f);
            if (!list.length) return null;
            return (
              <div key={f} className="mb-8">
                <h2 className="font-display text-3xl">{FREQ[f] ?? f}</h2>
                <ul className="mt-3 grid gap-3">
                  {list.map((m) => <MaintRow key={m.id} task={m} names={names} />)}
                </ul>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}

function MaintRow({ task, names }: { task: Task; names: Map<string, string> }) {
  const { isChecked, toggle } = useProgress();
  const key = `maint:${task.id}:${new Date().toISOString().slice(0, 7)}`;
  return (
    <li className={`sign-panel p-4 ${task.fit === "no" ? "opacity-55" : ""}`}>
      <label className="flex items-start gap-4">
        <input type="checkbox" className="mt-1 size-8" checked={isChecked(key)} onChange={() => toggle(key)} aria-label={`Done this month: ${task.task}`} />
        <span>
          <span className="block text-xl font-semibold">{task.task}</span>
          <span className="newsprint">{SEASON[task.season] ?? task.season}{task.fit === "maybe" ? " · answer Profile questions to confirm" : task.fit === "no" ? " · doesn’t fit your answers" : ""}</span>
          {task.items.length ? <span className="block text-base">For: {task.items.map((k) => names.get(k) ?? k).join(", ")}</span> : null}
          {task.note ? <span className="block text-base text-[var(--ink-soft)]">{task.note}</span> : null}
        </span>
      </label>
    </li>
  );
}

function PowerItem({ item, names, questionLabels }: { item: PowerRow; names: Map<string, string>; questionLabels: Record<string, string> }) {
  const { meta } = useLists();
  const { isChecked, toggle } = useProgress();
  const key = item.dupOf ? `gear:${item.dupOf.key}` : `power:${item.key}`;
  const on = isChecked(key);
  const sale = item.price_status === "sale";
  const was = Number((item.sale as { was_price?: number; was?: number; list_price?: number } | null)?.was_price ?? (item.sale as { was?: number } | null)?.was ?? (item.sale as { list_price?: number } | null)?.list_price ?? 0);
  return (
    <li id={`item-power-${item.key}`} className={`sign-panel relative scroll-mt-28 p-4 ${on ? "bg-[#eef0dc]" : ""} ${item.fit === "no" ? "opacity-60" : ""}`}>
      <div className="row-actions">
        <span className="item-actions no-print">
          <HideButton itemKey={`power:${item.key}`} name={item.generic_name ?? item.name} />
          <NotForUsButton draft={{ productName: item.generic_name ?? item.name, itemKey: `power:${item.key}`, store: item.best_store ?? null, url: item.url, source: "list" }} />
        </span>
      </div>
      <label className="flex items-start gap-4">
        <input type="checkbox" className="mt-1 size-8 shrink-0" checked={on || item.owned} disabled={item.owned} onChange={() => toggle(key)} aria-label={`Bought ${item.generic_name ?? item.name}`} />
        <Thumb name={item.generic_name ?? item.name} list="power" />
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-semibold">
            <span className="no-print">{item.name}</span>
            <span className="print-only">{item.generic_name ?? item.name}</span>
          </span>
          <span className="mt-1 block text-base">
            {item.pick ? `${item.pick}. ` : ""}
            {item.rating ? `★ ${item.rating}. ` : ""}
            {item.year_qty ? `${item.year_qty} ${item.unit ?? ""}` : ""}
            {item.add_more ? ` (${item.add_more})` : ""}
          </span>
        </span>
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
        <span className="text-lg font-semibold">{item.price === null ? "Not priced" : money(item.price)}</span>
        {sale ? <span className="pill sale">Sale</span> : null}
        {sale && was > 0 ? <span className="deal-was">{money(was)}</span> : null}
        {item.tier ? <span className="pill">{TIER[item.tier] ?? item.tier}</span> : null}
        {item.fit === "maybe" ? <span className="pill warn">Needs an answer</span> : null}
        {item.isAlternative ? <span className="pill">Alternative</span> : null}
        {!item.count_in_totals ? <span className="pill">Not in totals</span> : null}
        {item.best_store ? <span className="text-base text-[var(--ink-soft)]">{item.best_store}</span> : null}
        {item.url ? <ExternalLink className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={item.url}>Product page</ExternalLink> : null}
      </div>
      {item.owned ? null : (
        <div className="pl-12">
          <QtyStepper itemKey={key} mode="check" label={item.generic_name ?? item.name} />
        </div>
      )}
      <div className="pl-12 text-base">
        {item.owned ? <p className="mt-1 font-semibold text-[var(--sage-deep)]">Already owned{item.ownedNote ? ` — ${item.ownedNote}` : ""}.</p> : null}
        {item.dupOf ? (
          <p className="mt-1">
            Already on your <Link className="font-semibold underline" href={`/h/${meta.id}/gear#item-gear-${item.dupOf.key}`}>Gear list</Link>; checking it here checks it there. Not counted twice.
          </p>
        ) : null}
        {item.related?.map((r) => (
          <p key={r.key} className="mt-1 text-[var(--ink-soft)]">
            Similar to <Link className="underline" href={`/h/${meta.id}/gear#item-gear-${r.key}`}>a Gear list item</Link>{r.why ? `: ${r.why}` : ""}.
          </p>
        ))}
        {item.alternative_to ? <p className="mt-1 text-[var(--ink-soft)]">Instead of: {names.get(item.alternative_to) ?? item.alternative_to}.</p> : null}
        {item.openQuestions.length ? (
          <p className="mt-1">
            <Icon name="help" className="mr-1 inline h-5 w-5 align-[-3px]" />
            Answer on <Link className="font-semibold underline" href={`/h/${meta.id}/profile`}>Profile</Link>: {item.openQuestions.map((q) => (questionLabels[q] ?? q).replace(/[?.]+$/, "")).join("; ")}.
          </p>
        ) : null}
        {item.notes ? <p className="mt-1">{item.notes}</p> : null}
      </div>
    </li>
  );
}
