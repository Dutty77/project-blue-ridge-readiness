"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { useHidden } from "@/components/hidden";
import { NotForUsButton, NotForUsList, useNotForUs } from "@/components/not-for-us";
import { Badge, Icon, SignTitle, Tape, Torn } from "@/components/r4";
import { itemHref } from "@/components/use-hash-target";
import { money } from "@/lib/format";
import type { DealView } from "@/lib/deals";
import { Thumb } from "@/components/thumb";
import { looksLikeProductPage } from "@/lib/deal-image";
import type { NearbyStore } from "@/lib/stores-file";
import { ExternalLink } from "@/components/external-link";
import { LocationControl } from "@/components/location-control";
import { MapsLinks } from "@/components/maps-links";

type Area = { label: string; stores: NearbyStore[]; online?: Array<{ name: string; url: string; note?: string }>; updated?: string; pendingNote?: string | null } | null;

const fmtDay = (iso: string | null) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";

export function stillNeeded(
  deal: DealView,
  isChecked: (k: string) => boolean,
  have: (k: string) => number,
  isHidden: (k: string) => boolean = () => false,
): boolean {
  if (!deal.match) return false;
  if (isHidden(deal.match.key)) return false;
  if (deal.match.kind === "check") return !isChecked(deal.match.key);
  const target = deal.match.target ?? 1;
  return have(deal.match.key) < target;
}

export type DefenseSale = {
  key: string; generic_name: string; seller: string; sale_price: number; was_price: number; savings: number; pct_off: number; url: string;
  ffl: boolean; optional: boolean; stateNote: string | null; checkKey: string; listKey: string; onList: boolean; owned: boolean;
};

const LOCAL_PREFIX = /^\s*local\s*\/\s*preserve it/i;
export const isLocalDeal = (d: DealView) => LOCAL_PREFIX.test(d.source || "") || LOCAL_PREFIX.test(d.unit || "") || LOCAL_PREFIX.test(d.itemName || "");
const PRIMARY_TYPES = new Set(["grocery", "warehouse", "big-box"]);
const DEFAULT_STORES = 6;

/** Closest store of each shelf-stable chain (grocery, warehouse, big-box) first, up to six; chains with a deal focus (Publix BOGOs) always make the cut. */
export function splitStores(stores: NearbyStore[]) {
  const seen = new Set<string>();
  const main: NearbyStore[] = [];
  for (const s of stores) {
    const chain = s.chain || s.name;
    if (s.type && !PRIMARY_TYPES.has(s.type)) continue;
    if (!s.type && !PRIMARY_TYPES.has(String(s.kind || "").toLowerCase())) continue;
    if (seen.has(chain)) continue;
    if (main.length < DEFAULT_STORES || s.deal_focus?.length) { seen.add(chain); main.push(s); }
  }
  const mainSet = new Set(main);
  return { main, more: stores.filter((s) => !mainSet.has(s)) };
}

