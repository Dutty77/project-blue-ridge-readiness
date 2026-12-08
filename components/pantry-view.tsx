"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { useHidden } from "@/components/hidden";
import { MACROS, PLAN_PLACE, guessSub, subById, type Macro } from "@/lib/food-macros";
import { householdNeeds, peopleFromAnswers, type PersonInput } from "@/lib/household-needs";
import { lookupUpc, searchFood, type FoodCandidate, type Grams } from "@/lib/off";
import type { PantryItem, ReceiptLineToCheck } from "@/lib/pantry";

/**
 * Inventory > Food by macros: the household's real products (brand, size, count) grouped Carbs / Protein / Fat /
 * Meals and flavor, then subcategory, then product. Saved on the server (pantry_items) and shared by everyone
 * signed in to the household. Counts on the food list below are read here but never changed.
 */

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
const MACRO_COLORS = ["var(--mp-carb)", "var(--mp-prot)", "var(--mp-fat)"];
const MACRO_NAMES = ["Carbs", "Protein", "Fat"];
// Calorie mix used when a food list line has no mix of its own (estimates).
const MACRO_MIX: Record<Macro, [number, number, number]> = { carbs: [0.8, 0.12, 0.08], protein: [0.1, 0.55, 0.35], fat: [0.08, 0.07, 0.85], mixed: [0.5, 0.2, 0.3] };
const gramsFromKcal = (kcal: number, mix: [number, number, number]): Grams => [(kcal * mix[0]) / 4, (kcal * mix[1]) / 4, (kcal * mix[2]) / 9];
const pctOf = (have: number, need: number) => (need > 0 ? Math.round((have / need) * 100) : null);

type ListLine = { key: string; name: string; sub: string; have: number; unit: string; kcal: number; grams: Grams; kcalPack: number; mix: [number, number, number] };
type Draft = FoodCandidate & { qty: number; source: "typed" | "scan" };

function placeFor(key: string, name: string): { sub: string; mix: [number, number, number] } {
  const placed = PLAN_PLACE[key];
  const sub = placed?.[0] ?? guessSub(name);
  const found = subById(sub);
  const own = placed?.[1];
  const mix = own && own[0] + own[1] + own[2] > 0 ? own : MACRO_MIX[found?.macro.id ?? "mixed"];
  return { sub, mix };
}

function Bar({ value, color = "var(--copper)", label }: { value: number | null; color?: string; label: string }) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <span className="mp-bar" role="img" aria-label={label}>
      <span style={{ width: `${width}%`, background: color }} />
    </span>
  );
}

