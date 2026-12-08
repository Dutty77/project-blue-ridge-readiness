"use client";
import Link from "next/link";
import { useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { PrintButton } from "@/components/print-button";
import { QtyStepper } from "@/components/qty-stepper";
import { TierHint } from "@/components/tier-hint";
import { Icon, SignTitle } from "@/components/r4";
import { HideButton, RemovedSection, useHidden } from "@/components/hidden";
import { NotForUsButton } from "@/components/not-for-us";
import { useHashTarget } from "@/components/use-hash-target";
import { Thumb } from "@/components/thumb";
import { money } from "@/lib/format";
import type { AmmoTarget, LawTopic, LocalStore } from "@/lib/defense";
import { ExternalLink } from "@/components/external-link";
import { MapsLinks } from "@/components/maps-links";

export type DefenseRow = {
  key: string; name: string; generic_name?: string; pick?: string; rating?: string; year_qty?: number; add_more?: string; unit?: string;
  price: number | null; est_cost: number | null; best_store?: string; url: string | null; price_status?: string; tier?: string; notes?: string;
  sale: Record<string, unknown> | null; category: string; fit: "fits" | "maybe" | "no"; openQuestions: string[]; owned: boolean; ownedNote: string | null;
  dupOf: { key: string; household: string } | null; isAlternative: boolean; alternative_to: string | null; counted: boolean; countedIfYes: boolean;
  optionalCounts: boolean; count_in_totals: boolean; cost: number; optional: boolean; ffl: boolean; fflNote: string | null; stateNote: string | null;
  qtyRule: string | null; links: Record<string, string> | null; isStorage: boolean;
};

const STORAGE_NOW: Record<string, { tone: "bad" | "ok"; text: string }> = {
  unsecured: { tone: "bad", text: "You said guns are not locked up right now. Lock them up before you buy anything else." },
  cable_locks_only: { tone: "bad", text: "You said cable or trigger locks only. Those slow a child down a little; they don’t stop one. Get a locking safe or lockbox." },
  quick_access_box: { tone: "ok", text: "You said you keep it in a quick-access lockbox. Check it is bolted down and the key is out of reach." },
  gun_safe: { tone: "ok", text: "You said you have a gun safe. Check the combination or key is out of reach." },
};
const sum = (rows: DefenseRow[], pick: (r: DefenseRow) => boolean) => Math.round(rows.filter(pick).reduce((t, r) => t + r.cost, 0) * 100) / 100;
const slug = (c: string) => c.replace(/\W+/g, "-");

export function DefenseView(props: {
  items: DefenseRow[]; flags: { storageNeeded: boolean; storagePlanned: boolean; hasChild: boolean; systemsOn: boolean }; storageCurrent: string | null;
  state: string; stateName: string; rules: { four: string[]; toddler: string[]; range: string[]; disclaimer: string };
  law: { disclaimer: string; federal: LawTopic[]; state: LawTopic[]; stateTitle: string };
  licenses: { hunter_ed?: string; license?: string; orange?: string; note?: string } | null; ammoTargets: AmmoTarget[]; ammoNote: string;
  stores: LocalStore[]; localDeals: Array<{ item: string; store: string; price: number | null; was_price: number | null; url: string | null }>; sizingNotes: string[]; buyOrder: Array<{ key: string; name: string }>; caveats: string[]; disclaimer: string; priced: string;
  questionLabels: Record<string, string>;
}) {
  const { items: allItems, flags, state, rules, law, licenses } = props;
  const { meta } = useLists();
  const base = `/h/${meta.id}`;
  const [showNo, setShowNo] = useState(false);
  const [systems, setSystems] = useState(flags.systemsOn);
  useHashTarget((hash) => {
    if (hash.startsWith("#item-defense-")) {
      setShowNo(true);
      setSystems(true);
    }
  });
  const { isHidden } = useHidden();
  const live = allItems.filter((i) => !isHidden(`defense:${i.key}`));
  const main = live.filter((i) => !i.optional);
  const totals = {
    all: sum(main, (i) => i.counted),
    essential: sum(main, (i) => i.counted && i.tier === "essential"),
    next: sum(main, (i) => i.counted && i.tier === "next_tier"),
    full: sum(main, (i) => i.counted && i.tier === "full_self_sufficiency"),
    ifYes: sum(main, (i) => i.countedIfYes),
    systems: sum(live, (i) => i.optionalCounts),
  };
  const counted = main.filter((i) => i.counted).length;
  const shown = live.filter((i) => (i.optional ? systems : showNo || i.fit !== "no"));
  const categories = [...new Set(shown.map((i) => i.category))];
  const names = new Map(allItems.map((i) => [i.key, i.generic_name ?? i.name]));
  const hiddenNo = main.filter((i) => i.fit === "no").length;
  const optionalCount = live.filter((i) => i.optional).length;
  const unanswered = [...new Set(main.flatMap((i) => i.openQuestions))];
  const nowStorage = props.storageCurrent ? STORAGE_NOW[props.storageCurrent] : undefined;
  const ammoRows = props.ammoTargets;

  return (
    <div className="df">
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness · Hunting &amp; Defense</p>
        <p>{meta.name} · {meta.place}</p>
      </div>
      <SignTitle kicker={`Priced ${props.priced.split("(")[0].trim()}`} title="Hunting & Defense" sub={`Safe storage first. ${props.stateName} rules apply here.`} />
      <TierHint />

      {flags.storageNeeded ? (
        <section id="safe-storage" className="df-safe scroll-mt-28" aria-labelledby="df-safe-h">
          <p className="df-safe-kicker">Do this before anything else on this page</p>
          <h2 id="df-safe-h" className="df-safe-h">Safe storage comes first</h2>
          <p className="df-safe-lead">
            {flags.storagePlanned
              ? "A firearm in this house, or one you plan to buy, has to be locked up and unloaded whenever it is not in your hands. Buy the storage before the gun."
              : "If a firearm is in this house, or you plan to buy one, it has to be locked up and unloaded whenever it is not in your hands. Buy the storage before the gun."}
          </p>
          {nowStorage ? <p className={`df-safe-now ${nowStorage.tone}`}>{nowStorage.text}</p> : null}
          {flags.hasChild ? (
            <div className="df-toddler">
              <h3>With a young child in the house</h3>
              <ul>{rules.toddler.map((t) => <li key={t}>{t}</li>)}</ul>
            </div>
          ) : null}
          <h3 className="df-rules-h">Four firearm safety rules</h3>
          <ol className="df-rules">{rules.four.map((t) => <li key={t}>{t}</li>)}</ol>
          <a className="btn" href="#cat-Safe-storage">See the safe storage items</a>
        </section>
      ) : (
        <section id="safe-storage" className="df-safe quiet scroll-mt-28">
          <h2 className="df-safe-h">Safe storage</h2>
          <p className="df-safe-lead">You told us no firearms are owned or planned in this house. Storage is hidden for now. Lock up anything a visitor brings, and show it again if that changes.</p>
          <button type="button" className="chip" onClick={() => setShowNo(true)}>Show safe storage anyway</button>
          <h3 className="df-rules-h">Four firearm safety rules</h3>
          <ol className="df-rules">{rules.four.map((t) => <li key={t}>{t}</li>)}</ol>
        </section>
      )}

      <p className="df-disc mt-5"><Icon name="shield" className="ico" /><span>{props.disclaimer}</span></p>
      <div className="no-print mb-5 flex flex-wrap gap-2">
        <a className="chip" href="#totals">Cost</a>
        <a className="chip" href="#legal">{props.stateName} law</a>
        {ammoRows.length ? <a className="chip" href="#ammo">Ammo</a> : null}
        <a className="chip" href="#stores">Local stores</a>
        <PrintButton label="Print hunting list" />
      </div>

      <section id="totals" className="paper-card relative mb-6 scroll-mt-28 p-5">
        <h2 className="font-display text-2xl">What it adds up to</h2>
        <p className="mt-1 text-lg">
          From your answers: <b>{money(totals.all)}</b> for {counted} {counted === 1 ? "item" : "items"}
          {totals.essential ? ` · Buy first ${money(totals.essential)}` : ""}
          {totals.next ? ` · Buy next ${money(totals.next)}` : ""}
          {totals.full ? ` · Buy later ${money(totals.full)}` : ""}.
        </p>
        {totals.ifYes ? <p className="mt-1 text-base">Up to <b>{money(totals.ifYes)}</b> more if the open Profile questions turn out to be yes.</p> : null}
        <p className="mt-1 text-base text-[var(--ink-soft)]">
          Totals leave out alternatives, items already on your Gear list, things you own and defense systems. Prices exclude tax, shipping and dealer transfer fees.
        </p>
        {unanswered.length ? (
          <p className="mt-2 text-base">
            <b>{unanswered.length} questions</b> would sharpen this list: {unanswered.slice(0, 5).map((q) => props.questionLabels[q] ?? q).join("; ")}
            {unanswered.length > 5 ? "…" : ""}.{" "}
            <Link className="font-semibold text-[var(--rust-deep)] underline" href={`${base}/profile`}>Answer them on Profile</Link>
          </p>
        ) : null}
        {props.sizingNotes.length ? (
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer text-lg font-semibold">Notes for this house</summary>
            <ul className="mt-2 list-disc pl-6 text-base">{props.sizingNotes.map((n) => <li key={n}>{n}</li>)}</ul>
          </details>
        ) : null}
        {props.buyOrder.length ? (
          <details className="mt-2">
            <summary className="min-h-11 cursor-pointer text-lg font-semibold">Suggested buying order</summary>
            <ol className="mt-2 list-decimal pl-6 text-base">{props.buyOrder.map((b) => <li key={b.key}>{b.name}</li>)}</ol>
          </details>
        ) : null}
      </section>

      <div className="no-print df-toggle">
        <label>
          <input type="checkbox" className="size-6" checked={systems} onChange={(e) => setSystems(e.target.checked)} />
          <span>
            <b>Defense systems</b>
            <small>{optionalCount} optional items: alarms, cameras, lights, perimeter and safe-room gear. Off by default; not in the total above.</small>
          </span>
        </label>
        {systems && totals.systems ? <p className="df-toggle-sum">Defense systems add about <b>{money(totals.systems)}</b> if you buy them all.</p> : null}
      </div>

      <div className="no-print mb-4 flex flex-wrap gap-2">
        {categories.map((c) => <a key={c} className="chip" href={`#cat-${slug(c)}`}>{c}</a>)}
      </div>
      {hiddenNo ? (
        <label className="no-print mb-4 flex min-h-12 items-center gap-3 text-lg">
          <input type="checkbox" className="size-6" checked={showNo} onChange={(e) => setShowNo(e.target.checked)} />
          Show {hiddenNo} items that don’t fit your answers
        </label>
      ) : null}
      {categories.map((c) => {
        const list = shown.filter((i) => i.category === c);
        return (
          <section key={c} id={`cat-${slug(c)}`} className="mt-8 scroll-mt-28">
            <h2 className="font-display text-3xl">{c}</h2>
            <ul className="mt-3 grid gap-4">
              {list.map((item) => <DefenseItemRow key={item.key} item={item} names={names} questionLabels={props.questionLabels} state={props.stateName} />)}
            </ul>
          </section>
        );
      })}

      {ammoRows.length ? (
        <section id="ammo" className="mt-10 scroll-mt-28">
          <h2 className="font-display text-3xl">Ammo to keep on hand</h2>
          {props.ammoNote ? <p className="mt-2 text-lg">{props.ammoNote}</p> : null}
          <ul className="df-ammo mt-3">
            {ammoRows.map((t) => (
              <li key={`${t.item}-${t.caliber}`} className="sign-panel p-4">
                <p className="text-xl font-semibold">{t.caliber} <span className="newsprint">{t.role}</span></p>
                <p className="text-base">{t.load}</p>
                <p className="mt-1 text-base">
                  Keep at least <b>{t.minimum_rounds}</b> rounds; aim for <b>{t.recommended_rounds}</b>.
                  {t.price_per_box != null ? ` About ${money(t.price_per_box)} a box of ${t.box_size ?? ""}.` : ""}
                </p>
                {t.rationale ? <p className="text-base text-[var(--ink-soft)]">{t.rationale}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section id="rules" className="mt-10 scroll-mt-28">
        <h2 className="font-display text-3xl">Safety rules</h2>
        <div className="paper-card mt-3 p-5">
          <h3 className="text-xl font-semibold">Four firearm safety rules</h3>
          <ol className="df-rules mt-2">{rules.four.map((t) => <li key={t}>{t}</li>)}</ol>
          <details className="mt-3">
            <summary className="min-h-11 cursor-pointer text-lg font-semibold">Range and field basics</summary>
            <ul className="mt-2 list-disc pl-6 text-base">{rules.range.map((t) => <li key={t}>{t}</li>)}</ul>
          </details>
          <p className="mt-3 text-base text-[var(--ink-soft)]">{rules.disclaimer}</p>
        </div>
      </section>

      <section id="legal" className="mt-10 scroll-mt-28">
        <h2 className="font-display text-3xl">{props.stateName} law and federal basics</h2>
        <p className="mt-2 text-base text-[var(--ink-soft)]">{law.disclaimer}</p>
        <div className="mt-3 grid gap-3">
          {law.state.map((t) => <LawCard key={t.topic} topic={t} open={/important/i.test(t.topic)} />)}
          <h3 className="mt-2 text-xl font-semibold">Federal</h3>
          {law.federal.map((t) => <LawCard key={t.topic} topic={t} open={false} />)}
        </div>
        {licenses ? (
          <details className="paper-card mt-4 p-4">
            <summary className="min-h-11 cursor-pointer text-lg font-semibold">Hunting license and hunter education in {props.stateName}</summary>
            <ul className="mt-2 list-disc pl-6 text-base">
              {licenses.hunter_ed ? <li><b>Hunter education:</b> {licenses.hunter_ed}</li> : null}
              {licenses.license ? <li><b>License:</b> {licenses.license}</li> : null}
              {licenses.orange ? <li><b>Hunter orange:</b> {licenses.orange}</li> : null}
              {licenses.note ? <li>{licenses.note}</li> : null}
            </ul>
          </details>
        ) : null}
      </section>

      <section id="stores" className="mt-10 scroll-mt-28">
        <h2 className="font-display text-3xl">Local stores</h2>
        <p className="mt-2 text-base text-[var(--ink-soft)]">Firearm orders ship to a licensed dealer (FFL). Call before you drive.</p>
        <ul className="mt-3 grid gap-3">
          {props.stores.map((s) => (
            <li key={s.name} className="sign-panel p-4">
              <p className="text-xl font-semibold">{s.name}</p>
              {s.address ? <p className="text-base">{s.address}</p> : null}
              <p className="text-base">
                {s.phone ? <a className="font-semibold underline" href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>{s.phone}</a> : null}
                {s.phone && s.website ? " · " : ""}
                {s.website ? <ExternalLink className="font-semibold underline" href={s.website}>Website</ExternalLink> : null}
              </p>
              {s.good_for?.length ? <p className="text-base">Good for: {s.good_for.join(", ")}</p> : null}
              {s.notes ? <p className="text-base text-[var(--ink-soft)]">{s.notes}</p> : null}
              <MapsLinks name={s.name} address={s.address} />
            </li>
          ))}
        </ul>
        {props.localDeals.length ? (
          <>
            <h3 className="mt-5 text-xl font-semibold">On sale at these chains</h3>
            <p className="text-base text-[var(--ink-soft)]">Online prices at the store&apos;s site. Shelf stock and price can differ; call first.</p>
            <ul className="mt-2 grid gap-2">
              {props.localDeals.map((d) => (
                <li key={`${d.item}-${d.store}`} className="sign-panel p-3 text-base">
                  <b>{d.item}</b>: {d.price != null ? money(d.price) : "see site"}{d.was_price ? ` (was ${money(d.was_price)})` : ""} at{" "}
                  {d.url ? <ExternalLink className="font-semibold underline" href={d.url}>{d.store}</ExternalLink> : d.store}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <p className="mt-3 text-base">
          Sale prices on these items also show on the <Link className="font-semibold underline" href={`${base}/deals`}>Deals page</Link>, under Hunting &amp; Defense.
        </p>
      </section>

      <details className="mt-8 text-base">
        <summary className="min-h-11 cursor-pointer text-lg font-semibold">How these prices were found</summary>
        <ul className="mt-2 list-disc pl-6">{props.caveats.map((c) => <li key={c}>{c}</li>)}</ul>
      </details>
      <RemovedSection prefixes={["defense"]} />
    </div>
  );
}

function LawCard({ topic, open }: { topic: LawTopic; open: boolean }) {
  return (
    <details className="paper-card p-4" open={open}>
      <summary className="min-h-11 cursor-pointer text-lg font-semibold">{topic.topic}</summary>
      <p className="mt-2 text-base">{topic.plain}</p>
      {topic.source ? <p className="mt-1 text-base"><ExternalLink className="font-semibold underline" href={topic.source}>Source</ExternalLink></p> : null}
    </details>
  );
}

function DefenseItemRow({ item, names, questionLabels, state }: { item: DefenseRow; names: Map<string, string>; questionLabels: Record<string, string>; state: string }) {
  const { meta } = useLists();
  const { isChecked, toggle } = useProgress();
  const key = item.dupOf ? `gear:${item.dupOf.key}` : `defense:${item.key}`;
  const on = isChecked(key);
  const sale = item.price_status === "sale";
  const sk = item.sale as { was_price?: number; was?: number; list_price?: number } | null;
  const was = Number(sk?.was_price ?? sk?.was ?? sk?.list_price ?? 0);
  return (
    <li id={`item-defense-${item.key}`} className={`sign-panel relative scroll-mt-28 p-4 ${item.isStorage ? "df-item-safe" : ""} ${on ? "bg-[#eef0dc]" : ""} ${item.fit === "no" ? "opacity-60" : ""}`}>
      <div className="row-actions">
        <span className="item-actions no-print">
          <HideButton itemKey={`defense:${item.key}`} name={item.generic_name ?? item.name} />
          <NotForUsButton draft={{ productName: item.generic_name ?? item.name, itemKey: `defense:${item.key}`, source: "list" }} />
        </span>
      </div>
      <label className="flex items-start gap-4">
        <input type="checkbox" className="mt-1 size-8 shrink-0" checked={on || item.owned} disabled={item.owned} onChange={() => toggle(key)} aria-label={`Got ${item.generic_name ?? item.name}`} />
        <Thumb name={item.generic_name ?? item.name} list="defense" />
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
        {item.ffl ? <span className="pill ffl" title="Ships to a licensed dealer (FFL)">FFL</span> : null}
        {item.optional ? <span className="pill">Defense system</span> : null}
        {sale ? <span className="pill sale">Sale{was > (item.price ?? 0) ? ` · was ${money(was)}` : ""}</span> : null}
        {item.fit === "maybe" ? <span className="pill warn">Maybe</span> : null}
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
        {item.ffl ? <p className="df-ffl mt-1"><b>Licensed dealer (FFL).</b> {item.fflNote ?? "This ships to a licensed dealer near you, who runs the background check. Expect a transfer fee."}</p> : null}
        {item.stateNote ? <p className="df-state mt-2"><b>{state}:</b> {item.stateNote}</p> : null}
        {item.owned ? <p className="mt-1 font-semibold text-[var(--sage-deep)]">Already owned{item.ownedNote ? `. ${item.ownedNote}` : ""}</p> : null}
        {item.dupOf ? (
          <p className="mt-1">
            Already on your <Link className="font-semibold underline" href={`/h/${meta.id}/gear#item-gear-${item.dupOf.key}`}>Gear list</Link>; checking it here checks it there. Not counted twice.
          </p>
        ) : null}
        {item.alternative_to ? <p className="mt-1 text-[var(--ink-soft)]">Instead of: {names.get(item.alternative_to) ?? item.alternative_to}.</p> : null}
        {item.qtyRule ? <p className="mt-1 text-[var(--ink-soft)]">{item.qtyRule}</p> : null}
        {item.openQuestions.length ? (
          <p className="mt-1">
            <Icon name="help" className="mr-1 inline h-5 w-5 align-[-3px]" />
            Answer on <Link className="font-semibold underline" href={`/h/${meta.id}/profile`}>Profile</Link>: {item.openQuestions.map((q) => (questionLabels[q] ?? q).replace(/[?.]+$/, "")).join("; ")}.
          </p>
        ) : null}
        {item.notes ? <p className="mt-1">{item.notes}</p> : null}
        {item.links ? (
          <p className="mt-1">
            {Object.entries(item.links).map(([k, v]) => (
              <ExternalLink key={k} className="mr-3 inline-flex min-h-11 items-center font-semibold underline" href={v}>{k.replace(/_/g, " ")}</ExternalLink>
            ))}
          </p>
        ) : null}
      </div>
    </li>
  );
}