export function DealsView({ initialDeals, updatedAt, area, defenseSales = [], dealsNote = null, hideInStoreDeals = false }: { initialDeals: DealView[]; updatedAt: number | null; area: Area; defenseSales?: DefenseSale[]; dealsNote?: string | null; hideInStoreDeals?: boolean }) {
  const { meta } = useLists();
  const { isChecked, have } = useProgress();
  const { isHidden } = useHidden();
  const { dealCovered } = useNotForUs();
  const [allDeals, setDeals] = useState(initialDeals);
  const coveredNow = (d: DealView) => Boolean(dealCovered({ itemKey: d.itemKey, itemName: d.itemName, matchKey: d.match?.key ?? null }));
  // Deals already on the "Not for us" list when the page opened stay hidden. A deal you tap Not for us on
  // stays visible, dimmed, with an Undo, until the page is opened again.
  const [hiddenAtOpen] = useState(() => new Set(initialDeals.filter(coveredNow).map((d) => d.id)));
  const deals = allDeals.filter((d) => !(hiddenAtOpen.has(d.id) && coveredNow(d)));
  const nfuHiddenCount = allDeals.length - deals.length;
  const coveredSale = (x: DefenseSale) => Boolean(dealCovered({ itemKey: x.listKey, itemName: x.generic_name }));
  const [hiddenSalesAtOpen] = useState(() => new Set(defenseSales.filter(coveredSale).map((x) => x.key)));
  const shownDefenseSales = defenseSales.filter((x) => !(hiddenSalesAtOpen.has(x.key) && coveredSale(x)));
  const [filter, setFilter] = useState<"all" | "match" | "in_store" | "online">("all");
  const matches = useMemo(() => deals.filter((d) => stillNeeded(d, isChecked, have, isHidden)), [deals, isChecked, have, isHidden]);
  const shown = deals.filter((d) =>
    filter === "match" ? stillNeeded(d, isChecked, have, isHidden) : filter === "all" ? true : d.channel === filter,
  );
  const sortDeals = (list: DealView[]) =>
    [...list].sort((a, b) => Number(stillNeeded(b, isChecked, have, isHidden)) - Number(stillNeeded(a, isChecked, have, isHidden)) || a.store.localeCompare(b.store));
  const localDeals = sortDeals(shown.filter(isLocalDeal));
  const mainShown = shown.filter((d) => !isLocalDeal(d));
  const inStore = sortDeals(mainShown.filter((d) => d.channel === "in_store"));
  const online = sortDeals(mainShown.filter((d) => d.channel === "online"));
  const byStore = new Map<string, DealView[]>();
  for (const d of inStore) {
    const k = `${d.store}${d.location ? ` · ${d.location}` : ""}`;
    byStore.set(k, [...(byStore.get(k) ?? []), d]);
  }
  const updated = updatedAt
    ? new Date(updatedAt).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/New_York" })
    : null;

  return (
    <div>
      <SignTitle
        kicker={updated ? `Updated ${updated}` : "Checked every day"}
        title="This Week's Deals"
        sub={
          <>
            Sales at stores near {meta.place.split(",")[0]} and online. Deals on things still on your lists are marked{" "}
            <span className="whitespace-nowrap"><span className="pill sale">On your list</span>.</span> Tick <b>Got it</b> when you buy one and it is counted on your inventory.
          </>
        }
      />
      <LocationControl />
      {area?.pendingNote ? <p className="mb-4 text-lg">{area.pendingNote}</p> : null}
      {dealsNote ? <p className="mb-4 text-base">{dealsNote}</p> : null}
      <div className="no-print mb-5 flex flex-wrap gap-2" role="group" aria-label="Show">
        {(
          [
            ["all", `All (${deals.length})`],
            ["match", `On your list (${matches.length})`],
            ["in_store", "In store"],
            ["online", "Online"],
          ] as const
        ).map(([value, label]) => (
          <button key={value} type="button" className="chip" data-on={filter === value} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
        {shownDefenseSales.length ? <a className="chip" href="#hunting-defense">Hunting &amp; Defense ({shownDefenseSales.length})</a> : null}
      </div>
      {nfuHiddenCount > 0 ? (
        <p className="no-print mb-4 text-base text-[var(--ink-soft)]" data-nfu-hidden={nfuHiddenCount}>
          {nfuHiddenCount === 1 ? "1 deal is" : `${nfuHiddenCount} deals are`} hidden because {nfuHiddenCount === 1 ? "it is" : "they are"} on your{" "}
          <a className="font-semibold underline" href="#not-for-us">Not for us</a> list.
        </p>
      ) : null}
      {!deals.length ? (
        <p className="paper-card p-5 text-lg">
          {nfuHiddenCount > 0
            ? "Every deal posted right now is on your Not for us list, so none are shown. The list is refreshed every morning."
            : "No deals are posted right now. The list is refreshed every morning; check back tomorrow."}
        </p>
      ) : null}

      {inStore.length && !hideInStoreDeals ? (
        <section className="mt-2">
          <SignTitle as="h2" slab kicker={area?.label ?? "Near you"} title="In store near you" />
          <div className="space-y-8">
            {[...byStore.entries()].map(([store, list]) => (
              <div key={store}>
                <h3 className="newsprint mb-3 !text-base">{store}</h3>
                <ul className="grid gap-5 sm:grid-cols-2">
                  {list.map((deal) => (
                    <DealCard key={deal.id} deal={deal} onChange={(d) => setDeals((all) => all.map((x) => (x.id === d.id ? d : x)))} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {online.length ? (
        <section className="mt-10">
          <Torn v="t1" className="-mx-4 mb-4 sm:-mx-7" />
          <SignTitle as="h2" slab kicker="Shipped or picked up" title="Online" />
          <ul className="grid gap-5 sm:grid-cols-2">
            {online.map((deal) => (
              <DealCard key={deal.id} deal={deal} onChange={(d) => setDeals((all) => all.map((x) => (x.id === d.id ? d : x)))} />
            ))}
          </ul>
        </section>
      ) : null}

      {localDeals.length ? (
        <section id="buy-local" className="mt-10">
          <Torn v="t1" className="-mx-4 mb-4 sm:-mx-7" />
          <details className="local-deals">
            <summary className="newsprint cursor-pointer !text-lg font-semibold min-h-11 flex items-center">
              Buy local (optional) · {localDeals.length} {localDeals.length === 1 ? "deal" : "deals"}
            </summary>
            <p className="mt-2 mb-4 text-base text-[var(--ink-soft)]">Fresh and local finds to eat now or preserve yourself. These are extras, not part of the shelf-stable plan.</p>
            <ul className="grid gap-5 sm:grid-cols-2">
              {localDeals.map((deal) => (
                <DealCard key={deal.id} deal={deal} onChange={(d) => setDeals((all) => all.map((x) => (x.id === d.id ? d : x)))} />
              ))}
            </ul>
          </details>
        </section>
      ) : null}

      {shownDefenseSales.length ? (
        <section id="hunting-defense" className="mt-10 scroll-mt-28">
          <Torn v="t1" className="-mx-4 mb-4 sm:-mx-7" />
          <SignTitle as="h2" slab kicker="Safe storage, field gear, gun care" title="Hunting & Defense" sub="Online sale prices on items from your Hunting & Defense list. Firearm orders ship to a licensed dealer." />
          <ul className="grid gap-5 sm:grid-cols-2">
            {shownDefenseSales.map((s) => <DefenseSaleCard key={s.key} sale={s} />)}
          </ul>
          <p className="mt-4 text-base"><Link className="font-semibold text-[var(--rust-deep)] underline" href={`/h/${meta.id}/defense`}>Open the full Hunting &amp; Defense list</Link></p>
        </section>
      ) : null}

      {area ? (
        <section className="mt-12">
          <Torn v="t2" className="-mx-4 mb-4 sm:-mx-7" />
          <SignTitle as="h2" slab kicker="Weekly ads" title="Stores near you" sub={area.pendingNote ? area.pendingNote : `${area.label}. Closest first. Tap a store to open its weekly ad, or use Map and Directions.`} />
          {(() => {
            const { main, more } = splitStores(area.stores ?? []);
            return (
              <>
                {main.length ? <ul className="grid gap-3 sm:grid-cols-2">{main.map((s) => <StoreCard key={`${s.name}-${s.address ?? s.town}`} s={s} />)}</ul> : null}
                {more.length ? (
                  <details className="more-stores mt-4">
                    <summary className="newsprint cursor-pointer !text-lg font-semibold min-h-11 flex items-center">
                      More stores nearby ({more.length}) · closest to farthest
                    </summary>
                    <p className="mt-2 mb-3 text-base text-[var(--ink-soft)]">Pharmacies, hardware, farm and feed, sporting goods and more groceries, up to about 45 minutes away.</p>
                    <ul className="grid gap-3 sm:grid-cols-2">{more.map((s) => <StoreCard key={`${s.name}-${s.address ?? s.town}`} s={s} />)}</ul>
                  </details>
                ) : null}
                {area.online?.length ? (
                  <div className="mt-4">
                    <h3 className="newsprint mb-2 !text-base">Shop online</h3>
                    <ul className="flex flex-wrap gap-3">
                      {area.online.map((o) => (
                        <li key={o.name}>
                          <a className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={o.url} target="_blank" rel="noopener noreferrer">{o.name}</a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </>
            );
          })()}
        </section>
      ) : null}

      <div id="not-for-us" className="scroll-mt-28">
        <NotForUsList alwaysShow />
      </div>
    </div>
  );
}

function DealCard({ deal, onChange }: { deal: DealView; onChange: (d: DealView) => void }) {
  const { meta } = useLists();
  const { isChecked, toggle, have, setHave, user } = useProgress();
  const { isHidden } = useHidden();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const needed = stillNeeded(deal, isChecked, have, isHidden);
  const got = Boolean(deal.gotPurchaseId);
  const save = Number(deal.regularPrice) > Number(deal.price) && deal.price !== null ? Number(deal.regularPrice) - Number(deal.price) : 0;

  const flip = async () => {
    if (!user || busy) return;
    setBusy(true);
    setNote("");
    try {
      if (!got) {
        const response = await fetch(`/api/households/${meta.id}/deals/${deal.id}/got`, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ qty: 1 }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Could not save.");
        if (deal.match) {
          if (deal.match.kind === "check") {
            if (!isChecked(deal.match.key)) {
              (window as unknown as { drpQuietCheck?: string }).drpQuietCheck = deal.match.key;
              toggle(deal.match.key);
            }
          } else setHave(deal.match.key, have(deal.match.key) + 1);
          setNote(`Counted on your list: ${deal.match.name}.`);
        } else setNote("Added to My Additions.");
        onChange({ ...deal, gotPurchaseId: body.purchaseId });
      } else {
        await fetch(`/api/households/${meta.id}/deals/${deal.id}/got`, { method: "DELETE", credentials: "include" });
        if (deal.match) {
          if (deal.match.kind === "check") {
            if (isChecked(deal.match.key)) toggle(deal.match.key);
          } else setHave(deal.match.key, Math.max(0, have(deal.match.key) - 1));
        }
        setNote("Undone.");
        onChange({ ...deal, gotPurchaseId: null });
      }
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className={`paper-card deal-card p-4 pt-5 ${needed ? "match" : ""}`}>
      {needed ? <Badge kind="banner" big="ON YOUR LIST" color="brick" className="cb-tag !w-[118px]" /> : save > 0 ? <Tape at="tr" tone="rust" /> : null}
      <div className="flex items-start gap-3 pr-16">
        <Thumb
          name={deal.itemName}
          list={deal.match?.list ?? ""}
          fallbackName={deal.match?.name ?? deal.itemName}
          src={looksLikeProductPage(deal.url) ? `/api/households/${meta.id}/deals/${deal.id}/image` : null}
        />
        <p className="min-w-0 text-xl leading-snug font-semibold">{deal.itemName}</p>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="deal-price">{deal.price === null ? "See ad" : money(deal.price)}</span>
        {deal.unit ? <span className="text-base">{deal.unit}</span> : null}
        {deal.regularPrice && deal.price !== null && deal.regularPrice > deal.price ? (
          <span className="deal-was">reg. {money(deal.regularPrice)}</span>
        ) : null}
        {save > 0 ? <span className="pill sale">Save {money(save)}</span> : null}
      </div>
      <p className="newsprint mt-2">
        {deal.store}
        {deal.location ? ` · ${deal.location}` : ""}
        {deal.channel === "online" ? " · online" : ""}
      </p>
      {isLocalDeal(deal) && deal.source ? <p className="text-sm text-[var(--ink-soft)]">{deal.source}</p> : null}
      {deal.validFrom || deal.validTo ? (
        <p className="text-base">
          {deal.validFrom && deal.validTo ? `${fmtDay(deal.validFrom)} – ${fmtDay(deal.validTo)}` : deal.validTo ? `Through ${fmtDay(deal.validTo)}` : `From ${fmtDay(deal.validFrom)}`}
        </p>
      ) : null}
      {deal.match ? (
        <p className="mt-2 text-base">
          <Icon name="list" className="mr-1 inline h-5 w-5 align-[-3px] text-[var(--sage-deep)]" />
          Matches{" "}
          <Link className="font-semibold text-[var(--rust-deep)] underline" href={itemHref(meta.id, deal.match.key)}>
            {deal.match.name}
          </Link>
          {needed ? "" : " (already covered)"}
        </p>
      ) : null}
      <p className="mt-2 flex flex-wrap gap-3">
        {deal.url ? (
          <ExternalLink className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={deal.url}>
            {deal.channel === "online" ? `Buy at ${deal.store}` : "See the ad"}
          </ExternalLink>
        ) : null}
        {deal.channel !== "online" ? <MapsLinks name={deal.store} address={deal.location} /> : null}
      </p>
      <label className="got-box no-print mt-3" data-on={got}>
        <input type="checkbox" checked={got} disabled={!user || busy} onChange={() => void flip()} />
        <span>{got ? "Got it ✓" : "Got it"}</span>
        <span className="ml-auto text-sm font-normal text-[var(--ink-soft)]">{deal.match ? "counts on your inventory" : "adds to My Additions"}</span>
      </label>
      <div className="nfu-deal-slot no-print">
        <NotForUsButton
          draft={{
            productName: deal.itemName,
            itemKey: deal.itemKey ?? deal.match?.key ?? null,
            store: [deal.store, deal.location].filter(Boolean).join(" · ") || null,
            url: deal.url,
            source: "deal",
          }}
        />
      </div>
      {note ? <p className="mt-2 text-base" role="status">{note}</p> : null}
    </li>
  );
}

function DefenseSaleCard({ sale }: { sale: DefenseSale }) {
  const { meta } = useLists();
  const { isChecked, toggle, user } = useProgress();
  const { isHidden } = useHidden();
  const got = isChecked(sale.checkKey) || sale.owned;
  const needed = sale.onList && !got && !isHidden(sale.listKey);
  return (
    <li className={`paper-card deal-card p-4 pt-5 ${needed ? "match" : ""}`} data-defense-sale={sale.key}>
      {needed ? <Badge kind="banner" big="ON YOUR LIST" color="brick" className="cb-tag !w-[118px]" /> : <Tape at="tr" tone="rust" />}
      <div className="flex items-start gap-3 pr-16">
        <Thumb name={sale.generic_name} list="defense" />
        <p className="min-w-0 text-xl leading-snug font-semibold">{sale.generic_name}</p>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="deal-price">{money(sale.sale_price)}</span>
        <span className="deal-was">reg. {money(sale.was_price)}</span>
        <span className="pill sale">Save {money(sale.savings)} · {sale.pct_off}%</span>
        {sale.ffl ? <span className="pill ffl" title="Ships to a licensed dealer (FFL)">FFL</span> : null}
        {sale.optional ? <span className="pill">Defense system</span> : null}
      </div>
      <p className="newsprint mt-2">{sale.seller} · online · Hunting &amp; Defense</p>
      {sale.ffl ? <p className="text-base">Ships to a licensed dealer; expect a transfer fee.</p> : null}
      {sale.stateNote ? <p className="df-state mt-2 text-base">{sale.stateNote}</p> : null}
      <p className="mt-2 text-base">
        <Icon name="list" className="mr-1 inline h-5 w-5 align-[-3px] text-[var(--sage-deep)]" />
        On your{" "}
        <Link className="font-semibold text-[var(--rust-deep)] underline" href={itemHref(meta.id, sale.listKey)}>Hunting &amp; Defense list</Link>
        {sale.onList || got ? "" : " (if you choose it)"}
      </p>
      <ExternalLink className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={sale.url}>Buy at {sale.seller}</ExternalLink>
      <label className="got-box no-print mt-3" data-on={got}>
        <input type="checkbox" checked={got} disabled={!user || sale.owned} onChange={() => toggle(sale.checkKey)} />
        <span>{got ? "Got it ✓" : "Got it"}</span>
        <span className="ml-auto text-sm font-normal text-[var(--ink-soft)]">counts on your list</span>
      </label>
      <div className="nfu-deal-slot no-print">
        <NotForUsButton draft={{ productName: sale.generic_name, itemKey: sale.listKey, store: sale.seller, url: sale.url, source: "deal" }} />
      </div>
    </li>
  );
}

function StoreCard({ s }: { s: NearbyStore }) {
  const mins = s.drive_min ?? s.drive_minutes;
  return (
    <li className="paper-card p-4">
      <p className="text-xl font-semibold">{s.name}{s.store_number ? ` #${s.store_number}` : ""}</p>
      <p className="newsprint">
        {s.kind} · {s.town}
        {mins ? ` · about ${mins} min` : ""}
        {s.miles ? ` · ${s.miles} mi` : ""}
      </p>
      {s.address ? <p className="mt-1 text-base">{s.address}</p> : null}
      {s.deal_focus?.includes("bogo") ? <p className="mt-1 text-base text-[var(--ink-soft)]">We watch this store for BOGO deals.</p> : null}
      {s.note ? <p className="mt-1 text-base text-[var(--ink-soft)]">{s.note}</p> : null}
      <p className="mt-2 flex flex-wrap gap-3">
        {s.weekly_ad_url ? (
          <ExternalLink className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={s.weekly_ad_url}>
            Weekly ad{s.ad_day ? ` (new ${s.ad_day})` : ""}
          </ExternalLink>
        ) : null}
        {s.site_url && s.site_url !== s.weekly_ad_url ? (
          <ExternalLink className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={s.site_url}>
            Store page
          </ExternalLink>
        ) : null}
        <MapsLinks name={s.name} address={s.address} town={s.town} />
      </p>
    </li>
  );
}
