"use client";

import Link from "next/link";
import { useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { QtyStepper } from "@/components/qty-stepper";
import { HideButton, RemovedSection, useHidden } from "@/components/hidden";
import { NotForUsButton } from "@/components/not-for-us";
import { PrintButton } from "@/components/print-button";
import { SignTitle } from "@/components/r4";
import { money } from "@/lib/format";
import { Thumb } from "@/components/thumb";
import type { SeedBankView, SeedItem } from "@/lib/seed-bank";
import { ExternalLink } from "@/components/external-link";

const FIT: Record<string, string> = { ok: "Fair fit", marginal: "Marginal here" };

export function SeedBankViewClient({ view }: { view: SeedBankView }) {
  const { meta } = useLists();
  const { isChecked } = useProgress();
  const { isHidden } = useHidden();
  const [cat, setCat] = useState<string>("all");
  const base = `/h/${meta.id}`;
  const cats = view.categories
    .map((c) => ({ ...c, items: c.items.filter((i) => !isHidden(i.key)) }))
    .filter((c) => c.items.length);
  const all = cats.flatMap((c) => c.items);
  const countable = all.filter((i) => i.kind !== "cannabis");
  const done = countable.filter((i) => isChecked(i.key)).length;
  const visible = cat === "all" ? cats : cats.filter((c) => c.id === cat);
  const answered = view.cropsAnswered || view.plantsAnswered;

  return (
    <div>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness · Garden Seed Bank</p>
      </div>
      <SignTitle kicker={view.region.label} title="Garden Seed Bank" sub="Seeds, plants and tips picked for where you live" />
      <section className="paper-card relative mb-6 p-5">
        <h2 className="font-display text-2xl">Your growing region · zone {view.region.zone}</h2>
        <p className="mt-1 text-lg">{view.region.note}</p>
        {view.locationNote ? <p className="mt-2 text-base">{view.locationNote}</p> : null}
        {view.cannabisPendingNote ? <p className="mt-2 text-base">{view.cannabisPendingNote}</p> : null}
        <p className="mt-2 text-base text-[var(--ink-soft)]">{view.region.frost}</p>
        <p className="mt-2 text-base">
          {answered
            ? `Showing ${view.shown - 1} of ${view.total - 1} crops and plants for your region, based on what you picked on your Profile.`
            : `Showing every crop and plant that fits your region. Tell us which ones you actually eat on your Profile and we will trim the list.`}{" "}
          <Link className="font-semibold underline" href={`${base}/profile`}>Choose on Profile</Link>
        </p>
        <p className="mt-2 text-base" data-compost-note="true">
          Compost turns kitchen scraps and yard waste into food for the garden. On your Profile, under Garden seeds and plants, tell us whether you compost. If you want to start, the gear list adds a starter set: a bin or tumbler, a kitchen scrap pail, a way to turn the pile, and a thermometer. If you already have a pile, bin, tumbler, or worm bin, you will see only small supplies. Mix greens with browns, skip meat and dairy, and keep pet and human waste out of compost you will put on a food garden unless you are following proper hot-composting guidance for humanure.
        </p>
        <details className="mt-2 text-base">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Where this comes from</summary>
          <ul className="list-disc pl-6">
            {view.region.sources.map((s) => <li key={s.url}><ExternalLink className="underline" href={s.url}>{s.title}</ExternalLink></li>)}
          </ul>
          <p className="mt-2">{view.viabilityNote}</p>
          <p className="mt-2">Prices show only where we read them from a seed company&apos;s own listing, with the date we checked. They are refreshed weekly. Everything else is unpriced: check a seed company (Southern Exposure, Baker Creek, Johnny&apos;s, Seed Savers).</p>
        </details>
      </section>
      <div className="no-print mb-5 flex flex-wrap items-center gap-2">
        <button type="button" className="chip" data-on={cat === "all"} onClick={() => setCat("all")}>All</button>
        {cats.map((c) => (
          <button key={c.id} type="button" className="chip" data-on={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
        ))}
        <PrintButton label="Print this list" />
      </div>
      <p className="text-lg">{done} of {countable.length} bought</p>
      {visible.map((c) => (
        <section key={c.id} className="mt-8">
          <h2 className="font-display text-3xl">{c.label}</h2>
          {c.id === "trees_bushes" ? <p className="mt-1 text-base">{view.buyingLarger}</p> : null}
          <ul className="mt-3 grid gap-4">
            {c.items.map((item) => <Row key={item.key} item={item} />)}
          </ul>
        </section>
      ))}
      <RemovedSection prefixes={["seedbank"]} label="Removed items" />
    </div>
  );
}

function Row({ item }: { item: SeedItem }) {
  const { isChecked, toggle, checkedBy } = useProgress();
  const on = isChecked(item.key);
  const varieties = item.varieties.map((v) => v.name).join(", ");
  const many = (item.qty ?? 1) > 1;
  const unit = item.kind === "plant" ? (many ? "plants" : "plant") : item.form && item.form !== "seed" ? item.form : many ? "packets" : "packet";
  return (
    <li id={`item-seedbank-${item.id}`} className={`sign-panel relative scroll-mt-28 p-4 ${on ? "bg-[#eef0dc]" : ""}`}>
      <div className="row-actions">
        <span className="item-actions no-print">
          <HideButton itemKey={item.key} name={item.name} />
          <NotForUsButton draft={{ productName: item.name, itemKey: item.key, source: "list" }} />
        </span>
      </div>
      <label className="flex items-start gap-4">
        <input type="checkbox" className="mt-1 size-8 shrink-0" checked={on} onChange={() => toggle(item.key)} aria-label={`Bought ${item.name}`} />
        <Thumb name={item.name} list="seedbank" seedId={`${item.kind === "plant" ? "plant" : "crop"}-${String(item.id).replace(/^(crop|plant)-/, "")}`} />
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-semibold">{item.name}</span>
          {varieties ? <span className="mt-1 block text-base">{item.kind === "seed" ? "Try: " : "Varieties: "}{varieties}</span> : null}
          {on && checkedBy(item.key) ? <span className="block text-base">Checked by {checkedBy(item.key)}</span> : null}
        </span>
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
        <span className="text-lg font-semibold">{item.price ? money(item.price.amount) : item.kind === "plant" ? "Price: check a nursery" : item.kind === "cannabis" ? "Not priced" : "Price: check a seed company"}</span>
        {item.price ? <span className="text-base">per {item.price.per}</span> : null}
        {item.fit && FIT[item.fit] ? <span className="pill">{FIT[item.fit]}</span> : null}
        {item.kind === "seed" && item.qty ? <span className="pill">{item.qty} {unit}</span> : null}
        {item.kind === "cannabis" ? <span className="pill">Not on deal alerts</span> : null}
      </div>
      {item.price ? (
        <p className="mt-1 pl-12 text-base">
          {item.priceMeta ? (item.priceMeta.vendorCount > 1 ? "Cheapest verified: " : "Verified: ") : ""}{item.price.vendor}, checked {item.price.checked}.{" "}
          <ExternalLink className="font-semibold underline" href={item.price.url}>Listing</ExternalLink>
          {item.priceMeta?.stale ? <span className="block">This price is more than 6 weeks old. Check the listing before you buy.</span> : null}
        </p>
      ) : null}
      {item.priceMeta?.others.length ? (
        <details className="pl-12 text-base">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Other vendors we checked ({item.priceMeta.others.length})</summary>
          <ul className="list-disc pl-6">
            {item.priceMeta.others.map((o) => (
              <li key={o.vendor}>{o.vendor}: {money(o.amount)} per {o.per}, checked {o.checked}. <ExternalLink className="underline" href={o.url}>Listing</ExternalLink></li>
            ))}
          </ul>
        </details>
      ) : null}
      {item.window ? <p className="mt-1 pl-12 text-base"><b>When to plant:</b> {item.window}</p> : null}
      {item.kind === "seed" && item.viabilityYears ? (
        <p className="mt-1 pl-12 text-base"><b>Seed keeps:</b> about {item.viabilityYears} {item.viabilityYears === 1 ? "year" : "years"} stored cool and dry.</p>
      ) : null}
      {item.note ? <p className="mt-1 pl-12 text-base">{item.note}</p> : null}
      {item.kind === "seed" && item.varieties.some((v) => v.why) ? (
        <details className="pl-12 text-base">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Why these varieties</summary>
          <ul className="list-disc pl-6">{item.varieties.filter((v) => v.why).map((v) => <li key={v.name}><b>{v.name}:</b> {v.why}</li>)}</ul>
        </details>
      ) : null}
      {item.kind === "plant" && item.tips ? <PlantTips tips={item.tips} /> : null}
      {item.kind === "cannabis" && item.state ? (
        <p className="mt-1 pl-12 text-base"><b>Your state:</b> {item.state.short}</p>
      ) : null}
      {item.sources.length ? (
        <details className="pl-12 text-base">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">Sources</summary>
          <ul className="list-disc pl-6">{item.sources.map((s) => <li key={s.url}><ExternalLink className="underline" href={s.url}>{s.title}</ExternalLink></li>)}</ul>
        </details>
      ) : null}
      {item.kind !== "cannabis" ? (
        <div className="pl-12">
          <QtyStepper itemKey={item.key} mode="check" label={item.name} unit={unit} target={item.qty ?? null} />
        </div>
      ) : null}
    </li>
  );
}

function PlantTips({ tips }: { tips: NonNullable<SeedItem["tips"]> }) {
  const facts: Array<[string, string | null]> = [
    ["First harvest", tips.years],
    ["Pollination", tips.pollination],
    ["Grows to", tips.size],
    ["Sun", tips.sun],
    ["Chill hours", tips.chill],
  ];
  return (
    <div className="mt-1 pl-12 text-base">
      <p>{tips.why}</p>
      <ul className="mt-1 grid gap-1">
        {facts.filter(([, v]) => v).map(([k, v]) => <li key={k}><b>{k}:</b> {v}</li>)}
      </ul>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Buying started plants</summary>
        <ul className="list-disc pl-6">{tips.buy.map((b) => <li key={b.form}><b>{b.form}</b> ({b.size}). {b.note}</li>)}</ul>
      </details>
      {tips.med ? <p className="mt-1"><b>Health note:</b> {tips.med}</p> : null}
    </div>
  );
}