function Photo({ src, alt, big = false }: { src: string | null | undefined; alt: string; big?: boolean }) {
  const [broken, setBroken] = useState(false);
  const size = big ? 96 : 60;
  if (!src || broken) {
    return (
      <span className="mp-photo mp-photo-none" style={{ width: size, height: size }} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M5 7h14l-1.2 12.2A2 2 0 0 1 15.8 21H8.2a2 2 0 0 1-2-1.8L5 7Zm3-4h8l1 3H7l1-3Z" /></svg>
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="mp-photo" src={src} alt={alt} width={size} height={size} style={{ width: size, height: size }} loading="lazy" decoding="async" onError={() => setBroken(true)} />;
}

function PlaceSelect({ value, onChange, id }: { value: string; onChange: (sub: string) => void; id: string }) {
  return (
    <select id={id} className="field pv-select" value={value} onChange={(e) => onChange(e.target.value)}>
      {MACROS.map((m) => (
        <optgroup key={m.id} label={m.label}>
          {m.subs.map((s) => (
            <option key={s.id} value={s.id}>{m.label} › {s.label}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

async function post(householdId: string, body: unknown) {
  const res = await fetch(`/api/households/${householdId}/pantry`, {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(String(data.error ?? "That didn't save. Check the connection and try again."));
  return data;
}

export function PantryView({ onKcal }: { onKcal?: (kcal: number) => void }) {
  const { food, meta } = useLists();
  const householdId = meta.id;
  const { have } = useProgress();
  const { isHidden } = useHidden();
  const [items, setItems] = useState<PantryItem[]>([]);
  const [lines, setLines] = useState<ReceiptLineToCheck[]>([]);
  const [loaded, setLoaded] = useState<"loading" | "ok" | "failed" | "signed-out">("loading");
  const [people, setPeople] = useState<PersonInput[] | null>(null);
  const [openMacro, setOpenMacro] = useState<string | null>(null);
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "add" | "scan" | "receipt">(null);
  const [premiumScan, setPremiumScan] = useState(false);
  const [premiumReceipts, setPremiumReceipts] = useState(false);
  const [toast, setToast] = useState<string>("");
  const [busyId, setBusyId] = useState<string>("");

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/households/${householdId}/pantry`, { credentials: "include", cache: "no-store" });
      if (res.status === 401) return setLoaded("signed-out");
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { items: PantryItem[]; receiptLines: ReceiptLineToCheck[] };
      setItems(data.items);
      setLines(data.receiptLines);
      setLoaded("ok");
    } catch {
      setLoaded("failed");
    }
  }, [householdId]);

  useEffect(() => {
    fetch("/api/entitlements", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { features?: { barcode?: boolean; receipts?: boolean } } | null) => {
        setPremiumScan(Boolean(body?.features?.barcode));
        setPremiumReceipts(Boolean(body?.features?.receipts));
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    let live = true;
    fetch(`/api/households/${householdId}/profile`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { answers?: Record<string, unknown> } | null) => {
        if (live) setPeople(body ? peopleFromAnswers(body.answers ?? {}) : []);
      })
      .catch(() => live && setPeople([]));
    return () => {
      live = false;
    };
  }, [householdId, load]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.body.classList.toggle("mp-sheet-open", Boolean(sheet));
    return () => document.body.classList.remove("mp-sheet-open");
  }, [sheet]);

  // Food list lines with a count, placed in the same macro groups (their calories are already in the food list).
  const listLines = useMemo<ListLine[]>(() => {
    const out: ListLine[] = [];
    for (const category of food.categories) {
      for (const item of category.items) {
        const total = "total_kcal" in item ? Number(item.total_kcal ?? 0) : 0;
        const packs = Number(item.packs_needed ?? 0);
        if (!total || !packs || isHidden(`food:${item.key}`)) continue;
        const count = have(`food:${item.key}`);
        const { sub, mix } = placeFor(item.key, item.name);
        const kcal = count > 0 ? (total * Math.min(count, packs)) / packs : 0;
        out.push({ key: item.key, name: item.name, sub, have: count, unit: String(item.unit ?? ""), kcal, grams: gramsFromKcal(kcal, mix), kcalPack: total / packs, mix });
      }
    }
    return out;
  }, [food, have, isHidden]);
  const listByKey = useMemo(() => new Map(listLines.map((l) => [l.key, l])), [listLines]);

  // Products linked to a food list line (from a matched receipt line) are shown but not counted twice.
  const counted = (p: PantryItem) => !p.listKey || !listByKey.has(p.listKey);

  const needs = useMemo(() => (people && people.length ? householdNeeds(people) : null), [people]);
  const planKcalYear = Number(food.summary.kcal_year ?? 0);
  const goalKcal = needs ? needs.kcalYear : planKcalYear;
  const goalGrams: Grams = needs ? needs.gramsYear : gramsFromKcal(planKcalYear, [0.55, 0.15, 0.3]);

  const sums = useMemo(() => {
    const bySub = new Map<string, { kcal: number; grams: Grams; products: number }>();
    const add = (sub: string, kcal: number, grams: Grams, products: number) => {
      const cur = bySub.get(sub) ?? { kcal: 0, grams: [0, 0, 0] as Grams, products: 0 };
      cur.kcal += kcal;
      cur.grams = [cur.grams[0] + grams[0], cur.grams[1] + grams[1], cur.grams[2] + grams[2]];
      cur.products += products;
      bySub.set(sub, cur);
    };
    let pantryKcal = 0;
    for (const p of items) {
      const isCounted = counted(p);
      const kcal = isCounted ? p.kcalEach * p.qty : 0;
      const grams: Grams = isCounted ? [p.gramsEach[0] * p.qty, p.gramsEach[1] * p.qty, p.gramsEach[2] * p.qty] : [0, 0, 0];
      pantryKcal += kcal;
      add(p.sub, kcal, grams, 1);
    }
    for (const l of listLines) if (l.have > 0) add(l.sub, l.kcal, l.grams, 0);
    const total = { kcal: 0, grams: [0, 0, 0] as Grams };
    for (const v of bySub.values()) {
      total.kcal += v.kcal;
      total.grams = [total.grams[0] + v.grams[0], total.grams[1] + v.grams[1], total.grams[2] + v.grams[2]];
    }
    return { bySub, total, pantryKcal };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, listLines, listByKey]);

  useEffect(() => {
    onKcal?.(Math.round(sums.pantryKcal));
  }, [sums.pantryKcal, onKcal]);

  const macroSum = (m: (typeof MACROS)[number]) => {
    let kcal = 0;
    let products = 0;
    let lineCount = 0;
    for (const s of m.subs) {
      const v = sums.bySub.get(s.id);
      if (v) {
        kcal += v.kcal;
        products += v.products;
      }
      lineCount += listLines.filter((l) => l.sub === s.id && l.have > 0).length;
    }
    return { kcal, products, lineCount };
  };

  const bump = async (p: PantryItem, delta: number) => {
    setBusyId(p.id);
    try {
      const data = await post(householdId, { action: "count", itemId: p.id, delta });
      const saved = data.item as PantryItem;
      setItems((all) => (saved.qty > 0 ? all.map((x) => (x.id === saved.id ? saved : x)) : all.filter((x) => x.id !== saved.id)));
      if (saved.qty <= 0) setToast(`Removed ${p.name} from the inventory.`);
    } catch (e) {
      setToast((e as Error).message);
    } finally {
      setBusyId("");
    }
  };

  const saved = (item: PantryItem, qty: number) => {
    setItems((all) => [item, ...all.filter((x) => x.id !== item.id)]);
    const found = subById(item.sub);
    if (found) {
      setOpenMacro(found.macro.id);
      setOpenSub(item.sub);
    }
    setToast(`Added ${qty} × ${item.name}${item.kcalEach ? ` (${fmt(item.kcalEach * qty)} kcal)` : ""}.`);
  };

  const goalPct = pctOf(sums.total.kcal, goalKcal);
  const daysLast = needs && needs.kcalDay > 0 ? sums.total.kcal / needs.kcalDay : null;

  return (
    <section className="pv paper-card mt-6 p-5" data-testid="pantry" id="food-by-macros">
      <div className="flex items-end justify-between gap-3">
        <h2 className="font-display text-2xl">Food by macros</h2>
        <p className="text-lg font-semibold" data-testid="pantry-pct">{goalPct === null ? "" : `${goalPct}%`}</p>
      </div>
      <Bar value={goalPct} label={`${goalPct ?? 0}% of the year's calories`} />
      <p className="mt-3 text-base leading-relaxed" data-testid="pantry-summary">
        About {fmt(sums.total.kcal)} of {fmt(goalKcal)} calories for the year are on hand
        {daysLast !== null && sums.total.kcal > 0 ? `, enough for about ${daysLast.toLocaleString("en-US", { maximumFractionDigits: 1 })} days` : ""}.{" "}
        {needs
          ? `The year goal is the household's daily targets above (${fmt(needs.kcalDay)} kcal a day) times 365.`
          : "The year goal is the food plan total until people are added on the Profile page."}
      </p>
      <ul className="pv-macros mt-3" aria-label="Macros on hand">
        {MACRO_NAMES.map((name, i) => {
          const p = pctOf(sums.total.grams[i], goalGrams[i]);
          return (
            <li key={name}>
              <span className="pv-macro-head">
                <span style={{ color: MACRO_COLORS[i], fontWeight: 700 }}>{name}</span>
                <span>{fmt(sums.total.grams[i])} of {fmt(goalGrams[i])} g{p === null ? "" : ` · ${p}%`}</span>
              </span>
              <Bar value={p} color={MACRO_COLORS[i]} label={`${name} ${p ?? 0}%`} />
            </li>
          );
        })}
      </ul>

      {loaded === "signed-out" ? (
        <p className="mt-3 text-base">Sign in to this household to see and add its products.</p>
      ) : null}
      {loaded === "failed" ? (
        <p className="mt-3 text-base">
          The products could not be loaded right now. <button type="button" className="font-semibold underline" onClick={() => void load()}>Try again</button>
        </p>
      ) : null}

      {loaded === "ok" ? (
        <>
          <div className="mp-row">
            <button type="button" className="mp-chip-btn" onClick={() => setSheet("add")} data-testid="pantry-add">Add food</button>
            <button type="button" className="mp-chip-btn" onClick={() => (premiumScan ? setSheet("scan") : setToast("Barcode scanning is part of Premium. Typing food in stays free."))} data-testid="pantry-scan">
              Scan a barcode<span className="mp-premium">Premium</span>
            </button>
            {lines.length ? (
              <button type="button" className="mp-chip-btn pv-receipt-btn" onClick={() => (premiumReceipts ? setSheet("receipt") : setToast("Receipt photos are part of Premium."))} data-testid="pantry-receipt">
                Check receipt items ({lines.length})<span className="mp-premium">Premium</span>
              </button>
            ) : null}
          </div>
          {!items.length ? (
            <p className="mt-3 text-base leading-relaxed">
              No products are saved yet. Tap Add food and type the brand, product and how many you have
              {lines.length ? ", or check the items from your receipts" : ""}. Counts on the food list below are already included in the totals.
            </p>
          ) : null}

          <div className="mt-2">
            {MACROS.map((m) => {
              const ms = macroSum(m);
              const mp = pctOf(ms.kcal, goalKcal);
              const open = openMacro === m.id;
              return (
                <div key={m.id} className="mp-group" data-open={open}>
                  <button type="button" className="mp-card" aria-expanded={open} onClick={() => { setOpenMacro(open ? null : m.id); setOpenSub(null); }}>
                    <span className="mp-card-text">
                      <span className="mp-card-title">{m.label}</span>
                      <span className="mp-card-sub">
                        {fmt(ms.kcal)} kcal{mp ? ` · ${mp}% of the year` : ""} · {ms.products === 1 ? "1 product" : `${ms.products} products`}
                        {ms.lineCount ? ` and ${ms.lineCount === 1 ? "1 food list line" : `${ms.lineCount} food list lines`}` : ""}
                      </span>
                    </span>
                    <span className="mp-toggle" aria-hidden="true">{open ? "−" : "+"}</span>
                  </button>
                  {open ? (
                    <div className="pv-subs">
                      {!m.subs.some((s) => items.some((p) => p.sub === s.id) || listLines.some((l) => l.sub === s.id && l.have > 0)) ? (
                        <p className="mp-muted mt-2">Nothing in {m.label} yet. Tap Add food to add some.</p>
                      ) : null}
                      {m.subs.filter((s) => items.some((p) => p.sub === s.id) || listLines.some((l) => l.sub === s.id && l.have > 0)).map((s) => {
                        const v = sums.bySub.get(s.id);
                        const prods = items.filter((p) => p.sub === s.id);
                        const fromList = listLines.filter((l) => l.sub === s.id && l.have > 0);
                        const subOpen = openSub === s.id;
                        return (
                          <div key={s.id} className="mp-sub-group" data-open={subOpen}>
                            <button type="button" className="mp-card pv-sub-card" aria-expanded={subOpen} onClick={() => setOpenSub(subOpen ? null : s.id)}>
                              <span className="mp-card-text">
                                <span className="mp-card-title mp-card-title-sm">{s.label}</span>
                                <span className="mp-card-sub">
                                  {fmt(v?.kcal ?? 0)} kcal · {prods.length === 1 ? "1 product" : `${prods.length} products`}
                                </span>
                              </span>
                              <span className="mp-toggle" aria-hidden="true">{subOpen ? "−" : "+"}</span>
                            </button>
                            {subOpen ? (
                              <div className="mp-list">
                                {!prods.length && !fromList.length ? <p className="mp-muted">Nothing here yet.</p> : null}
                                <ul>
                                  {prods.map((p) => (
                                    <li key={p.id} className="mp-prod" data-testid="pantry-item">
                                      <Photo src={p.photo} alt={p.name} />
                                      <div className="mp-prod-text">
                                        <p className="mp-prod-name">{p.name}</p>
                                        <p className="mp-muted">
                                          {[p.brand && !p.name.toLowerCase().includes(p.brand.toLowerCase()) ? p.brand : "", p.size, p.kcalEach ? `${fmt(p.kcalEach)} kcal each` : "No calories yet"]
                                            .filter(Boolean)
                                            .join(" · ")}
                                        </p>
                                        <p className="mp-prod-kcal">
                                          {p.qty} on hand{counted(p) && p.kcalEach ? ` · ${fmt(p.kcalEach * p.qty)} kcal` : ""}
                                        </p>
                                        {!counted(p) ? <p className="mp-muted">Counted on the food list as {listByKey.get(p.listKey ?? "")?.name}, so it isn&apos;t added twice.</p> : null}
                                        <p className="mp-muted pv-small">
                                          {p.nutrition === "off" ? "Data from Open Food Facts" : p.nutrition === "mine" ? "Your numbers" : "Estimate"}
                                          {p.updatedBy ? ` · last changed by ${p.updatedBy}` : ""}
                                        </p>
                                      </div>
                                      <div className="mp-step">
                                        <button type="button" aria-label={`One more ${p.name}`} disabled={busyId === p.id} onClick={() => void bump(p, 1)}>+</button>
                                        <button type="button" aria-label={`One less ${p.name}`} disabled={busyId === p.id} onClick={() => void bump(p, -1)}>−</button>
                                      </div>
                                    </li>
                                  ))}
                                  {fromList.map((l) => (
                                    <li key={l.key} className="mp-prod pv-listline">
                                      <div className="mp-prod-text">
                                        <p className="mp-prod-name">{l.name}</p>
                                        <p className="mp-muted">
                                          On the food list: {l.have} {l.unit} · {fmt(l.kcal)} kcal.{" "}
                                          <a className="underline" href={`#item-food-${l.key}`}>Change the count</a>
                                        </p>
                                      </div>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-sm leading-relaxed">
            Products you add here are shared with everyone signed in to this household. They count toward the totals on their own and don&apos;t change the food list counts below.
            Product photos and nutrition come from Open Food Facts (CC BY-SA) when a product is found there.
          </p>
        </>
      ) : null}
      {toast ? createPortal(<p className="pv-toast" role="status">{toast}</p>, document.body) : null}

      {sheet === "add" || sheet === "scan" ? (
        <AddSheet householdId={householdId} scan={sheet === "scan"} onClose={() => setSheet(null)} onSaved={(item, qty) => { saved(item, qty); setSheet(null); }} />
      ) : null}
      {sheet === "receipt" ? (
        <ReceiptSheet
          householdId={householdId}
          lines={lines}
          listByKey={listByKey}
          onClose={() => setSheet(null)}
          onDone={(added, skipped, doneIds) => {
            setLines((all) => all.filter((l) => !doneIds.includes(l.additionId)));
            setItems((all) => [...added, ...all.filter((x) => !added.some((a) => a.id === x.id))]);
            setSheet(null);
            setToast(`Saved ${added.length === 1 ? "1 item" : `${added.length} items`} to the inventory${skipped ? ` and left out ${skipped === 1 ? "1 line" : `${skipped} lines`}` : ""}.`);
          }}
        />
      ) : null}
    </section>
  );
}

function Sheet({ title, onClose, children, premium = false }: { title: string; onClose: () => void; children: React.ReactNode; premium?: boolean }) {
  // Rendered on the body so the page header and the floating buttons can't sit on top of it.
  return createPortal(
    <div className="mp-sheet pv" role="dialog" aria-modal="true" aria-label={title}>
      <div className="mp-sheet-head">
        <h2 className="font-display text-2xl">
          {title}
          {premium ? <span className="mp-premium">Premium</span> : null}
        </h2>
        <button type="button" className="mp-x" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <div className="mp-sheet-body">{children}</div>
    </div>,
    document.body,
  );
}

function blankDraft(source: "typed" | "scan", upc: string | null = null): Draft {
  return { name: "", brand: "", size: "", kcalEach: 0, gramsEach: [0, 0, 0], servingsEach: null, nutrition: "mine", photo: null, photoSource: null, upc, sub: "canned_meals", qty: 1, source };
}

function AddSheet({ householdId, scan, onClose, onSaved }: { householdId: string; scan: boolean; onClose: () => void; onSaved: (item: PantryItem, qty: number) => void }) {
  const [brand, setBrand] = useState("");
  const [product, setProduct] = useState("");
  const [qty, setQty] = useState("1");
  const [results, setResults] = useState<FoodCandidate[] | null>(null);
  const [busy, setBusy] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [upc, setUpc] = useState("");
  const [scanning, setScanning] = useState(scan);
  const count = Math.max(1, Math.round(Number(qty) || 1));

  const search = async () => {
    const q = `${brand} ${product}`.trim();
    if (!q) return;
    setBusy("Looking it up…");
    try {
      setResults(await searchFood(q));
      setBusy("");
    } catch {
      setResults([]);
      setBusy("The product search isn't answering right now. Tap Type it in to add it yourself.");
    }
  };
  const typeIn = () => {
    const name = [brand.trim(), product.trim()].filter(Boolean).join(" ");
    setDraft({ ...blankDraft(scan ? "scan" : "typed", upc || null), name, brand: brand.trim(), sub: guessSub(name), qty: count });
  };
  const onCode = async (code: string) => {
    setScanning(false);
    setBusy("Looking up the barcode…");
    const { found, code: used } = await lookupUpc(code);
    setBusy("");
    setUpc(used);
    if (found) setDraft({ ...found, qty: count, source: "scan" });
    else setBusy(`Open Food Facts doesn't have ${used}. Type the brand and product below to add it.`);
  };

  if (draft) {
    return (
      <Sheet title="Check and save" onClose={onClose}>
        <Confirm
          draft={draft}
          setDraft={setDraft}
          onSave={async (final) => {
            const res = await post(householdId, { action: "add", item: final, qty: final.qty, source: final.source });
            onSaved(res.item as PantryItem, final.qty);
          }}
          onBack={() => setDraft(null)}
        />
      </Sheet>
    );
  }
  return (
    <Sheet title={scan ? "Scan a barcode" : "Add food"} onClose={onClose} premium={scan}>
      {scan ? (
        <>
          <p className="mp-premium-note"><span className="mp-premium">Premium</span> Barcode scanning is part of Premium. Typing a name stays free.</p>
          {scanning ? <Scanner onCode={(c) => void onCode(c)} upc={upc} setUpc={setUpc} /> : (
            <button type="button" className="mp-chip-btn" onClick={() => { setBusy(""); setScanning(true); }}>Scan again</button>
          )}
        </>
      ) : (
        <p className="mp-muted">Free. Type the brand and the product, then how many you have.</p>
      )}
      {busy ? <p className="mt-2 text-base" role="status">{busy}</p> : null}
      {!scan || !scanning ? (
        <form className="pv-form mt-3" onSubmit={(e) => { e.preventDefault(); void search(); }}>
          <label className="pv-label" htmlFor="pv-brand">Brand</label>
          <input id="pv-brand" className="field" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Great Value" autoComplete="off" />
          <label className="pv-label" htmlFor="pv-product">Product</label>
          <input id="pv-product" className="field" value={product} onChange={(e) => setProduct(e.target.value)} placeholder="Long grain white rice, 20 lb" autoComplete="off" />
          <label className="pv-label" htmlFor="pv-qty">How many</label>
          <input id="pv-qty" className="field pv-qty" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/[^\d]/g, ""))} />
          <div className="mp-row">
            <button type="submit" className="mp-chip-btn" disabled={!`${brand}${product}`.trim()}>Find it</button>
            <button type="button" className="mp-chip-btn" disabled={!`${brand}${product}`.trim()} onClick={typeIn}>Type it in</button>
          </div>
        </form>
      ) : null}
      {results ? (
        results.length ? (
          <>
            <p className="mt-3 text-base">Pick the closest match, or tap Type it in.</p>
            <ul className="mp-results">
              {results.map((c) => (
                <li key={`${c.upc}-${c.name}`}>
                  <button type="button" onClick={() => setDraft({ ...c, qty: count, source: "typed" })}>
                    <Photo src={c.photo} alt={c.name} />
                    <span className="mp-prod-text">
                      <span className="mp-prod-name">{c.name}</span>
                      <span className="mp-muted">{[c.size, c.kcalEach ? `${fmt(c.kcalEach)} kcal` : "No calories listed"].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-3 text-base">Nothing matched. Tap Type it in to add it with your own numbers.</p>
        )
      ) : null}
    </Sheet>
  );
}

function Confirm({ draft, setDraft, onSave, onBack }: { draft: Draft; setDraft: (d: Draft) => void; onSave: (final: Draft) => Promise<void>; onBack: () => void }) {
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [picked, setPicked] = useState(draft.nutrition === "off");
  const set = (patch: Partial<Draft>, mine = true) => setDraft({ ...draft, ...patch, ...(mine && ("kcalEach" in patch || "gramsEach" in patch) ? { nutrition: "mine" as const } : {}) });
  const numIn = (v: string) => Math.max(0, Number(v.replace(/[^\d.]/g, "")) || 0);
  return (
    <div className="mp-confirm">
      <div className="flex items-center gap-3">
        <Photo src={draft.photo} alt={draft.name || "Product"} big />
        <div className="min-w-0">
          <p className="mp-prod-name">{draft.name || "New product"}</p>
          <p className="mp-muted">{draft.nutrition === "off" ? "Data from Open Food Facts" : draft.nutrition === "mine" ? "Your numbers" : "Estimate"}</p>
        </div>
      </div>
      {draft.doubt ? <p className="mp-note">{draft.doubt}</p> : null}
      <label className="pv-label" htmlFor="pv-c-name">Product name</label>
      <input id="pv-c-name" className="field" value={draft.name} onChange={(e) => set(picked ? { name: e.target.value } : { name: e.target.value, sub: guessSub(e.target.value) }, false)} />
      <label className="pv-label" htmlFor="pv-c-size">Package size (optional)</label>
      <input id="pv-c-size" className="field" value={draft.size} placeholder="20 lb bag" onChange={(e) => set({ size: e.target.value }, false)} />
      <label className="pv-label" htmlFor="pv-c-qty">How many</label>
      <input id="pv-c-qty" className="field pv-qty" inputMode="numeric" value={String(draft.qty)} onChange={(e) => set({ qty: Math.max(0, Math.round(numIn(e.target.value))) }, false)} />
      <label className="pv-label" htmlFor="pv-c-place">Where it goes</label>
      <PlaceSelect id="pv-c-place" value={draft.sub} onChange={(sub) => { setPicked(true); set({ sub }, false); }} />
      <label className="pv-label" htmlFor="pv-c-kcal">Calories in one package</label>
      <input id="pv-c-kcal" className="field pv-qty" inputMode="decimal" value={draft.kcalEach ? String(Math.round(draft.kcalEach)) : ""} placeholder="From the label: calories a serving × servings" onChange={(e) => set({ kcalEach: numIn(e.target.value) })} />
      <fieldset className="pv-grams">
        <legend className="pv-label">Grams in one package (optional)</legend>
        {MACRO_NAMES.map((name, i) => (
          <label key={name} className="pv-gram">
            <span style={{ color: MACRO_COLORS[i], fontWeight: 700 }}>{name}</span>
            <input
              className="field"
              inputMode="decimal"
              aria-label={`${name} grams in one package`}
              value={draft.gramsEach[i] ? String(Math.round(draft.gramsEach[i])) : ""}
              onChange={(e) => {
                const g = [...draft.gramsEach] as Grams;
                g[i] = numIn(e.target.value);
                set({ gramsEach: g });
              }}
            />
          </label>
        ))}
      </fieldset>
      {!draft.kcalEach ? <p className="mp-muted">Without calories, this product is listed but doesn&apos;t count toward the totals yet.</p> : null}
      {error ? <p className="mp-note" role="alert">{error}</p> : null}
      <div className="mp-row">
        <button
          type="button"
          className="mp-scan-btn"
          disabled={saving || !draft.name.trim() || draft.qty <= 0}
          onClick={async () => {
            setSaving(true);
            setError("");
            try {
              // Grams left blank: estimate them from the calories and the place's usual mix.
              let final = draft;
              if (draft.kcalEach && !draft.gramsEach.some(Boolean)) {
                const found = subById(draft.sub);
                final = { ...draft, gramsEach: gramsFromKcal(draft.kcalEach, MACRO_MIX[found?.macro.id ?? "mixed"]), nutrition: draft.nutrition === "mine" ? "est" : draft.nutrition };
              }
              await onSave(final);
            } catch (e) {
              setError((e as Error).message);
              setSaving(false);
            }
          }}
          data-testid="pantry-save"
        >
          {saving ? "Saving…" : `Add ${draft.qty || 0} to the inventory`}
        </button>
        <button type="button" className="mp-chip-btn" onClick={onBack}>Back</button>
      </div>
    </div>
  );
}

type LineState = { add: boolean; name: string; qty: string; sub: string; kcal: string; picked: boolean };

function ReceiptSheet({
  householdId,
  lines,
  listByKey,
  onClose,
  onDone,
}: {
  householdId: string;
  lines: ReceiptLineToCheck[];
  listByKey: Map<string, ListLine>;
  onClose: () => void;
  onDone: (added: PantryItem[], skipped: number, doneIds: string[]) => void;
}) {
  const [state, setState] = useState<Record<string, LineState>>(() =>
    Object.fromEntries(
      lines.map((l) => {
        const listed = l.matchedKey ? listByKey.get(l.matchedKey) : undefined;
        return [l.additionId, { add: l.food, name: l.name, qty: String(l.qty), sub: listed?.sub ?? guessSub(l.name), kcal: listed ? String(Math.round(listed.kcalPack)) : "", picked: Boolean(listed) }];
      }),
    ),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const receipts = useMemo(() => {
    const groups = new Map<string, ReceiptLineToCheck[]>();
    for (const l of lines) groups.set(l.receiptId, [...(groups.get(l.receiptId) ?? []), l]);
    return [...groups.values()];
  }, [lines]);
  const ticked = lines.filter((l) => state[l.additionId]?.add).length;
  const patch = (id: string, p: Partial<LineState>) => setState((s) => ({ ...s, [id]: { ...s[id], ...p } }));

  return (
    <Sheet title="Check receipt items" onClose={onClose}>
      <p className="text-base leading-relaxed">
        Tick each item that is for the stockpile, and fix any name the receipt reader got wrong. Nothing is saved until you tap Save. Lines you leave unticked are marked as not for the stockpile.
      </p>
      {receipts.map((group) => (
        <div key={group[0].receiptId} className="mp-list">
          <p className="font-semibold">{[group[0].store || "Receipt", group[0].date].filter(Boolean).join(" · ")}</p>
          <ul>
            {group.map((l) => {
              const st = state[l.additionId];
              const listed = l.matchedKey ? listByKey.get(l.matchedKey) : undefined;
              return (
                <li key={l.additionId} className="pv-line" data-testid="receipt-line">
                  <label className="pv-tick">
                    <input type="checkbox" checked={st.add} onChange={(e) => patch(l.additionId, { add: e.target.checked })} />
                    <span>For the stockpile</span>
                  </label>
                  <label className="pv-label" htmlFor={`pv-l-${l.additionId}`}>Item</label>
                  <input id={`pv-l-${l.additionId}`} className="field" value={st.name} onChange={(e) => patch(l.additionId, st.picked ? { name: e.target.value } : { name: e.target.value, sub: guessSub(e.target.value) })} />
                  {l.flagged ? <p className="mp-note">The receipt reader wasn&apos;t sure about this line. Check the name.</p> : null}
                  {st.add ? (
                    <div className="pv-line-grid">
                      <label className="pv-gram">
                        <span className="pv-label">How many</span>
                        <input className="field" inputMode="numeric" value={st.qty} onChange={(e) => patch(l.additionId, { qty: e.target.value.replace(/[^\d.]/g, "") })} />
                      </label>
                      <label className="pv-gram">
                        <span className="pv-label">Calories each</span>
                        <input className="field" inputMode="numeric" value={st.kcal} placeholder="Optional" onChange={(e) => patch(l.additionId, { kcal: e.target.value.replace(/[^\d.]/g, "") })} />
                      </label>
                      <label className="pv-gram pv-wide">
                        <span className="pv-label">Where it goes</span>
                        <PlaceSelect id={`pv-p-${l.additionId}`} value={st.sub} onChange={(sub) => patch(l.additionId, { sub, picked: true })} />
                      </label>
                    </div>
                  ) : null}
                  {listed ? <p className="mp-muted">Already counted on the food list as {listed.name}, so it won&apos;t be counted twice.</p> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {error ? <p className="mp-note" role="alert">{error}</p> : null}
      <div className="mp-row">
        <button
          type="button"
          className="mp-scan-btn"
          disabled={saving}
          data-testid="receipt-save"
          onClick={async () => {
            setSaving(true);
            setError("");
            try {
              const decisions = lines.map((l) => {
                const st = state[l.additionId];
                if (!st.add) return { additionId: l.additionId, add: false };
                const kcal = Number(st.kcal) || 0;
                const found = subById(st.sub);
                return {
                  additionId: l.additionId,
                  add: true,
                  qty: Number(st.qty) || 0,
                  item: { name: st.name, sub: st.sub, kcalEach: kcal, gramsEach: gramsFromKcal(kcal, MACRO_MIX[found?.macro.id ?? "mixed"]), nutrition: "est" },
                };
              });
              if (decisions.some((d) => d.add && (!("item" in d) || !d.item?.name.trim() || !d.qty))) {
                setError("Each ticked item needs a name and a count above zero.");
                setSaving(false);
                return;
              }
              const res = await post(householdId, { action: "receipt", decisions });
              const errors = (res.errors as string[]) ?? [];
              if (errors.length) setError(errors[0]);
              onDone((res.added as PantryItem[]) ?? [], Number(res.skipped ?? 0), lines.map((l) => l.additionId));
            } catch (e) {
              setError((e as Error).message);
              setSaving(false);
            }
          }}
        >
          {saving ? "Saving…" : ticked ? `Save ${ticked === 1 ? "1 item" : `${ticked} items`} to the inventory` : "Save (nothing ticked)"}
        </button>
        <button type="button" className="mp-chip-btn" onClick={onClose}>Check later</button>
      </div>
    </Sheet>
  );
}

function Scanner({ onCode, upc, setUpc }: { onCode: (code: string) => void; upc: string; setUpc: (v: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [status, setStatus] = useState("Starting the camera…");
  const handler = useRef(onCode);
  useEffect(() => {
    handler.current = onCode;
  }, [onCode]);
  useEffect(() => {
    let stop = () => {};
    let done = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("no camera");
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        stop = () => stream.getTracks().forEach((t) => t.stop());
        if (!video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        setStatus("Point the camera at the barcode.");
        const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
        if (Detector) {
          const detector = new Detector({ formats: ["upc_a", "upc_e", "ean_13", "ean_8"] });
          const tick = async () => {
            if (done || !video.current) return;
            const found = await detector.detect(video.current).catch(() => []);
            if (found[0]?.rawValue) {
              done = true;
              stop();
              handler.current(found[0].rawValue);
              return;
            }
            window.setTimeout(tick, 250);
          };
          void tick();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const reader = new BrowserMultiFormatReader();
          const controls = await reader.decodeFromVideoElement(video.current, (result) => {
            if (result && !done) {
              done = true;
              controls.stop();
              stop();
              handler.current(result.getText());
            }
          });
          const prev = stop;
          stop = () => {
            controls.stop();
            prev();
          };
        }
      } catch {
        setStatus("The camera isn't available here. Type the numbers under the barcode instead.");
      }
    })();
    return () => {
      done = true;
      stop();
    };
  }, []);
  return (
    <div className="mp-scan">
      <video ref={video} className="mp-video" muted playsInline />
      <p className="mp-muted" role="status">{status}</p>
      <form className="mp-upc" onSubmit={(e) => { e.preventDefault(); if (upc.trim()) onCode(upc.trim()); }}>
        <input className="field" inputMode="numeric" placeholder="Or type the UPC" value={upc} onChange={(e) => setUpc(e.target.value)} aria-label="UPC" />
        <button type="submit" className="mp-chip-btn">Look up</button>
      </form>
    </div>
  );
}
