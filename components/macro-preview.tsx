"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TIER_HINT } from "@/lib/tier-labels";
import { DEMO_RECEIPT, DEMO_RECEIPT_LINES } from "@/lib/macro-demo-receipt";
import { DEMO_PEOPLE, householdNeeds, peopleFromAnswers, type PersonInput } from "@/lib/household-needs";
import {
  MACROS,
  PLAN,
  SAMPLE_ON_HAND,
  SUPPLY_GROUPS,
  GRAMS_YEAR,
  PLAN_KCAL_YEAR,
  SERVINGS_YEAR,
  type NeedsGoal,
  servingsEach,
  fmt,
  guessSub,
  pct,
  plural,
  subById,
  totals,
  type Grams,
  type LogEntry,
  type Member,
  type Product,
  type ReceiptLine,
} from "@/lib/macro-demo";

/* Preview only. Everything lives in this browser (localStorage). Nothing is sent to your household's lists. */

const STORE = "drp-macro-preview-v2";
type LineState = { checked: boolean; saved: boolean; name: string; qty: number; size: string; price: number; sub: string };
/** A household's own entry for a barcode Open Food Facts lacks (or gets wrong). Keyed by UPC so the next scan is instant. */
type CustomProduct = {
  upc: string;
  brand: string;
  product: string;
  flavor: string;
  size: string;
  servings: number;
  perServing: { kcal: number; carbs: number; protein: number; fat: number };
  sub: string;
  labelPhoto: string | null;
  by: Member;
  at: number;
};
type Saved = { products: Product[]; lines: Record<string, LineState>; owned: string[]; member: Member; open: string | null; custom: Record<string, CustomProduct>; people: PersonInput[] };

const initialLines = (): Record<string, LineState> =>
  Object.fromEntries(
    DEMO_RECEIPT_LINES.map((line) => [line.id, { checked: false, saved: false, name: line.name, qty: line.qty, size: line.size, price: line.price, sub: line.sub }]),
  );
const initial = (): Saved => ({ products: SAMPLE_ON_HAND, lines: initialLines(), owned: [], member: "Adult 1", open: "food", custom: {}, people: DEMO_PEOPLE });

type Candidate = {
  key: string;
  name: string;
  size: string;
  unit: string;
  kcalEach: number;
  gramsEach: Grams;
  /** Label servings per package, when known. */
  servingsEach?: number;
  nutrition: "off" | "est" | "mine";
  photo: string | null;
  photoSource?: string | null;
  upc?: string | null;
  sub: string;
  source: string;
  /** Set when Open Food Facts has the barcode but the numbers look missing or wrong. */
  doubt?: string;
};

const DATA_NOTE = { off: "Data from Open Food Facts", mine: "Your entry", est: "Estimate" } as const;
const customName = (c: CustomProduct) => [c.brand, c.product, c.flavor].map((t) => t.trim()).filter(Boolean).join(" ");
function customCandidate(c: CustomProduct): Candidate {
  const n = c.servings || 1;
  return {
    key: `mine:${c.upc}`,
    name: customName(c) || "Unnamed product",
    size: c.size || "size unknown",
    unit: "each",
    kcalEach: Math.round(c.perServing.kcal * n),
    gramsEach: [c.perServing.carbs * n, c.perServing.protein * n, c.perServing.fat * n],
    servingsEach: n,
    nutrition: "mine",
    photo: c.labelPhoto,
    photoSource: null,
    upc: c.upc,
    sub: c.sub,
    source: DATA_NOTE.mine,
  };
}

const MACRO_COLORS = ["var(--mp-carb)", "var(--mp-prot)", "var(--mp-fat)"];
const MACRO_NAMES = ["Carbs", "Protein", "Fat"];
const pathLabel = (sub: string) => {
  const found = subById(sub);
  return found ? `Food › ${found.macro.label} › ${found.sub.label}` : "Food";
};
const sv = (n: number) => (Number.isInteger(n) ? fmt(n) : n.toFixed(1));
const money = (n: number) => `$${n.toFixed(2)}`;

function Bar({ value, color = "var(--copper)", label }: { value: number | null; color?: string; label?: string }) {
  const width = value === null ? 0 : Math.max(0, Math.min(100, value));
  return (
    <span className="mp-bar" role="img" aria-label={label ?? (value === null ? "No goal" : `${value}%`)}>
      <span style={{ width: `${width}%`, background: color }} />
    </span>
  );
}
const pctText = (value: number | null) => (value === null ? "No goal" : `${value}%`);

function Photo({ src, alt }: { src: string | null | undefined; alt: string }) {
  if (!src) {
    return (
      <span className="mp-photo mp-photo-none" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26"><path fill="currentColor" d="M5 7h14l-1.2 12.2A2 2 0 0 1 15.8 21H8.2a2 2 0 0 1-2-1.8L5 7Zm3-4h8l1 3H7l1-3Z" /></svg>
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="mp-photo" src={src} alt={alt} loading="lazy" />;
}

function Ring({ value }: { value: number | null }) {
  const p = value === null ? 0 : Math.max(0, Math.min(100, value));
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <svg className="mp-ring" viewBox="0 0 110 110" aria-hidden="true">
      <circle cx="55" cy="55" r={r} fill="none" stroke="var(--mp-track)" strokeWidth="12" />
      <circle cx="55" cy="55" r={r} fill="none" stroke="var(--copper)" strokeWidth="12" strokeDasharray={`${(p / 100) * c} ${c}`} strokeLinecap="round" transform="rotate(-90 55 55)" />
      <text x="55" y="62" textAnchor="middle" className="mp-ring-text">{pctText(value)}</text>
    </svg>
  );
}

// ---------- Open Food Facts (read-only, public, no key) ----------

function checkDigit(d: string) {
  let s = 0;
  [...d].reverse().forEach((ch, i) => (s += Number(ch) * (i % 2 === 0 ? 3 : 1)));
  return String((10 - (s % 10)) % 10);
}
function upcVariants(raw: string): string[] {
  const u = raw.replace(/\D/g, "");
  const out = [u];
  if (u.length === 12) out.push(u.slice(0, 11) + checkDigit(u.slice(0, 11)));
  if (u.length === 11) out.push(u + checkDigit(u));
  return [...new Set(out)].filter(Boolean);
}
type OffProduct = { code?: string; product_name?: string; brands?: string | string[]; quantity?: string; product_quantity?: number | string; serving_quantity?: number | string; image_front_small_url?: string; nutriments?: Record<string, number> };
function fromOff(p: OffProduct, source: string): Candidate {
  const n = p.nutriments ?? {};
  const brand = Array.isArray(p.brands) ? p.brands.join(", ") : p.brands ?? "";
  const cleanBrand = brand.replace(/^xx:/, "").split(",")[0]?.trim() ?? "";
  const rawName = (p.product_name ?? "").trim();
  const squash = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const tidy = (t: string) => (t === t.toUpperCase() ? t.toLowerCase().replace(/\b[a-z]/g, (ch) => ch.toUpperCase()) : t);
  const hasBrand = !cleanBrand || squash(rawName).includes(squash(cleanBrand));
  const name = tidy([hasBrand ? "" : cleanBrand, rawName].filter(Boolean).join(" ").trim()) || "Unnamed product";
  const grams = Number(p.product_quantity) || Number(p.serving_quantity) || 0;
  const perPack = Number(p.product_quantity) && Number(p.serving_quantity) ? Math.round((Number(p.product_quantity) / Number(p.serving_quantity)) * 2) / 2 : 0;
  const k100 = Number(n["energy-kcal_100g"]);
  let kcal = 0;
  let g: Grams = [0, 0, 0];
  let nutrition: "off" | "est" = "est";
  let perServing = false;
  if (grams && k100 && k100 < 900) {
    kcal = Math.round((k100 * grams) / 100);
    g = [((n.carbohydrates_100g ?? 0) * grams) / 100, ((n.proteins_100g ?? 0) * grams) / 100, ((n.fat_100g ?? 0) * grams) / 100];
    nutrition = "off";
  } else if (Number(n["energy-kcal_serving"])) {
    kcal = Math.round(Number(n["energy-kcal_serving"]));
    g = [n.carbohydrates_serving ?? 0, n.proteins_serving ?? 0, n.fat_serving ?? 0];
    nutrition = "off";
    perServing = true;
  }
  return {
    key: `off:${p.code}`,
    name,
    size: p.quantity ? String(p.quantity) : perServing ? "1 serving" : "size unknown",
    unit: "each",
    kcalEach: kcal,
    gramsEach: g,
    servingsEach: perPack || (kcal ? 1 : undefined),
    nutrition,
    photo: p.image_front_small_url ?? null,
    photoSource: p.code ? `https://world.openfoodfacts.org/product/${p.code}` : null,
    upc: p.code ?? null,
    sub: guessSub(`${name} ${p.quantity ?? ""}`),
    source,
    doubt: !kcal
      ? "Open Food Facts has no calories for this one."
      : k100 > 900
        ? "These calories look wrong (over 900 per 100 g)."
        : !Number(p.product_quantity)
          ? "Open Food Facts doesn't list the package size, so this counts as one serving."
          : Number(p.serving_quantity) > Number(p.product_quantity)
            ? "The package size looks wrong: it's smaller than one serving."
            : undefined,
  };
}
const OFF_FIELDS = "code,product_name,brands,quantity,product_quantity,serving_quantity,image_front_small_url,nutriments";
async function lookupUpc(raw: string, custom: Record<string, CustomProduct>): Promise<{ c: Candidate | null; code: string }> {
  const variants = upcVariants(raw);
  for (const code of variants) if (custom[code]) return { c: customCandidate(custom[code]), code };
  const local = DEMO_RECEIPT_LINES.find((line) => variants.some((v) => v === line.upc || v === line.offCode));
  for (const code of variants) {
    try {
      const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`);
      if (!res.ok) continue;
      const data = (await res.json()) as { status?: number; product?: OffProduct };
      if (data.status === 1 && data.product) {
        const found = fromOff(data.product, DATA_NOTE.off);
        // Use the photo saved with this preview when Open Food Facts has none.
        return { c: { ...found, photo: found.photo ?? local?.photo ?? null }, code };
      }
    } catch {
      break;
    }
  }
  return { c: null, code: variants[variants.length - 1] ?? raw };
}
async function searchOff(q: string): Promise<Candidate[]> {
  const res = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=8&fields=${OFF_FIELDS}`);
  if (!res.ok) return [];
  const data = (await res.json()) as { hits?: OffProduct[] };
  const found = (data.hits ?? []).filter((hit) => hit.product_name).map((hit) => fromOff(hit, DATA_NOTE.off));
  // Products with calories and a photo first: those can be logged without typing anything.
  const score = (c: Candidate) => (c.kcalEach ? 2 : 0) + (c.photo ? 1 : 0);
  return found.sort((a, b) => score(b) - score(a));
}

// ---------- the page ----------

export function MacroPreview() {
  const [state, setState] = useState<Saved>(initial);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<"inventory" | "receipt" | "household">("inventory");
  const [openMacro, setOpenMacro] = useState<string | null>("carbs");
  const [openSub, setOpenSub] = useState<string | null>(null);
  const [openChip, setOpenChip] = useState<string | null>(null);
  const [filters, setFilters] = useState(false);
  const [owned, setOwnedFilter] = useState<"all" | "have" | "need">("all");
  const [adding, setAdding] = useState(false);
  const [picker, setPicker] = useState<{ current: string; suggested: string; onPick: (sub: string) => void } | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: Saved } | null>(null);
  const [lastSave, setLastSave] = useState<{ kcal: number; grams: Grams; count: number } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORE);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (raw) setState({ ...initial(), ...(JSON.parse(raw) as Saved) });
    } catch {}
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) window.localStorage.setItem(STORE, JSON.stringify(state));
  }, [state, ready]);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Signed in: the targets use the signed-in household's questionnaire answers (members-only API).
  const [realPeople, setRealPeople] = useState<PersonInput[] | null>(null);
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((me: { user?: { householdId?: string } } | null) =>
        me?.user?.householdId ? fetch(`/api/households/${encodeURIComponent(me.user.householdId)}/profile`, { credentials: "include" }) : null)
      .then((response) => (response && response.ok ? response.json() : null))
      .then((body: { answers?: Record<string, unknown> } | null) => {
        const found = body ? peopleFromAnswers(body.answers ?? {}) : [];
        if (found.length) setRealPeople(found);
      })
      .catch(() => undefined);
  }, []);

  const { products, lines, member } = state;
  const people = realPeople ?? (state.people?.length ? state.people : DEMO_PEOPLE);
  const needs = useMemo(() => householdNeeds(people), [people]);
  const goal = useMemo<NeedsGoal>(
    () => (needs.anyEntered ? { kcalYear: needs.kcalYear, gramsYear: needs.gramsYear, servingsYear: needs.servingsYear } : { kcalYear: PLAN_KCAL_YEAR, gramsYear: GRAMS_YEAR, servingsYear: SERVINGS_YEAR }),
    [needs],
  );
  const ownedSet = useMemo(() => new Set(state.owned), [state.owned]);
  const all = useMemo(() => totals(null, products, goal), [products, goal]);

  const setOpen = (id: string | null) => setState((s) => ({ ...s, open: s.open === id ? null : id }));
  const logProduct = useCallback(
    (c: Candidate, qty: number, how: LogEntry["how"]) => {
      setState((s) => {
        const before = s;
        const entry: LogEntry = { by: s.member, at: Date.now(), delta: qty, how };
        const match = s.products.find((p) => (c.upc && p.upc === c.upc) || (p.name === c.name && p.size === c.size));
        const nextProducts = match
          ? s.products.map((p) => (p === match ? { ...p, name: c.name, size: c.size, kcalEach: c.kcalEach, gramsEach: c.gramsEach, servingsEach: c.servingsEach ?? p.servingsEach, nutrition: c.nutrition, photo: c.photo ?? p.photo, qty: p.qty + qty, sub: c.sub, log: [...p.log, entry] } : p))
          : [
              ...s.products,
              {
                id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
                name: c.name,
                qty,
                unit: c.unit,
                size: c.size,
                kcalEach: c.kcalEach,
                gramsEach: c.gramsEach,
                servingsEach: c.servingsEach,
                sub: c.sub,
                nutrition: c.nutrition,
                photo: c.photo,
                photoSource: c.photoSource,
                upc: c.upc,
                log: [entry],
              },
            ];
        setToast({ text: `Added ${qty} × ${c.name} (${fmt(c.kcalEach * qty)} kcal).`, undo: before });
        setLastSave({ kcal: c.kcalEach * qty, grams: [c.gramsEach[0] * qty, c.gramsEach[1] * qty, c.gramsEach[2] * qty], count: qty });
        return { ...s, products: nextProducts, open: "food" };
      });
      const found = subById(c.sub);
      if (found) {
        setOpenMacro(found.macro.id);
        setOpenSub(c.sub);
      }
    },
    [],
  );
  const bump = (id: string, delta: number) =>
    setState((s) => ({
      ...s,
      products: s.products
        .map((p) => (p.id === id ? { ...p, qty: Math.max(0, p.qty + delta), log: [...p.log, { by: s.member, at: Date.now(), delta, how: "quick" as const }] } : p))
        .filter((p) => p.qty > 0),
    }));

  const recent = useMemo(() => {
    const seen = new Set<string>();
    return [...products]
      .filter((p) => p.log.length)
      .sort((a, b) => b.log[b.log.length - 1].at - a.log[a.log.length - 1].at)
      .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
      .slice(0, 4);
  }, [products]);
  const frequent = useMemo(() => [...products].sort((a, b) => b.log.length - a.log.length || b.qty - a.qty).slice(0, 4), [products]);

  // ---------- receipt ----------
  const lineSum = DEMO_RECEIPT_LINES.reduce((sum, line) => sum + (lines[line.id]?.price ?? line.price), 0);
  const gap = Math.round((DEMO_RECEIPT.subtotal - lineSum) * 100) / 100;
  const checked = DEMO_RECEIPT_LINES.filter((line) => lines[line.id]?.checked && !lines[line.id]?.saved);
  const suggestedOpen = DEMO_RECEIPT_LINES.filter((line) => line.suggested && !lines[line.id]?.saved);
  const setLine = (id: string, patch: Partial<LineState>) => setState((s) => ({ ...s, lines: { ...s.lines, [id]: { ...s.lines[id], ...patch } } }));
  function saveChecked() {
    if (!checked.length) return;
    setState((s) => {
      const before = s;
      let next = [...s.products];
      let kcal = 0;
      const grams: Grams = [0, 0, 0];
      let count = 0;
      for (const line of checked) {
        const st = s.lines[line.id];
        const entry: LogEntry = { by: s.member, at: Date.now(), delta: st.qty, how: "receipt" };
        kcal += line.kcalEach * st.qty;
        for (let i = 0; i < 3; i++) grams[i] += (line.gramsEach[i] ?? 0) * st.qty;
        count += st.qty;
        const match = next.find((p) => p.upc && p.upc === (line.offCode ?? line.upc));
        if (match) next = next.map((p) => (p === match ? { ...p, qty: p.qty + st.qty, log: [...p.log, entry] } : p));
        else
          next.push({
            id: `rc-${line.id}`,
            name: st.name,
            qty: st.qty,
            unit: line.unit,
            size: st.size,
            kcalEach: line.kcalEach,
            gramsEach: [line.gramsEach[0] ?? 0, line.gramsEach[1] ?? 0, line.gramsEach[2] ?? 0],
            sub: st.sub,
            nutrition: line.nutrition === "off" ? "off" : "est",
            photo: line.photo,
            photoSource: line.photoSource,
            upc: line.offCode ?? line.upc,
            log: [entry],
          });
      }
      const nextLines = { ...s.lines };
      for (const line of checked) nextLines[line.id] = { ...nextLines[line.id], saved: true, checked: false };
      setToast({ text: `Saved ${plural(count, "item", "items")} from the receipt (${fmt(kcal)} kcal).`, undo: before });
      setLastSave({ kcal, grams, count });
      return { ...s, products: next, lines: nextLines, open: "food" };
    });
    setTab("inventory");
    setOpenMacro(null);
    setOpenSub(null);
    window.scrollTo({ top: 0 });
  }

  const cover = useMemo(() => {
    const byKcal = all.have / needs.kcalDay;
    const byProtein = all.gHave[1] / needs.gramsDay[1];
    return byProtein < byKcal ? { days: byProtein, by: "protein" } : { days: byKcal, by: "calories" };
  }, [all, needs]);

  return (
    <div className="mp">
      <header className="mp-head">
        <p className="mp-brand">Project Blue Ridge Readiness · Demo household</p>
        <h1 className="mp-title">{tab === "household" ? "Household" : "Inventory"}</h1>
        <p className="mp-demo">Preview with demo data. Nothing here is saved to your household&apos;s lists.</p>
      </header>

      <div className="mp-viewtabs" role="tablist" aria-label="Preview screens">
        <button type="button" role="tab" aria-selected={tab === "inventory"} data-on={tab === "inventory"} onClick={() => setTab("inventory")}>Inventory</button>
        <button type="button" role="tab" aria-selected={tab === "household"} data-on={tab === "household"} onClick={() => setTab("household")}>Household form</button>
      </div>

      {tab === "household" && realPeople ? (
        <main className="mp-main">
          <section style={{ padding: 16, border: "2px solid var(--ink)", background: "var(--card)" }}>
            <p>You are signed in, so the targets use your household&apos;s real answers. Change weight, height, sex and activity level on the Profile page.</p>
            <a className="mp-chip-btn mp-wide" style={{ display: "flex", alignItems: "center", justifyContent: "center", marginTop: 12 }} href="/h/demo/profile">Open the Profile page</a>
          </section>
        </main>
      ) : tab === "household" ? (
        <HouseholdForm
          people={people}
          needs={needs}
          goal={goal}
          onChange={(next) => setState((s) => ({ ...s, people: next }))}
          onBack={() => { setTab("inventory"); window.scrollTo({ top: 0 }); }}
        />
      ) : tab === "inventory" ? (
        <main className="mp-main">
          <div className="mp-filterbar">
            <button type="button" className="mp-filters-btn" aria-expanded={filters} onClick={() => setFilters((v) => !v)}>
              Filters{owned !== "all" ? " · 1 on" : ""}
            </button>
          </div>
          {filters ? (
            <div className="mp-filters">
              <label>
                Already owned
                <select className="field" value={owned} onChange={(e) => setOwnedFilter(e.target.value as typeof owned)}>
                  <option value="all">All</option>
                  <option value="have">Have it</option>
                  <option value="need">Still need</option>
                </select>
              </label>
              <label>
                Season
                <select className="field" defaultValue="all"><option value="all">All</option><option>Winter</option><option>Summer</option></select>
              </label>
              <label>
                Tier
                <select className="field" defaultValue="all"><option value="all">All</option><option value="essential">1. Buy first</option><option value="next_tier">2. Buy next</option><option value="full_self_sufficiency">3. Buy later</option></select>
              </label>
              <p className="mp-muted mp-small" style={{ gridColumn: "1 / -1" }}>{TIER_HINT}</p>
              <label>
                On sale
                <select className="field" defaultValue="all"><option value="all">All</option><option>On sale now</option></select>
              </label>
            </div>
          ) : null}

          {/* FOOD */}
          <section className="mp-group" data-open={state.open === "food"}>
            <button type="button" className="mp-card" aria-expanded={state.open === "food"} onClick={() => setOpen("food")}>
              <span className="mp-card-text">
                <span className="mp-card-title">Food</span>
                <span className="mp-card-sub">
                  {plural(MACROS.length, "macro group", "macro groups")} · {pctText(pct(all.have, all.need))}
                </span>
                <Bar value={pct(all.have, all.need)} />
              </span>
              <span className="mp-toggle" aria-hidden="true">{state.open === "food" ? "−" : "+"}</span>
            </button>
            {state.open === "food" ? (
              <div className="mp-panel">
                <div className="mp-summary">
                  <div className="mp-summary-top">
                    <Ring value={pct(all.have, all.need)} />
                    <div>
                      <p className="mp-big">{fmt(all.have)} kcal</p>
                      <p className="mp-muted">of {fmt(all.need)} for the year</p>
                      <p className="mp-left">{fmt(Math.max(0, all.need - all.have))} kcal left</p>
                    </div>
                  </div>
                  <div className="mp-stats">
                    <div>
                      <p><b>Servings</b> <span>{pctText(pct(all.sHave, goal.servingsYear))} of year</span></p>
                      <Bar value={pct(all.sHave, goal.servingsYear)} color="var(--green)" />
                      <p className="mp-muted">{fmt(all.sHave)} of {fmt(goal.servingsYear)}</p>
                    </div>
                    <div>
                      <p><b>Days covered</b> <span>{pctText(pct(cover.days, 365))} of year</span></p>
                      <Bar value={pct(cover.days, 365)} color="var(--green)" />
                      <p className="mp-muted">{cover.days < 10 ? cover.days.toFixed(1) : fmt(cover.days)} days for everyone · limited by {cover.by}</p>
                    </div>
                  </div>
                  {lastSave ? (
                    <p className="mp-change">
                      Just added: +{fmt(lastSave.kcal)} kcal · Carbs +{fmt(lastSave.grams[0])} g · Protein +{fmt(lastSave.grams[1])} g · Fat +{fmt(lastSave.grams[2])} g
                    </p>
                  ) : null}
                  <div className="mp-macros">
                    {MACRO_NAMES.map((name, i) => {
                      const p = pct(all.gHave[i], all.gNeed[i]);
                      return (
                        <div key={name} className="mp-macro">
                          <p>
                            <b>{name}</b> <span>{pctText(p)}</span>
                          </p>
                          <Bar value={p} color={MACRO_COLORS[i]} label={`${name} ${pctText(p)}`} />
                          <p className="mp-muted">
                            {fmt(all.gHave[i])} of {fmt(all.gNeed[i])} g
                          </p>
                        </div>
                      );
                    })}
                  </div>
                  <ul className="mp-people" aria-label="Each person's targets">
                    {needs.people.map((person) => (
                      <li key={person.id}>
                        <p>
                          <b>{person.name}</b> <span className="mp-muted">{person.detail}</span>
                          <span className={`mp-src ${person.source === "default" ? "" : "mp-src-entered"}`} data-src={person.source === "default" ? "est" : "mine"}>{person.source === "default" ? "Default" : realPeople ? "From your answers" : "From household form"}</span>
                          <span className="mp-people-pct">{pctText(pct(cover.days, 365))}</span>
                        </p>
                        <Bar value={pct(cover.days, 365)} color="var(--copper)" label={`${person.name} ${pctText(pct(cover.days, 365))} of the year`} />
                        <p className="mp-muted mp-small">
                          {fmt(person.kcalDay)} kcal · {fmt(person.gramsDay[1])} g protein a day · {fmt(person.servingsDay * 365)} servings a year
                        </p>
                      </li>
                    ))}
                  </ul>
                  <p className="mp-muted mp-small">
                    {needs.allEntered
                      ? "Targets come from the weight, height and activity level in your household form."
                      : needs.anyEntered
                        ? "People marked Default still use the site's standard targets. Add their weight, height and activity level in the household form."
                        : "These are the site's default targets. Add weight, height and activity level in the household form to personalize them."}
                  </p>
                  <button type="button" className="mp-chip-btn mp-wide" onClick={() => { setTab("household"); window.scrollTo({ top: 0 }); }}>
                    Open the household form
                  </button>
                  <p className="mp-muted mp-small">Shared pantry: food is split by need, so everyone is covered for the same number of days.</p>
                </div>

                {MACROS.map((macro) => {
                  const t = totals(macro.subs.map((s) => s.id), products, goal);
                  const p = pct(t.have, t.need);
                  const open = openMacro === macro.id;
                  return (
                    <div key={macro.id} className="mp-sub-group" data-open={open}>
                      <button type="button" className="mp-card mp-card-inner" aria-expanded={open} onClick={() => { setOpenMacro(open ? null : macro.id); setOpenSub(null); }}>
                        <span className="mp-card-text">
                          <span className="mp-card-title mp-card-title-sm">{macro.label}</span>
                          <span className="mp-card-sub">
                            {fmt(t.have)} of {fmt(t.need)} kcal · {pctText(p)}
                          </span>
                          <span className="mp-card-sub mp-card-sub2">
                            {fmt(t.sHave)} of {fmt(t.sNeed)} servings · {pctText(pct(t.sHave, t.sNeed))}
                          </span>
                          <Bar value={p} />
                        </span>
                        <span className="mp-toggle" aria-hidden="true">{open ? "−" : "+"}</span>
                      </button>
                      {open ? (
                        <>
                          <div className="mp-grid">
                            {macro.subs.map((sub) => {
                              const st = totals([sub.id], products, goal);
                              const sp = pct(st.have, st.need);
                              const count = products.filter((pr) => pr.sub === sub.id).length;
                              return (
                                <button key={sub.id} type="button" className="mp-tile" data-on={openSub === sub.id} aria-pressed={openSub === sub.id} onClick={() => setOpenSub(openSub === sub.id ? null : sub.id)}>
                                  <span className="mp-tile-name">{sub.label}</span>
                                  <span className="mp-tile-sub">{st.need ? `${pctText(sp)} kcal` : plural(count, "product", "products")}</span>
                                  <span className="mp-tile-sub mp-tile-sub2">{st.need ? `${fmt(st.sHave)} of ${fmt(st.sNeed)} servings` : `${plural(st.sHave, "serving", "servings")}, not on the plan`}</span>
                                  <Bar value={st.need ? sp : null} />
                                </button>
                              );
                            })}
                          </div>
                          {openSub && macro.subs.some((s) => s.id === openSub) ? (
                            <ProductList sub={openSub} products={products} onBump={bump} onClose={() => setOpenSub(null)} />
                          ) : null}
                        </>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </section>

          {/* Everything else, same accordion */}
          {SUPPLY_GROUPS.map((group) => {
            const items = group.chips.flatMap((c) => c.items);
            const have = items.filter((i) => ownedSet.has(i.key)).length;
            const open = state.open === group.id;
            return (
              <section key={group.id} className="mp-group" data-open={open}>
                <button type="button" className="mp-card" aria-expanded={open} onClick={() => { setOpen(group.id); setOpenChip(null); }}>
                  <span className="mp-card-text">
                    <span className="mp-card-title">{group.label}</span>
                    <span className="mp-card-sub">
                      {plural(group.chips.length, "category", "categories")} · {pctText(pct(have, items.length))}
                    </span>
                    <Bar value={pct(have, items.length)} />
                  </span>
                  <span className="mp-toggle" aria-hidden="true">{open ? "−" : "+"}</span>
                </button>
                {open ? (
                  <div className="mp-panel">
                    <div className="mp-grid">
                      {[...(group.chips.length > 1 && group.all ? [{ id: group.id, label: group.all, items }] : []), ...group.chips].map((chip) => {
                        const h = chip.items.filter((i) => ownedSet.has(i.key)).length;
                        const p = pct(h, chip.items.length);
                        return (
                          <button key={chip.id} type="button" className="mp-tile" data-on={openChip === chip.id} aria-pressed={openChip === chip.id} onClick={() => setOpenChip(openChip === chip.id ? null : chip.id)}>
                            <span className="mp-tile-name">{chip.label}</span>
                            <span className="mp-tile-sub">
                              {h} of {chip.items.length} · {pctText(p)}
                            </span>
                            <Bar value={p} />
                          </button>
                        );
                      })}
                    </div>
                    {openChip ? (
                      <SupplyList
                        title={`${group.label} › ${openChip === group.id ? group.all ?? group.label : group.chips.find((c) => c.id === openChip)?.label ?? ""}`}
                        items={(openChip === group.id ? items : group.chips.find((c) => c.id === openChip)?.items ?? []).filter((i) =>
                          owned === "all" ? true : owned === "have" ? ownedSet.has(i.key) : !ownedSet.has(i.key),
                        )}
                        owned={ownedSet}
                        onToggle={(key) => setState((s) => ({ ...s, owned: s.owned.includes(key) ? s.owned.filter((k) => k !== key) : [...s.owned, key] }))}
                        onClose={() => setOpenChip(null)}
                      />
                    ) : null}
                  </div>
                ) : null}
              </section>
            );
          })}
          <button type="button" className="mp-reset" onClick={() => { if (window.confirm("Reset the demo to the start?")) { setState(initial()); setLastSave(null); } }}>
            Reset demo
          </button>
        </main>
      ) : (
        <main className="mp-main">
          <section className="mp-receipt-head">
            <p className="mp-big">{DEMO_RECEIPT.store}</p>
            <p className="mp-muted">
              {DEMO_RECEIPT.date}, {DEMO_RECEIPT.time} · {plural(DEMO_RECEIPT.itemsSold, "item", "items")} · {DEMO_RECEIPT_LINES.length} lines
            </p>
            <label className="mp-upload">
              <input type="file" accept="image/*" capture="environment" onChange={() => setToast({ text: "This preview uses today's Walmart receipt. Reading a new photo comes with go-live." })} />
              Upload a receipt photo
            </label>
            <div className={`mp-check ${gap ? "warn" : "ok"}`} role="status">
              <p>
                Subtotal on the receipt: <b>{money(DEMO_RECEIPT.subtotal)}</b>
                <br />
                Lines below add up to: <b>{money(lineSum)}</b>
              </p>
              {gap ? (
                <p>
                  {money(Math.abs(gap))} {gap > 0 ? "short" : "over"}. One price was probably misread. Check Velveeta Mexican ($7.58) first.
                </p>
              ) : (
                <p>The lines match the subtotal.</p>
              )}
            </div>
            <p className="mp-muted">Nothing is checked yet. Check what&apos;s for the stockpile. Each UPC was checked against Open Food Facts to fix names and calories.</p>
            <div className="mp-row">
              <button type="button" className="mp-chip-btn" onClick={() => setState((s) => ({ ...s, lines: Object.fromEntries(Object.entries(s.lines).map(([id, l]) => [id, { ...l, checked: l.saved ? false : DEMO_RECEIPT_LINES.find((x) => x.id === id)!.suggested }])) }))}>
                Check the {suggestedOpen.length} shelf-stable lines
              </button>
              <button type="button" className="mp-chip-btn" onClick={() => setState((s) => ({ ...s, lines: Object.fromEntries(Object.entries(s.lines).map(([id, l]) => [id, { ...l, checked: false }])) }))}>
                Uncheck all
              </button>
            </div>
          </section>
          <ul className="mp-lines">
            {DEMO_RECEIPT_LINES.map((line) => (
              <ReceiptRow
                key={line.id}
                line={line}
                st={lines[line.id]}
                onChange={(patch) => setLine(line.id, patch)}
                onPick={() => setPicker({ current: lines[line.id].sub, suggested: line.sub, onPick: (sub) => setLine(line.id, { sub }) })}
              />
            ))}
          </ul>
        </main>
      )}

      <div className="mp-dock" role="toolbar" aria-label="Quick actions">
        <button type="button" className="mp-dock-side" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          ↑ Top
        </button>
        {tab === "receipt" ? (
          <button type="button" className="mp-dock-main" disabled={!checked.length} onClick={saveChecked}>
            {checked.length ? `Save ${plural(checked.length, "line", "lines")}` : "Check items"}
          </button>
        ) : (
          <button type="button" className="mp-dock-main" onClick={() => setAdding(true)}>
            Scan to add <span className="mp-premium">Premium</span>
          </button>
        )}
        <a className="mp-dock-side" href="#ask" onClick={(e) => { e.preventDefault(); setToast({ text: "Ask for help opens here in the real app." }); }}>
          Ask for help
        </a>
      </div>

      {toast ? (
        <div className="mp-toast" role="status">
          <span>{toast.text}</span>
          {toast.undo ? (
            <button type="button" onClick={() => { setState(toast.undo!); setToast(null); setLastSave(null); }}>
              Undo
            </button>
          ) : null}
        </div>
      ) : null}

      {adding ? (
        <AddFood
          member={member}
          recent={recent}
          frequent={frequent}
          owned={products}
          custom={state.custom}
          onCustom={(entry) => setState((s) => ({ ...s, custom: { ...s.custom, [entry.upc]: entry } }))}
          onClose={() => setAdding(false)}
          onQuick={(p) => logProduct({ key: p.id, name: p.name, size: p.size, unit: p.unit, kcalEach: p.kcalEach, gramsEach: p.gramsEach, servingsEach: p.servingsEach, nutrition: p.nutrition, photo: p.photo, upc: p.upc, sub: p.sub, source: "quick" }, 1, "quick")}
          onSave={(c, qty, how) => {
            logProduct(c, qty, how);
            setAdding(false);
          }}
          openPicker={(current, onPick) => setPicker({ current, suggested: current, onPick })}
        />
      ) : null}
      {picker ? <PathPicker {...picker} onClose={() => setPicker(null)} /> : null}
    </div>
  );
}

// ---------- product list in a food subcategory ----------

function ProductList({ sub, products, onBump, onClose }: { sub: string; products: Product[]; onBump: (id: string, d: number) => void; onClose: () => void }) {
  const mine = products.filter((p) => p.sub === sub);
  const plan = PLAN.filter((l) => l.sub === sub);
  return (
    <div className="mp-list">
      <div className="mp-crumb">
        <span>{pathLabel(sub)}</span>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      {mine.length ? (
        <ul>
          {mine.map((p) => {
            return (
              <li key={p.id} className="mp-prod">
                <Photo src={p.photo} alt={p.name} />
                <div className="mp-prod-text">
                  <p className="mp-prod-name">{p.name}</p>
                  <p className="mp-muted">
                    {plural(p.qty, singular(p.unit), p.unit)} · {p.size}
                  </p>
                  <p className="mp-prod-kcal">
                    {p.servingsEach ? "" : "About "}{plural(servingsEach(p) * p.qty, "serving", "servings")} · {fmt(p.kcalEach * p.qty)} kcal
                  </p>
                  <p className="mp-muted mp-small">
                    <span className="mp-src" data-src={p.nutrition}>{DATA_NOTE[p.nutrition]}</span>

                  </p>
                </div>
                <div className="mp-step" role="group" aria-label={`Change how many ${p.name}`}>
                  <button type="button" aria-label="One less" onClick={() => onBump(p.id, -1)}>−1</button>
                  <button type="button" aria-label="One more" onClick={() => onBump(p.id, 1)}>+1</button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mp-muted">Nothing on hand here yet.</p>
      )}
      {plan.length ? (
        <div className="mp-plan">
          <p className="mp-small"><b>On the plan</b></p>
          {plan.map((l) => (
            <p key={l.key} className="mp-small">
              {l.name}: {fmt(l.yearQty)} {l.unit} a year ({fmt(l.kcal)} kcal)
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
function singular(unit: string) {
  const map: Record<string, string> = { boxes: "box", cans: "can", jars: "jar", bags: "bag", pkgs: "pkg", bottles: "bottle", "2-packs": "2-pack", cartons: "carton", pouches: "pouch", loaves: "loaf", tubs: "tub", gallons: "gallon" };
  return map[unit] ?? unit;
}

function SupplyList({ title, items, owned, onToggle, onClose }: { title: string; items: Array<{ key: string; name: string }>; owned: Set<string>; onToggle: (key: string) => void; onClose: () => void }) {
  return (
    <div className="mp-list">
      <div className="mp-crumb">
        <span>
          {title} · {plural(items.length, "item", "items")}
        </span>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <ul>
        {items.map((item) => (
          <li key={item.key} className="mp-supply">
            <label>
              <input type="checkbox" checked={owned.has(item.key)} onChange={() => onToggle(item.key)} />
              <span>{item.name}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- receipt row ----------

function ReceiptRow({ line, st, onChange, onPick }: { line: ReceiptLine; st: LineState; onChange: (patch: Partial<LineState>) => void; onPick: () => void }) {
  const [edit, setEdit] = useState(false);
  return (
    <li className="mp-line" data-saved={st.saved} data-on={st.checked}>
      <label className="mp-line-check">
        <input type="checkbox" checked={st.checked} disabled={st.saved} onChange={(e) => onChange({ checked: e.target.checked })} />
        <span>{st.saved ? "Saved" : "For stockpile"}</span>
      </label>
      <div className="mp-line-main">
        <Photo src={line.photo} alt={st.name} />
        <div className="mp-prod-text">
          <p className="mp-prod-name">{st.name}</p>
          <p className="mp-muted">
            {plural(st.qty, singular(line.unit), line.unit)} · {st.size} · {money(st.price)}
          </p>
          <p className="mp-small mp-mono">Receipt: {line.line}</p>
        </div>
      </div>
      <p className="mp-small">
        <span className={line.suggested ? "mp-tag ok" : "mp-tag"}>{line.suggested ? "Suggested" : "Not suggested"}</span> {line.why}
      </p>
      {line.note ? <p className="mp-small mp-note">{line.note}</p> : null}
      <p className="mp-small">
        About {fmt(line.kcalEach)} kcal each{line.kcalEach ? ` · C ${fmt(line.gramsEach[0])} g · P ${fmt(line.gramsEach[1])} g · F ${fmt(line.gramsEach[2])} g` : ""} · {line.nutrition === "off" ? "Open Food Facts" : "estimate"}
      </p>
      <button type="button" className="mp-path" onClick={onPick} disabled={st.saved}>
        <span>{pathLabel(st.sub)}</span>
        <span className="mp-path-change">{st.sub === line.sub ? "Suggested · Change" : "Change"}</span>
      </button>
      {!st.saved ? (
        <button type="button" className="mp-link" aria-expanded={edit} onClick={() => setEdit((v) => !v)}>
          {edit ? "Done editing" : "Edit name, quantity, size or price"}
        </button>
      ) : null}
      {edit && !st.saved ? (
        <div className="mp-edit">
          <label>
            Name
            <input className="field" value={st.name} onChange={(e) => onChange({ name: e.target.value })} />
          </label>
          <div className="mp-edit-row">
            <label>
              Quantity
              <input className="field" type="number" min={1} inputMode="numeric" value={st.qty} onChange={(e) => onChange({ qty: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
            <label>
              Price
              <input className="field" type="number" step="0.01" inputMode="decimal" value={st.price} onChange={(e) => onChange({ price: Number(e.target.value) || 0 })} />
            </label>
          </div>
          <label>
            Size
            <input className="field" value={st.size} onChange={(e) => onChange({ size: e.target.value })} />
          </label>
        </div>
      ) : null}
    </li>
  );
}

// ---------- path picker (same tree) ----------

function PathPicker({ current, suggested, onPick, onClose }: { current: string; suggested: string; onPick: (sub: string) => void; onClose: () => void }) {
  const [macro, setMacro] = useState<string | null>(subById(current)?.macro.id ?? "carbs");
  useEffect(() => {
    document.body.classList.add("mp-sheet-open");
    return () => document.body.classList.remove("mp-sheet-open");
  }, []);
  return createPortal(
    <div className="mp-sheet" role="dialog" aria-modal="true" aria-label="Choose where it goes">
      <div className="mp-sheet-head">
        <p className="mp-big">Where does it go?</p>
        <button type="button" className="mp-x" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <p className="mp-muted">Now: {pathLabel(current)}</p>
      <div className="mp-sheet-body">
        {MACROS.map((m) => (
          <div key={m.id} className="mp-sub-group" data-open={macro === m.id}>
            <button type="button" className="mp-card mp-card-inner" aria-expanded={macro === m.id} onClick={() => setMacro(macro === m.id ? null : m.id)}>
              <span className="mp-card-text">
                <span className="mp-card-title mp-card-title-sm">{m.label}</span>
                <span className="mp-card-sub">{m.blurb}</span>
              </span>
              <span className="mp-toggle" aria-hidden="true">{macro === m.id ? "−" : "+"}</span>
            </button>
            {macro === m.id ? (
              <div className="mp-grid">
                {m.subs.map((s) => (
                  <button key={s.id} type="button" className="mp-tile" data-on={current === s.id} aria-pressed={current === s.id} onClick={() => { onPick(s.id); onClose(); }}>
                    <span className="mp-tile-name">{s.label}</span>
                    {s.id === suggested ? <span className="mp-tile-sub">Suggested</span> : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}

// ---------- Add food: scan first, search second, "Add it once" when the barcode is unknown ----------

type Step =
  | { kind: "scan" }
  | { kind: "search" }
  | { kind: "notfound"; upc: string }
  | { kind: "addonce"; upc: string; from?: Candidate }
  | { kind: "confirm"; c: Candidate; how: "scan" | "search" | "entry" };

function AddFood({
  member,
  recent,
  frequent,
  owned,
  custom,
  onCustom,
  onClose,
  onQuick,
  onSave,
  openPicker,
}: {
  member: Member;
  recent: Product[];
  frequent: Product[];
  owned: Product[];
  custom: Record<string, CustomProduct>;
  onCustom: (entry: CustomProduct) => void;
  onClose: () => void;
  onQuick: (p: Product) => void;
  onSave: (c: Candidate, qty: number, how: "scan" | "search" | "entry") => void;
  openPicker: (current: string, onPick: (sub: string) => void) => void;
}) {
  const [step, setStep] = useState<Step>({ kind: "scan" });
  const [allowScan, setAllowScan] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/entitlements", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { features?: { barcode?: boolean } } | null) => {
        if (alive) setAllowScan(Boolean(body?.features?.barcode));
      })
      .catch(() => {
        if (alive) setAllowScan(false);
      });
    return () => {
      alive = false;
    };
  }, []);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Candidate[]>([]);
  const [busy, setBusy] = useState("");
  const [upc, setUpc] = useState("");
  const [qty, setQty] = useState(1);
  useEffect(() => {
    document.body.classList.add("mp-sheet-open");
    return () => document.body.classList.remove("mp-sheet-open");
  }, []);

  useEffect(() => {
    const needle = q.trim().toLowerCase();
    if (needle.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults([]);
      return;
    }
    const words = needle.split(/[^a-z0-9]+/).filter(Boolean);
    const hit = (name: string) => {
      const hay = name.toLowerCase().replace(/[^a-z0-9]+/g, " ");
      return words.every((w) => hay.includes(w));
    };
    const pantry: Candidate[] = owned
      .filter((p) => hit(p.name))
      .map((p) => ({ key: p.id, name: p.name, size: p.size, unit: p.unit, kcalEach: p.kcalEach, gramsEach: p.gramsEach, servingsEach: p.servingsEach, nutrition: p.nutrition, photo: p.photo, photoSource: p.photoSource ?? null, upc: p.upc ?? null, sub: p.sub, source: `In your pantry (${p.qty})` }));
    const mine = Object.values(custom)
      .map(customCandidate)
      .filter((c) => hit(c.name) && !pantry.some((p) => p.upc === c.upc));
    const local = [...pantry, ...mine];
    setResults(local);
    const t = window.setTimeout(async () => {
      setBusy("Searching Open Food Facts…");
      try {
        const off = await searchOff(q.trim());
        setResults([...local, ...off.filter((o) => !local.some((l) => l.upc === o.upc))]);
      } catch {}
      setBusy("");
    }, 350);
    return () => window.clearTimeout(t);
  }, [q, owned, custom]);

  async function byUpc(code: string) {
    setBusy("Looking up the barcode…");
    const { c, code: used } = await lookupUpc(code, custom);
    setBusy("");
    setQty(1);
    if (c) setStep({ kind: "confirm", c, how: "scan" });
    else setStep({ kind: "notfound", upc: used });
  }

  const back = () => setStep({ kind: "scan" });
  const title = { scan: "Add food", search: "Search", notfound: "Not found", addonce: "Add it once", confirm: "Add food" }[step.kind];

  return createPortal(
    <div className="mp-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <div className="mp-sheet-head">
        {step.kind !== "scan" ? (
          <button type="button" className="mp-back" onClick={back}>‹ Scan</button>
        ) : (
          <p className="mp-big">Add food</p>
        )}
        <button type="button" className="mp-x" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <div className="mp-sheet-body">
        {step.kind === "scan" ? (
          <>
            <p className="mp-premium-note"><span className="mp-premium">Premium</span> Scanning is part of Premium. Typing items in is always free.</p>
            {allowScan ? (
              <Scanner onCode={(code) => void byUpc(code)} busy={busy} upc={upc} setUpc={setUpc} />
            ) : (
              <div className="mp-confirm">
                <p><b>Barcode scanning is locked on the free plan.</b></p>
                <p className="mp-small">Upgrade to Premium to use the camera. Typing a name stays free.</p>
                <a className="mp-save" href="/upgrade">See Premium</a>
              </div>
            )}
            <button type="button" className="mp-chip-btn mp-wide" onClick={() => setStep({ kind: "search" })}>
              Type it in instead (free)
            </button>
            <QuickList title="Recent" items={recent} onQuick={onQuick} />
            <QuickList title="Frequent" items={frequent} onQuick={onQuick} />
          </>
        ) : null}
        {step.kind === "search" ? (
          <>
            <input className="field mp-search" type="search" autoFocus placeholder="Brand or product" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Brand or product" />
            {busy ? <p className="mp-muted" role="status">{busy}</p> : null}
            {results.length ? (
              <ul className="mp-results">
                {results.map((c) => (
                  <li key={c.key}>
                    <button type="button" onClick={() => { setQty(1); setStep({ kind: "confirm", c, how: "search" }); }}>
                      <Photo src={c.photo} alt={c.name} />
                      <span className="mp-prod-text">
                        <span className="mp-prod-name">{c.name}</span>
                        <span className="mp-muted">
                          {c.size} · {c.kcalEach ? `${c.servingsEach ? "" : "about "}${plural(Number(sv(servingsEach(c)).replace(/,/g, "")), "serving", "servings")} · ${fmt(c.kcalEach)} kcal each` : "no calories listed"}
                        </span>
                        <span className="mp-src" data-src={c.nutrition}>{c.source}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
        {step.kind === "notfound" ? (
          <div className="mp-confirm">
            <div className="mp-check warn">
              <p><b>Open Food Facts doesn&apos;t have this barcode.</b></p>
              <p className="mp-mono">UPC {step.upc}</p>
            </div>
            <p className="mp-small">Add it once and it&apos;s saved for the household. The next scan of this barcode fills in instantly.</p>
            <button type="button" className="mp-save" onClick={() => setStep({ kind: "addonce", upc: step.upc })}>
              Add it once
            </button>
            <button type="button" className="mp-chip-btn mp-wide" onClick={() => setStep({ kind: "search" })}>
              Search by name instead
            </button>
          </div>
        ) : null}
        {step.kind === "addonce" ? (
          <AddOnce
            upc={step.upc}
            from={step.from}
            member={member}
            openPicker={openPicker}
            onDone={(entry) => {
              onCustom(entry);
              setQty(1);
              setStep({ kind: "confirm", c: customCandidate(entry), how: "entry" });
            }}
          />
        ) : null}
        {step.kind === "confirm" ? (
          <Confirm
            c={step.c}
            qty={qty}
            setQty={setQty}
            onPath={() => openPicker(step.c.sub, (sub) => setStep({ ...step, c: { ...step.c, sub } }))}
            onFix={step.c.upc ? () => setStep({ kind: "addonce", upc: step.c.upc!, from: step.c }) : undefined}
            onSave={() => onSave(step.c, qty, step.how)}
          />
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

function QuickList({ title, items, onQuick }: { title: string; items: Product[]; onQuick: (p: Product) => void }) {
  if (!items.length) return null;
  return (
    <div className="mp-quick">
      <p className="mp-small"><b>{title}</b> · one tap adds one more</p>
      <ul>
        {items.map((p) => (
          <li key={p.id}>
            <Photo src={p.photo} alt={p.name} />
            <span className="mp-prod-text">
              <span className="mp-prod-name">{p.name}</span>
              <span className="mp-muted">{p.size} · {plural(servingsEach(p), "serving", "servings")} · {fmt(p.kcalEach)} kcal</span>
            </span>
            <button type="button" className="mp-plus" aria-label={`Add one ${p.name}`} onClick={() => onQuick(p)}>+1</button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const SAMPLE_UPC = "078742017910"; // Great Value 100% Pure Pumpkin, as printed on a Walmart receipt (Open Food Facts lists it as 078742017914)
const MISSING_UPC = "041000022265"; // Knorr Pasta Sides Cheddar Broccoli: not in Open Food Facts (checked Dec 7, 2026)

function Scanner({ onCode, busy, upc, setUpc }: { onCode: (code: string) => void; busy: string; upc: string; setUpc: (v: string) => void }) {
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
          stop = () => { controls.stop(); prev(); };
        }
      } catch {
        setStatus("The camera isn't available here. Type the numbers under the barcode, or try a sample.");
      }
    })();
    return () => { done = true; stop(); };
  }, []);
  return (
    <div className="mp-scan">
      <video ref={video} className="mp-video" muted playsInline />
      <p className="mp-muted" role="status">{busy || status}</p>
      <form className="mp-upc" onSubmit={(e) => { e.preventDefault(); if (upc.trim()) onCode(upc.trim()); }}>
        <input className="field" inputMode="numeric" placeholder="Or type the UPC" value={upc} onChange={(e) => setUpc(e.target.value)} aria-label="UPC" />
        <button type="submit" className="mp-chip-btn">Look up</button>
      </form>
      <div className="mp-row">
        <button type="button" className="mp-chip-btn" onClick={() => onCode(SAMPLE_UPC)}>Try a sample</button>
        <button type="button" className="mp-chip-btn" onClick={() => onCode(MISSING_UPC)}>Try an unknown one</button>
      </div>
    </div>
  );
}

function num(v: string) {
  const n = Number(v.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

/** Shrink a phone photo so it fits in local storage (about 40 KB). */
function shrinkPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 480 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

function AddOnce({ upc, from, member, openPicker, onDone }: { upc: string; from?: Candidate; member: Member; openPicker: (current: string, onPick: (sub: string) => void) => void; onDone: (entry: CustomProduct) => void }) {
  const [f, setF] = useState({ brand: "", product: from?.name ?? "", flavor: "", size: from && from.size !== "size unknown" ? from.size : "", servings: "", kcal: "", carbs: "", protein: "", fat: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [sub, setSub] = useState(from?.sub ?? "");
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((v) => ({ ...v, [k]: e.target.value }));
  const suggested = sub || guessSub(`${f.brand} ${f.product} ${f.flavor} ${f.size}`);
  const servings = num(f.servings) || 1;
  const kcal = num(f.kcal);
  function save() {
    if (!f.product.trim()) return setError("Add the product name.");
    if (!kcal) return setError("Add the calories per serving from the label.");
    onDone({
      upc,
      brand: f.brand.trim(),
      product: f.product.trim(),
      flavor: f.flavor.trim(),
      size: f.size.trim(),
      servings,
      perServing: { kcal, carbs: num(f.carbs), protein: num(f.protein), fat: num(f.fat) },
      sub: suggested,
      labelPhoto: photo ?? from?.photo ?? null,
      by: member,
      at: Date.now(),
    });
  }
  return (
    <div className="mp-confirm">
      <p className="mp-small">
        {from ? "Fix the numbers once. Your entry replaces Open Food Facts for this barcode." : "Copy the numbers from the label once. The next scan fills in instantly."}{" "}
        <span className="mp-mono">UPC {upc}</span>
      </p>
      <label className="mp-label-photo">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="Nutrition label" />
        ) : (
          <span>Photo of the nutrition label</span>
        )}
        <input type="file" accept="image/*" capture="environment" onChange={async (e) => { const file = e.target.files?.[0]; if (file) setPhoto(await shrinkPhoto(file)); }} />
      </label>
      <p className="mp-muted mp-small">The photo is kept with the product so anyone can check the numbers later.</p>
      <div className="mp-edit">
        <div className="mp-edit-row">
          <label>Brand<input className="field" value={f.brand} onChange={set("brand")} placeholder="Great Value" /></label>
          <label>Product<input className="field" value={f.product} onChange={set("product")} placeholder="Long grain rice" /></label>
        </div>
        <div className="mp-edit-row">
          <label>Flavor or variety<input className="field" value={f.flavor} onChange={set("flavor")} placeholder="Chicken" /></label>
          <label>Size<input className="field" value={f.size} onChange={set("size")} placeholder="6.9 oz box" /></label>
        </div>
        <p className="mp-small"><b>Per serving</b> (from the label)</p>
        <div className="mp-edit-row">
          <label>Calories<input className="field" inputMode="decimal" value={f.kcal} onChange={set("kcal")} placeholder="240" /></label>
          <label>Servings per container<input className="field" inputMode="decimal" value={f.servings} onChange={set("servings")} placeholder="3" /></label>
        </div>
        <div className="mp-edit-row mp-edit-3">
          <label>Carbs (g)<input className="field" inputMode="decimal" value={f.carbs} onChange={set("carbs")} placeholder="46" /></label>
          <label>Protein (g)<input className="field" inputMode="decimal" value={f.protein} onChange={set("protein")} placeholder="6" /></label>
          <label>Fat (g)<input className="field" inputMode="decimal" value={f.fat} onChange={set("fat")} placeholder="2" /></label>
        </div>
      </div>
      <button type="button" className="mp-path" onClick={() => openPicker(suggested, setSub)}>
        <span>{pathLabel(suggested)}</span>
        <span className="mp-path-change">{sub ? "Change" : "Suggested · Change"}</span>
      </button>
      <p className="mp-small"><b>Whole package:</b> {fmt(kcal * servings)} kcal · C {fmt(num(f.carbs) * servings)} g · P {fmt(num(f.protein) * servings)} g · F {fmt(num(f.fat) * servings)} g</p>
      {error ? <p className="mp-check warn" role="alert">{error}</p> : null}
      <button type="button" className="mp-save" onClick={save}>Save product</button>
    </div>
  );
}

function Confirm({ c, qty, setQty, onPath, onFix, onSave }: { c: Candidate; qty: number; setQty: (n: number) => void; onPath: () => void; onFix?: () => void; onSave: () => void }) {
  return (
    <div className="mp-confirm">
      <div className="mp-line-main">
        <Photo src={c.photo} alt={c.name} />
        <div className="mp-prod-text">
          <p className="mp-prod-name">{c.name}</p>
          <p className="mp-muted">{c.size}</p>
          <span className="mp-src" data-src={c.nutrition}>{c.source}</span>
        </div>
      </div>
      {c.doubt ? (
        <div className="mp-check warn">
          <p>{c.doubt}</p>
          {onFix ? <button type="button" className="mp-chip-btn" onClick={onFix}>Add it once</button> : null}
        </div>
      ) : null}
      <div className="mp-qty" role="group" aria-label="How many">
        <button type="button" aria-label="One less" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
        <span>
          <b>{qty}</b> to add
        </span>
        <button type="button" aria-label="One more" onClick={() => setQty(qty + 1)}>+</button>
      </div>
      <table className="mp-nutri">
        <thead>
          <tr><th /><th>Each</th><th>Total</th></tr>
        </thead>
        <tbody>
          <tr><th>Servings</th><td>{c.servingsEach ? "" : "~"}{sv(servingsEach(c))}</td><td>{c.servingsEach ? "" : "~"}{sv(servingsEach(c) * qty)}</td></tr>
          <tr><th>Calories</th><td>{fmt(c.kcalEach)}</td><td>{fmt(c.kcalEach * qty)}</td></tr>
          {MACRO_NAMES.map((n, i) => (
            <tr key={n}><th>{n}</th><td>{fmt(c.gramsEach[i])} g</td><td>{fmt(c.gramsEach[i] * qty)} g</td></tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="mp-path" onClick={onPath}>
        <span>{pathLabel(c.sub)}</span>
        <span className="mp-path-change">Change</span>
      </button>
      <button type="button" className="mp-save" onClick={onSave}>
        Save
      </button>
      {onFix && !c.doubt ? (
        <button type="button" className="mp-link" onClick={onFix}>Numbers look wrong? Fix them once</button>
      ) : null}
    </div>
  );
}

// ---------- Household form preview: "Tell us about your household" › People in this household ----------

const ROLE_OPTIONS = [
  ["adult", "Adult"],
  ["partner", "Spouse or partner"],
  ["parent", "Parent"],
  ["child", "Child"],
  ["other", "Other"],
] as const;

function HouseholdForm({ people, needs, goal, onChange, onBack }: { people: PersonInput[]; needs: ReturnType<typeof householdNeeds>; goal: NeedsGoal; onChange: (next: PersonInput[]) => void; onBack: () => void }) {
  const update = (id: string, patch: Partial<PersonInput>) => onChange(people.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  return (
    <main className="mp-main hf">
      <h2 className="hf-title">Tell us about your household</h2>
      <p className="hf-intro">Any signed-in member of this house can update this. It is saved for the whole household, with the name and time of the last edit.</p>
      <p className="mp-demo-inline">Preview: answers here stay in this browser and are not saved to your household&apos;s lists.</p>
      <section className="hf-panel">
        <h3 className="hf-section">People in this household</h3>
        <p className="hf-label">Who lives here? *</p>
        <p className="hf-help">Add every person who would use this household&apos;s food, gear, clothes and (if there is a child) library lists. Clothing and shoe sizes are used to pick coats, boots, gloves and sleeping bags.</p>
        {people.map((p) => {
          const t = needs.people.find((x) => x.id === p.id);
          const child = p.child;
          return (
            <div key={p.id} className="hf-row" data-person={p.id}>
              <div className="hf-two">
                <label className="hf-field"><span>Name *</span><input className="field" value={p.name} onChange={(e) => update(p.id, { name: e.target.value })} /></label>
                <label className="hf-field">
                  <span>Role</span>
                  <select className="field" value={p.role} onChange={(e) => update(p.id, { role: e.target.value })}>
                    {ROLE_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </label>
              </div>
              <div className="hf-two">
                <label className="hf-field"><span>Age *</span><span className="hf-unit"><input className="field" inputMode="numeric" value={p.age} onChange={(e) => update(p.id, { age: e.target.value })} /><em>years</em></span></label>
                <label className="hf-field">
                  <span>Sex</span>
                  <select className="field" value={p.sex} onChange={(e) => update(p.id, { sex: e.target.value as PersonInput["sex"] })}>
                    <option value="">Choose one</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </label>
              </div>

              <div className="hf-new" data-new="true">
                <p className="hf-newtag">New questions</p>
                <div className="hf-two">
                  <label className="hf-field">
                    <span>Weight</span>
                    <span className="hf-unit"><input className="field" inputMode="decimal" data-field="weight" value={p.weightLb} placeholder={child ? "31" : ""} onChange={(e) => update(p.id, { weightLb: e.target.value })} /><em>lb</em></span>
                  </label>
                  <div className="hf-field">
                    <span>Height</span>
                    <span className="hf-height">
                      <span className="hf-unit"><input className="field" inputMode="numeric" data-field="ft" aria-label={`${p.name} height, feet`} value={p.heightFt} placeholder={child ? "3" : ""} onChange={(e) => update(p.id, { heightFt: e.target.value })} /><em>ft</em></span>
                      <span className="hf-unit"><input className="field" inputMode="decimal" data-field="in" aria-label={`${p.name} height, inches`} value={p.heightIn} placeholder={child ? "1" : ""} onChange={(e) => update(p.id, { heightIn: e.target.value })} /><em>in</em></span>
                    </span>
                  </div>
                </div>
                {child ? <p className="hf-help">For a child, the gray numbers show typical weight and height at age {p.age || "3"} (CDC growth charts, 50th percentile). They are hints only.</p> : null}
                <fieldset className="hf-activity">
                  <legend>Activity level</legend>
                  <div className="hf-choices">
                    {(["sedentary", "light", "moderate", "very"] as const).map((a) => (
                      <button key={a} type="button" className="hf-choice" data-on={p.activity === a} aria-pressed={p.activity === a} onClick={() => update(p.id, { activity: p.activity === a ? "" : a })}>
                        {a === "sedentary" ? "Sedentary" : a === "light" ? "Light" : a === "moderate" ? "Moderate" : "Very active"}
                      </button>
                    ))}
                  </div>
                  <p className="hf-help">
                    {child
                      ? "Sedentary: mostly quiet play. Light: some walking and play. Moderate: active play most days. Very active: running and playing hard most of the day."
                      : "Sedentary: desk job, little exercise. Light: light exercise 1 to 3 days a week. Moderate: moderate exercise 3 to 5 days a week. Very active: hard exercise 6 to 7 days a week, or a physical job."}
                  </p>
                </fieldset>
              </div>

              <div className="hf-two">
                <label className="hf-field"><span>Clothing size</span><input className="field" value={p.clothing} placeholder={child ? "kids 4T" : p.sex === "female" ? "women's M" : "men's L"} onChange={(e) => update(p.id, { clothing: e.target.value })} /></label>
                <label className="hf-field"><span>Shoe size</span><input className="field" value={p.shoe} placeholder={child ? "kids 10" : p.sex === "female" ? "women's 8" : "men's 10.5"} onChange={(e) => update(p.id, { shoe: e.target.value })} /></label>
              </div>
              <label className="hf-check">
                <input type="checkbox" checked={p.child} onChange={(e) => update(p.id, { child: e.target.checked })} />
                <span>This person is a child</span>
              </label>

              {t ? (
                <div className="hf-target">
                  <p><b>Food target:</b> {fmt(t.kcalDay)} kcal a day · Carbs {fmt(t.gramsDay[0])} g · Protein {fmt(t.gramsDay[1])} g · Fat {fmt(t.gramsDay[2])} g</p>
                  <p className="hf-help">
                    {t.source === "default"
                      ? `Site default. ${child ? "Choose an activity level to use the toddler table. Adding weight makes the protein target more exact." : "Enter sex, weight, height and activity level to personalize it."}`
                      : `${t.basis}.`}
                  </p>
                </div>
              ) : null}
            </div>
          );
        })}
        <button type="button" className="hf-add" disabled title="Not in this preview">Add another</button>
      </section>
      <section className="hf-panel hf-totals">
        <h3 className="hf-section">Household food targets</h3>
        <p><b>{fmt(needs.kcalDay)} kcal a day</b> · {fmt(goal.kcalYear)} kcal a year</p>
        <p>Carbs {fmt(needs.gramsDay[0])} g · Protein {fmt(needs.gramsDay[1])} g · Fat {fmt(needs.gramsDay[2])} g a day</p>
        <button type="button" className="mp-save hf-see" onClick={onBack}>See the food summary</button>
      </section>
    </main>
  );
}
