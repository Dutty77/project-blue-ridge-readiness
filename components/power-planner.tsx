"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import PowerPlannerLib from "@/data/shared/power-planner.js";
import { useLists } from "@/components/bundle";
import { PrintButton } from "@/components/print-button";
import { Icon, SignTitle } from "@/components/r4";
import { money } from "@/lib/format";
import type { PlannerApp, PlannerCatalog, PlannerData, PlannerStep } from "@/lib/power-planner-data";
import type { PlanFn, PlanResult } from "@/lib/power-planner-types";
import { ExternalLink } from "@/components/external-link";

const plan = (PowerPlannerLib as unknown as { plan: PlanFn }).plan;

type Answers = Record<string, unknown>;
type Pick = { id: string; qty: number; hours: number };
type Custom = { name: string; running_w: number; hours: number };
type Opt = { value: string; label: string };
type HouseholdLite = { id: string; name: string; place: string };

type GearRow = { uid: string; type: string; qty: string; running_w: string; surge_w: string; wh: string; w: string; fuel: string };
type State = {
  household: string;
  gear: GearRow[];
  comfort: string;
  picks: Pick[];
  custom: Custom[];
  days: number;
  budgetTotal: string;
  budgetMonthly: number;
  own: string;
  fuel: string;
  sun: string;
  wind: string;
  windMph: string;
  useWind: boolean;
  windW: number;
  climate: string;
  panel: string;
  water: string;
  owned: string[];
  cpapMake: string;
  ownedGenW: string;
  softStart: boolean;
};

const COMFORT_ORDER = ["essentials", "comfortable", "normal_life"] as const;
const ADD_GEAR: Array<{ label: string; type: string }> = [
  { label: "Generator", type: "generator_portable" },
  { label: "Power station", type: "power_station" },
  { label: "Solar panel", type: "solar_panel" },
  { label: "Battery", type: "battery_lifepo4" },
  { label: "Gasoline (gal)", type: "fuel_gasoline" },
  { label: "Propane (lb)", type: "fuel_propane" },
];
let gearSeq = 0;
function newGearUid() { gearSeq += 1; return `g${Date.now().toString(36)}${gearSeq}`; }
function emptyGear(type: string): GearRow {
  return { uid: newGearUid(), type, qty: type.startsWith("fuel_") ? "" : "1", running_w: "", surge_w: "", wh: "", w: "", fuel: "" };
}
function gearFromAnswers(answers: Answers, ownedGenW: string): GearRow[] {
  const raw = answers.power_owned_gear;
  if (Array.isArray(raw) && raw.length) {
    return raw.filter((e) => e && typeof e === "object" && typeof (e as GearRow).type === "string").map((e) => {
      const r = e as Record<string, unknown>;
      const qty = r.qty ?? r.gallons ?? r.lb;
      return {
        uid: newGearUid(), type: String(r.type),
        qty: qty === undefined || qty === null ? (String(r.type).startsWith("fuel_") ? "" : "1") : String(qty),
        running_w: r.running_w == null ? "" : String(r.running_w),
        surge_w: r.surge_w == null ? "" : String(r.surge_w),
        wh: r.wh == null ? "" : String(r.wh),
        w: r.w == null ? "" : String(r.w),
        fuel: r.fuel == null ? "" : String(r.fuel),
      };
    });
  }
  const gen = numberOr(ownedGenW || answers.power_owned_generator_w, 0);
  if (gen > 0) return [{ ...emptyGear("generator_portable"), running_w: String(gen) }];
  return [];
}
function serializeGear(rows: GearRow[]): Array<Record<string, unknown>> {
  const out: Array<Record<string, unknown>> = [];
  for (const r of rows) {
    if (!r.type) continue;
    const qty = numberOr(r.qty, r.type.startsWith("fuel_") ? 0 : 1);
    if (r.type.startsWith("fuel_") && !(qty > 0)) continue;
    const row: Record<string, unknown> = { type: r.type, qty: qty > 0 ? qty : 1 };
    const n = (v: string) => numberOr(v, 0);
    if (n(r.running_w) > 0) row.running_w = n(r.running_w);
    if (n(r.surge_w) > 0) row.surge_w = n(r.surge_w);
    if (n(r.wh) > 0) row.wh = n(r.wh);
    if (n(r.w) > 0) row.w = n(r.w);
    if (r.fuel) row.fuel = r.fuel;
    out.push(row);
  }
  return out;
}

/** Items shared with a neighboring household, mapped to the household id whose list counts them. Empty in the public copy. */
const COUNTED_ONCE_AT: Record<string, string> = {};

const PHASE_NAME: Record<number, { title: string; sub: string }> = {
  1: { title: "Phase 1: Safety, medical and a power station", sub: "Buy these first." },
  2: { title: "Phase 2: Solar, generator and cords", sub: "Next, as the budget allows." },
  3: { title: "Phase 3: Electrician, upkeep and extras", sub: "Last. Some of these are installed by an electrician." },
};

// words in the plan text that open a glossary card when tapped (checked in this order)
const GLOSS_RULES: Array<{ term: string; re: RegExp }> = [
  { term: "Watt-hour", re: /watt-hours?|kWh/i },
  { term: "Running watts", re: /surge watts|running watts|starting watts|start-up jolt|surge/i },
  { term: "Peak sun", re: /peak sun hours?/i },
  { term: "Power station", re: /power stations?/i },
  { term: "Inverter", re: /inverter generators?/i },
  { term: "Dual-fuel", re: /dual-fuel/i },
  { term: "Transfer switch", re: /transfer switch(?:es)?|interlocks?/i },
  { term: "Backfeeding", re: /backfe\w*/i },
  { term: "LiFePO4", re: /LiFePO4/i },
  { term: "Depth", re: /depth of discharge/i },
  { term: "CO (", re: /carbon monoxide|\bCO\b/ },
  { term: "Soft start", re: /soft-start|soft start/i },
  { term: "Watt (W)", re: /\bwatts?\b/i },
];

const GlossCtx = createContext<(term: string) => void>(() => {});

/** Text with the first mention of each glossary word turned into a tap-for-meaning button. */
function Gl({ text }: { text: string }) {
  const open = useContext(GlossCtx);
  const out: React.ReactNode[] = [];
  const used = new Set<string>();
  let rest = text;
  let key = 0;
  for (;;) {
    let best: { index: number; len: number; term: string } | null = null;
    for (const rule of GLOSS_RULES) {
      if (used.has(rule.term)) continue;
      const m = rule.re.exec(rest);
      if (m && (!best || m.index < best.index)) best = { index: m.index, len: m[0].length, term: rule.term };
    }
    if (!best) break;
    used.add(best.term);
    if (best.index > 0) out.push(rest.slice(0, best.index));
    const shown = rest.slice(best.index, best.index + best.len);
    out.push(
      <button key={key++} type="button" className="pp-gl" onClick={() => open(best!.term)} aria-label={`What does “${shown}” mean?`}>
        {shown}
      </button>,
    );
    rest = rest.slice(best.index + best.len);
  }
  out.push(rest);
  return <>{out}</>;
}

function fmt(n: number | null | undefined) {
  return n === null || n === undefined ? "0" : Math.round(n).toLocaleString("en-US");
}

function guessCpapMake(answers: Answers): string {
  const list = answers.cpaps;
  if (!Array.isArray(list) || !list.length) return "";
  const first = list[0] as Record<string, unknown>;
  const text = `${first.cpap_make ?? ""} ${first.cpap_model ?? ""}`.toLowerCase();
  if (text.includes("philips") || text.includes("dreamstation")) return "philips_dreamstation";
  if (text.includes("resmed") || text.includes("airsense") || text.includes("airmini")) {
    if (text.includes("mini")) return "resmed_airmini";
    if (text.includes("11")) return "resmed_airsense_11";
    if (text.includes("10")) return "resmed_airsense_10";
  }
  return text.trim() ? "other_or_unknown" : "";
}

function startersFor(planner: PlannerData, hh: string): Pick[] {
  const def = planner.household_defaults[hh];
  const byId = new Map(planner.appliances.map((a) => [a.id, a]));
  return (def?.appliances ?? [])
    .filter((a) => byId.has(a.id))
    // the shared coop waterer lives on one list only
    .filter((a) => !(COUNTED_ONCE_AT[a.id] && COUNTED_ONCE_AT[a.id] !== hh))
    .map((a) => ({ id: a.id, qty: a.qty ?? 1, hours: a.hours ?? byId.get(a.id)!.default_hours_per_day }));
}

const GAS_LOAD_NOTE = "Have a gas water heater, range or dryer? Uncheck it and the total drops a lot.";
const PHONE_MQ = "(max-width: 759px)";

function usePhoneWidth() {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(PHONE_MQ);
    const go = () => setPhone(mq.matches);
    go();
    mq.addEventListener("change", go);
    return () => mq.removeEventListener("change", go);
  }, []);
  return phone;
}

function displayName(item: { name?: string; short_name?: string } | undefined, phone: boolean, fallback = "") {
  if (!item) return fallback;
  return phone && item.short_name ? item.short_name : (item.name || fallback);
}

type AddRec = { id: string; qty?: number; hours?: number };

function comfortAdds(planner: PlannerData, household: string, level: string): AddRec[] {
  const list: AddRec[] = [];
  const walk = (lv: string) => {
    const L = planner.comfort_levels?.[lv] as { inherits?: string; add_appliances?: AddRec[] } | undefined;
    if (!L) return;
    if (L.inherits) walk(L.inherits);
    (L.add_appliances || []).forEach((x) => list.push(x));
  };
  walk(level);
  const ca = planner.household_defaults[household]?.comfort_add;
  if (ca) {
    const block = ca[level];
    let add: AddRec[] = [];
    let exclude: string[] = [];
    if (Array.isArray(block)) add = block as AddRec[];
    else if (block && typeof block === "object") {
      const b = block as { add?: AddRec[]; exclude?: string[] };
      add = b.add ?? [];
      exclude = b.exclude ?? [];
    }
    const exKey = ca[`${level}_exclude`];
    if (Array.isArray(exKey)) exclude = exclude.concat(exKey as string[]);
    add.forEach((x) => list.push(x));
    if (exclude.length) {
      const drop = new Set(exclude);
      return dedupeAdds(list).filter((x) => !drop.has(x.id));
    }
  }
  return dedupeAdds(list);
}

function dedupeAdds(list: AddRec[]): AddRec[] {
  const out: AddRec[] = [];
  const seen = new Set<string>();
  for (const rec of list) {
    if (seen.has(rec.id)) {
      const i = out.findIndex((x) => x.id === rec.id);
      if (i >= 0) out[i] = { ...out[i], ...rec, qty: Math.max(out[i].qty ?? 1, rec.qty ?? 1) };
      continue;
    }
    seen.add(rec.id);
    out.push({ ...rec });
  }
  return out;
}

/** When the comfort level changes, add that level's default loads (so they can be unchecked) and drop auto-adds that are not starters and not on the new level. */
function applyComfortAdds(picks: Pick[], planner: PlannerData, household: string, prevComfort: string, nextComfort: string): Pick[] {
  const byId = new Map(planner.appliances.map((a) => [a.id, a]));
  const starters = new Set(startersFor(planner, household).map((p) => p.id));
  const prevIds = new Set(comfortAdds(planner, household, prevComfort).map((a) => a.id));
  const nextAdds = comfortAdds(planner, household, nextComfort);
  const nextIds = new Set(nextAdds.map((a) => a.id));
  const next = picks.filter((p) => starters.has(p.id) || !prevIds.has(p.id) || nextIds.has(p.id));
  const have = new Set(next.map((p) => p.id));
  for (const rec of nextAdds) {
    if (!byId.has(rec.id) || have.has(rec.id)) continue;
    if (COUNTED_ONCE_AT[rec.id] && COUNTED_ONCE_AT[rec.id] !== household) continue;
    next.push({ id: rec.id, qty: rec.qty ?? 1, hours: rec.hours ?? byId.get(rec.id)!.default_hours_per_day });
    have.add(rec.id);
  }
  return next;
}

/** plan() re-adds comfort default loads; drop any the user unchecked so the totals actually fall. */
function plannerRespectingUnchecks(planner: PlannerData, s: State): PlannerData {
  if (s.comfort !== "normal_life") return planner;
  const picked = new Set(s.picks.map((p) => p.id));
  const unchecked = comfortAdds(planner, s.household, "normal_life").map((a) => a.id).filter((id) => !picked.has(id));
  if (!unchecked.length) return planner;
  const drop = new Set(unchecked);
  const cl = planner.comfort_levels as Record<string, { add_appliances?: AddRec[] } & Record<string, unknown>>;
  const nl = { ...cl.normal_life, add_appliances: (cl.normal_life.add_appliances || []).filter((a) => !drop.has(a.id)) };
  const house = planner.household_defaults[s.household] as Record<string, unknown> | undefined;
  const ca = { ...((house?.comfort_add as Record<string, unknown> | undefined) ?? {}) };
  const block = ca.normal_life;
  if (Array.isArray(block)) ca.normal_life = (block as AddRec[]).filter((a) => !drop.has(a.id));
  else if (block && typeof block === "object") {
    const b = block as { add?: AddRec[]; exclude?: string[] };
    ca.normal_life = { ...b, add: (b.add || []).filter((a) => !drop.has(a.id)), exclude: [...(b.exclude || []), ...unchecked] };
  } else ca.normal_life = { add: [], exclude: unchecked };
  const exKey = "normal_life_exclude";
  ca[exKey] = [...(Array.isArray(ca[exKey]) ? (ca[exKey] as string[]) : []), ...unchecked];
  const existing = planner.household_defaults[s.household];
  return {
    ...planner,
    comfort_levels: { ...planner.comfort_levels, normal_life: { ...planner.comfort_levels.normal_life, ...nl } },
    household_defaults: { ...planner.household_defaults, [s.household]: { ...existing, appliances: existing?.appliances ?? [], comfort_add: ca } },
  };
}

function catalogShort(planner: PlannerData, id: string | null | undefined): string | undefined {
  if (!id) return undefined;
  const extra = planner.planner_extra_products.find((p) => (p.id ?? p.key) === id);
  if (extra?.short_name) return extra.short_name;
  const gens = (planner as PlannerData & { generator_catalog?: Array<{ id?: string; short_name?: string }> }).generator_catalog ?? [];
  return gens.find((g) => g.id === id)?.short_name;
}

function numberOr<T>(v: unknown, fallback: T): number | T {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

function buildState(answers: Answers, planner: PlannerData, pageHousehold: string): State {
  const savedHh = typeof answers.power_household === "string" && planner.household_defaults[answers.power_household] ? answers.power_household : pageHousehold;
  const def = (planner.household_defaults[savedHh]?.defaults ?? {}) as Record<string, unknown>;
  const byId = new Map(planner.appliances.map((a) => [a.id, a]));
  const comfortSaved = typeof answers.power_comfort === "string" && answers.power_comfort ? answers.power_comfort : "";
  const comfort = COMFORT_ORDER.includes(comfortSaved as (typeof COMFORT_ORDER)[number]) ? comfortSaved : String(def.power_comfort ?? "comfortable");
  let picks: Pick[];
  if (Array.isArray(answers.power_appliances) && answers.power_appliances.length) {
    picks = (answers.power_appliances as Array<Partial<Pick> & { id: string }>)
      .filter((p) => p && byId.has(p.id))
      .map((p) => ({ id: p.id, qty: Math.max(1, Math.round(numberOr(p.qty, 1))), hours: numberOr(p.hours, byId.get(p.id)!.default_hours_per_day) }));
  } else {
    picks = applyComfortAdds(startersFor(planner, savedHh), planner, savedHh, "", comfort);
    // central air and heat homes that chose the small electric option get the heater and window AC pre-checked
    const heating = typeof answers.wood_stove_or_fireplace === "string" ? answers.wood_stove_or_fireplace : "";
    const backup = typeof answers.small_space_backup === "string" ? answers.small_space_backup : "";
    if ((heating === "central_air_heat" || heating === "central_plus_wood") && (backup === "electric_small" || backup === "both")) {
      for (const id of ["space_heater_750", "window_ac_small"]) {
        const a = byId.get(id);
        if (a && !picks.some((p) => p.id === id)) picks.push({ id, qty: 1, hours: a.default_hours_per_day });
      }
    }
  }
  const monthlyDefault = numberOr(def.budget_monthly_gear, 350);
  const ownedGenW = answers.power_owned_generator_w === undefined || answers.power_owned_generator_w === null ? "" : String(answers.power_owned_generator_w);
  return {
    household: savedHh,
    gear: gearFromAnswers(answers, ownedGenW),
    comfort,
    picks,
    custom: Array.isArray(answers.power_custom_loads)
      ? (answers.power_custom_loads as Custom[]).filter((c) => c && typeof c.name === "string").map((c) => ({ name: c.name, running_w: numberOr(c.running_w, 0), hours: numberOr(c.hours, 1) }))
      : [],
    days: numberOr(answers.power_days_offgrid, numberOr(def.power_days_offgrid, 7)),
    budgetTotal: answers.power_budget_total === undefined || answers.power_budget_total === null ? "" : String(answers.power_budget_total),
    budgetMonthly: numberOr(answers.budget_monthly_gear, monthlyDefault),
    own: typeof answers.own_or_rent === "string" && answers.own_or_rent ? answers.own_or_rent : "own",
    fuel: typeof answers.power_fuel_pref === "string" && answers.power_fuel_pref ? answers.power_fuel_pref : "either",
    sun: typeof answers.power_sun_site === "string" && answers.power_sun_site ? answers.power_sun_site : String(def.power_sun_site ?? "yard_can_aim"),
    wind: typeof answers.wind_site === "string" && answers.wind_site ? answers.wind_site : String(def.wind_site ?? "unknown"),
    windMph: (() => { const m = numberOr(answers.wind_avg_mph, 0); return m > 0 ? String(m) : ""; })(),
    useWind: answers.power_use_wind === true,
    windW: [400, 800, 1500].includes(numberOr(answers.power_wind_turbine_w, 0)) ? Number(answers.power_wind_turbine_w) : 400,
    climate: typeof answers.climate_priorities === "string" && answers.climate_priorities ? answers.climate_priorities : String(def.climate_priorities ?? "both"),
    panel: typeof answers.panel_brand === "string" && answers.panel_brand ? answers.panel_brand : "unknown",
    water: typeof answers.water_source === "string" ? answers.water_source : "",
    owned: Array.isArray(answers.power_already_owned) ? (answers.power_already_owned as string[]) : [],
    cpapMake: typeof answers.power_cpap_make === "string" && answers.power_cpap_make ? answers.power_cpap_make : guessCpapMake(answers) || "other_or_unknown",
    ownedGenW,
    softStart: answers.power_soft_start_ac === true,
  };
}

function planInput(s: State): Record<string, unknown> {
  const budget = numberOr(s.budgetTotal, 0);
  const gen = numberOr(s.ownedGenW, 0);
  return {
    household: s.household,
    appliances: s.picks.map((p) => ({ id: p.id, qty: p.qty, hours: p.hours })),
    custom_loads: s.custom.filter((c) => c.running_w > 0).map((c) => ({ name: c.name || "Something else", running_w: c.running_w, surge_w: 0, hours: c.hours, qty: 1, duty_cycle: 1 })),
    days_offgrid: s.days,
    budget_total: budget > 0 ? budget : undefined,
    budget_monthly_gear: s.budgetMonthly,
    own_or_rent: s.own,
    fuel_pref: s.fuel,
    sun_site: s.sun,
    wind_site: s.wind,
    wind_avg_mph: numberOr(s.windMph, 0) > 0 ? numberOr(s.windMph, 0) : undefined,
    use_wind: s.useWind && (s.own === "own" || s.own === "family_land"),
    wind_turbine_w: s.windW,
    climate_priorities: s.climate,
    panel_brand: s.panel,
    power_already_owned: s.owned,
    cpap_make: s.cpapMake,
    owned_generator_w: gen > 0 ? gen : undefined,
    owned_gear: serializeGear(s.gear),
    comfort: s.comfort || "comfortable",
    soft_start_ac: s.softStart,
  };
}

/** Answers written to the household profile, by wizard step. Only keys on screens already visited are saved. */
function answersFor(stepId: string, s: State, hasWind: boolean): Answers {
  switch (stepId) {
    case "household": return { power_household: s.household };
    case "owned_gear": return { power_owned_gear: serializeGear(s.gear) };
    case "comfort": return { power_comfort: s.comfort || "comfortable" };
    case "appliances":
      return {
        power_household: s.household,
        power_appliances: s.picks.map((p) => ({ id: p.id, qty: p.qty, hours: p.hours })),
        power_custom_loads: s.custom.filter((c) => c.running_w > 0),
      };
    case "days": return { power_days_offgrid: s.days };
    case "budget": {
      const b = numberOr(s.budgetTotal, 0);
      return { power_budget_total: b > 0 ? b : null, budget_monthly_gear: s.budgetMonthly };
    }
    case "own_or_rent": return { own_or_rent: s.own };
    case "fuel": return { power_fuel_pref: s.fuel };
    case "sun": return { power_sun_site: s.sun };
    case "wind": return hasWind ? { wind_site: s.wind, wind_avg_mph: numberOr(s.windMph, 0) > 0 ? numberOr(s.windMph, 0) : null, power_use_wind: s.useWind, power_wind_turbine_w: s.windW, climate_priorities: s.climate } : { climate_priorities: s.climate };
    case "more": {
      const gen = numberOr(s.ownedGenW, 0);
      const out: Answers = { power_already_owned: s.owned, power_cpap_make: s.cpapMake, power_soft_start_ac: s.softStart, power_owned_generator_w: gen > 0 ? gen : null };
      if (s.water) out.water_source = s.water;
      if (s.own === "own" || s.own === "family_land") out.panel_brand = s.panel;
      return out;
    }
    default: return {};
  }
}

function flagPills(a: PlannerApp): string[] {
  const f = a.flags ?? [];
  const out: string[] = [];
  if (f.includes("avoid_on_backup")) out.push("Avoid on backup");
  if (f.includes("needs_transfer_switch_or_inlet") || f.includes("hardwired_needs_transfer_switch")) out.push("Electrician needed");
  else if (f.includes("needs_240v_outlet")) out.push("Needs 240 V");
  if (f.includes("life_support_call_supplier")) out.push("Ask your supplier");
  return out;
}

export function PowerPlanner({
  householdId, planner, catalog, answers, options, households,
}: {
  householdId: string;
  planner: PlannerData;
  catalog: PlannerCatalog;
  answers: Answers;
  options: Record<string, Opt[]>;
  households: HouseholdLite[];
}) {
  const { meta } = useLists();
  const base = `/h/${householdId}`;
  const [s, setS] = useState<State>(() => buildState(answers, planner, householdId));
  const [stepIdx, setStepIdx] = useState(0);
  const [saveMsg, setSaveMsg] = useState<"" | "saving" | "saved" | "error">("");
  const [gloss, setGloss] = useState<string | null>(null);
  const touched = useRef(false);
  const headRef = useRef<HTMLHeadingElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const lastSaved = useRef<Answers>({});

  const patch = useCallback((p: Partial<State>) => {
    touched.current = true;
    setS((cur) => ({ ...cur, ...p }));
  }, []);

  // pick up answers saved since the page was prepared (other phone, other tab) until the user starts changing things
  useEffect(() => {
    let live = true;
    fetch(`/api/households/${householdId}/profile`, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { answers?: Answers } | null) => {
        if (live && body?.answers && !touched.current) setS(buildState(body.answers, planner, householdId));
      })
      .catch(() => {});
    return () => { live = false; };
  }, [householdId, planner]);

  const wizardSteps = useMemo(() => planner.wizard.steps.filter((st) => st.id !== "hours"), [planner]);
  const hasWind = s.own === "own" || s.own === "family_land";
  const steps = wizardSteps;
  const stepId = steps[Math.min(stepIdx, steps.length - 1)].id;
  const step = steps[Math.min(stepIdx, steps.length - 1)] as PlannerStep;
  const inputSteps = steps.length - 1;
  const isResult = stepId === "result";

  const glossCard = useMemo(() => planner.glossary.find((g) => gloss && g.term.startsWith(gloss)), [planner, gloss]);
  useEffect(() => {
    if (!gloss) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setGloss(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gloss]);

  const plannerForPlan = useMemo(() => plannerRespectingUnchecks(planner, s), [planner, s]);
  const live = useMemo(() => plan(planInput(s), plannerForPlan, catalog), [s, plannerForPlan, catalog]);
  const result: PlanResult | null = isResult ? live : null;

  const save = useCallback(async (partial: Answers) => {
    if (!Object.keys(partial).length) return;
    setSaveMsg("saving");
    try {
      const res = await fetch(`/api/households/${householdId}/profile`, {
        method: "POST", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers: partial, merge: true }),
      });
      if (!res.ok) throw new Error(String(res.status));
      lastSaved.current = { ...lastSaved.current, ...partial };
      setSaveMsg("saved");
    } catch {
      setSaveMsg("error");
    }
  }, [householdId]);

  const go = useCallback((delta: number) => {
    const target = Math.max(0, Math.min(steps.length - 1, stepIdx + delta));
    if (delta > 0) void save(answersFor(stepId, s, hasWind));
    setStepIdx(target);
    requestAnimationFrame(() => {
      headRef.current?.focus({ preventScroll: true });
      const top = topRef.current?.getBoundingClientRect().top ?? 0;
      if (top < 0 || top > 200) topRef.current?.scrollIntoView({ block: "start" });
    });
  }, [steps.length, stepIdx, save, stepId, s, hasWind]);

  const hh = planner.household_defaults[s.household];
  const houseName = households.find((h) => h.id === s.household)?.name ?? meta.name;
  const pct = isResult ? 100 : Math.round((stepIdx / inputSteps) * 100);

  return (
    <GlossCtx.Provider value={setGloss}>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness · Blackout power plan</p>
        <p>{meta.name} · {meta.place}</p>
      </div>
      <SignTitle
        kicker="Blackout power planner"
        title={isResult ? "Your power plan" : "Plan your blackout power"}
        sub={isResult ? `For ${houseName}. Worked out from what you want to keep running.` : planner.wizard.intro}
      />
      <div ref={topRef} className="pp scroll-mt-24">
        {!isResult ? (
          <div className="pp-progress no-print">
            <div className="pp-bar" role="progressbar" aria-label="Planner progress" aria-valuemin={0} aria-valuemax={inputSteps} aria-valuenow={stepIdx}>
              <i style={{ width: `${Math.max(6, pct)}%` }} />
            </div>
            <p className="pp-count">Question {stepIdx + 1} of {inputSteps}</p>
          </div>
        ) : null}

        {saveMsg ? (
            <p className="pp-save" role="status">
              {saveMsg === "saving" ? "Saving…" : saveMsg === "saved" ? "Answers saved for the household." : "Could not save your answers just now. Check your connection and press Next again."}
            </p>
          ) : null}
        {!isResult ? (
          <section className="paper-card pp-card" aria-live="polite">
            <h2 ref={headRef} tabIndex={-1} className="pp-q">{step.title}</h2>
            <StepBody
              step={step} s={s} patch={patch} planner={planner} options={options} households={households} hh={hh}
              hasWind={hasWind} householdId={householdId} setS={setS} touched={touched} live={live}
            />
          </section>
        ) : (
          <h2 ref={headRef} tabIndex={-1} className="sr-only">Your power plan</h2>
        )}

        {isResult && result ? (
          <Results
            r={result} s={s} planner={planner} catalog={catalog} hh={hh} houseName={houseName} base={base}
            onEdit={() => setStepIdx(0)} saveMsg={saveMsg} onRetry={() => void save(answersFor("appliances", s, hasWind))}
          />
        ) : null}

        <div className="pp-actions no-print">
          {stepId === "appliances" ? (
            <p className="pp-live" aria-live="polite">
              <span><b>{fmt(live.runningW)}</b> W</span>
              <span><b>{fmt(live.surgeW)}</b> W surge</span>
              <span><b>{fmt(live.dailyWh)}</b> Wh/day</span>
            </p>
          ) : null}
          <div className="pp-buttons">
            {stepIdx > 0 ? (
              <button type="button" className="print-btn alt" onClick={() => go(-1)}>Back</button>
            ) : (
              <Link href={`${base}/power`} className="print-btn alt">Cancel</Link>
            )}
            {!isResult ? (
              <button type="button" className="print-btn" onClick={() => go(1)}>
                {stepIdx === inputSteps - 1 ? "See my plan" : "Next"}
              </button>
            ) : (
              <PrintButton label="Print plan" addedLink={false} />
            )}
          </div>
        </div>
      </div>

      {glossCard ? (
        <div className="pp-glcard no-print" role="dialog" aria-label={glossCard.term}>
          <p className="pp-gltitle">{glossCard.term}</p>
          <p>{glossCard.plain}</p>
          <button type="button" className="print-btn alt" onClick={() => setGloss(null)}>Got it</button>
        </div>
      ) : null}
    </GlossCtx.Provider>
  );
}

/* ---------- one question per screen ---------- */

function RadioCards({ name, value, options, onChange }: { name: string; value: string | number; options: Array<{ value: string | number; label: string; plain?: string }>; onChange: (v: string) => void }) {
  return (
    <div className="pp-opts" role="radiogroup">
      {options.map((o) => (
        <label key={String(o.value)} className="pp-opt" data-on={String(o.value) === String(value)}>
          <input type="radio" name={name} value={String(o.value)} checked={String(o.value) === String(value)} onChange={() => onChange(String(o.value))} />
          <span>{o.label}{o.plain ? <small className="pp-opt-plain">{o.plain}</small> : null}</span>
        </label>
      ))}
    </div>
  );
}

function Help({ text }: { text?: string }) {
  return text ? <p className="pp-help">{text}</p> : null;
}

function StepBody({
  step, s, patch, planner, options, households, hh, hasWind, householdId, setS, touched, live,
}: {
  step: PlannerStep; s: State; patch: (p: Partial<State>) => void; planner: PlannerData; options: Record<string, Opt[]>;
  households: HouseholdLite[]; hh: PlannerData["household_defaults"][string] | undefined; hasWind: boolean; householdId: string;
  setS: React.Dispatch<React.SetStateAction<State>>; touched: React.MutableRefObject<boolean>; live: PlanResult;
}) {
  const stepOpts = (step.options ?? []).map((o) => (typeof o === "string" ? { value: o, label: o } : { value: o.value, label: o.label }));
  const q = <p className="pp-ask">{step.question}</p>;
  switch (step.id) {
    case "household":
      return (
        <>
          {q}
          <RadioCards
            name="household" value={s.household}
            options={households.filter((h) => planner.household_defaults[h.id]).map((h) => ({ value: h.id, label: `${h.name} · ${h.place}${h.id === householdId ? " (this house)" : ""}` }))}
            onChange={(v) => {
              touched.current = true;
              setS((cur) => {
                const def = (planner.household_defaults[v]?.defaults ?? {}) as Record<string, unknown>;
                const comfort = String((def.power_comfort as string | undefined) ?? cur.comfort ?? "comfortable");
                return {
                  ...cur, household: v, comfort, picks: applyComfortAdds(startersFor(planner, v), planner, v, "", comfort),
                  days: numberOr(def.power_days_offgrid, cur.days), budgetMonthly: numberOr(def.budget_monthly_gear, cur.budgetMonthly),
                  wind: String(def.wind_site ?? cur.wind), windMph: "", climate: String(def.climate_priorities ?? cur.climate), sun: String(def.power_sun_site ?? cur.sun),
                };
              });
            }}
          />
          {s.household !== householdId ? <p className="pp-note">You are planning for another house. We switched to that house&apos;s starter list.</p> : null}
          {hh?.who ? <p className="pp-help">{hh.who}</p> : null}
          <Help text={step.help} />
        </>
      );
    case "owned_gear":
      return <OwnedGearStep s={s} patch={patch} planner={planner} question={step.question} help={step.help} />;
    case "comfort":
      return <ComfortStep s={s} patch={patch} planner={planner} step={step} />;
    case "appliances":
      return <ApplianceStep s={s} patch={patch} planner={planner} hh={hh} question={step.question} help={step.help} />;
    case "days":
      return (<>{q}<RadioCards name="days" value={s.days} options={stepOpts} onChange={(v) => patch({ days: Number(v) })} /><Help text={step.help} /></>);
    case "budget":
      return (
        <>
          {q}
          <label className="pp-label" htmlFor="pp-budget">All at once (optional)</label>
          <div className="pp-money">
            <span aria-hidden="true">$</span>
            <input id="pp-budget" className="field" inputMode="numeric" placeholder="for example 1500" value={s.budgetTotal} onChange={(e) => patch({ budgetTotal: e.target.value.replace(/[^0-9.]/g, "") })} />
          </div>
          <label className="pp-label" htmlFor="pp-monthly">Or a monthly gear budget: <b>{money(s.budgetMonthly)}</b> a month</label>
          <input id="pp-monthly" type="range" min={0} max={1000} step={25} value={s.budgetMonthly} onChange={(e) => patch({ budgetMonthly: Number(e.target.value) })} className="w-full" />
          <Help text={step.help} />
        </>
      );
    case "own_or_rent":
      return (<>{q}<RadioCards name="own" value={s.own} options={options.own_or_rent ?? stepOpts} onChange={(v) => patch({ own: v })} /><Help text={step.help} /></>);
    case "fuel":
      return (<>{q}<RadioCards name="fuel" value={s.fuel} options={stepOpts} onChange={(v) => patch({ fuel: v })} /><Help text={step.help} /></>);
    case "sun":
      return (<>{q}<RadioCards name="sun" value={s.sun} options={stepOpts} onChange={(v) => patch({ sun: v })} /><Help text={step.help} /></>);
    case "wind":
      return (
        <>
          {q}
          {hasWind ? (
            <>
              <RadioCards name="wind" value={s.wind} options={options.wind_site ?? stepOpts} onChange={(v) => patch({ wind: v })} />
              <WindControls s={s} patch={patch} planner={planner} live={live} />
            </>
          ) : (
            <p className="pp-note">You rent, so wind power is off the table. Next question.</p>
          )}
          <h3 className="pp-sub">Which season should we plan around?</h3>
          <RadioCards name="climate" value={s.climate} options={options.climate_priorities ?? []} onChange={(v) => patch({ climate: v })} />
          <Help text={step.help} />
        </>
      );
    case "more":
      return <MoreStep s={s} patch={patch} options={options} step={step} live={live} />;
    default:
      return q;
  }
}

function gearType(planner: PlannerData, type: string) {
  return planner.owned_gear_types.find((t) => t.type === type);
}
function typesInCategory(planner: PlannerData, type: string) {
  const cur = gearType(planner, type);
  return planner.owned_gear_types.filter((t) => t.category === (cur?.category ?? type));
}

function OwnedGearStep({ s, patch, planner, question, help }: { s: State; patch: (p: Partial<State>) => void; planner: PlannerData; question?: string; help?: string }) {
  const phone = usePhoneWidth();
  const update = (uid: string, p: Partial<GearRow>) => patch({ gear: s.gear.map((r) => (r.uid === uid ? { ...r, ...p } : r)) });
  const remove = (uid: string) => patch({ gear: s.gear.filter((r) => r.uid !== uid) });
  return (
    <>
      <p className="pp-ask">{question}</p>
      {s.gear.length === 0 ? <p className="pp-dim">Nothing listed yet. Add what you already have, or press Next if you are starting from scratch.</p> : null}
      <ul className="pp-gear-list">
        {s.gear.map((row) => {
          const T = gearType(planner, row.type);
          const siblings = typesInCategory(planner, row.type);
          const cat = T?.category ?? "";
          const isGen = cat === "generator" || row.type.startsWith("generator_");
          const isStation = cat === "power_station";
          const isSolar = cat === "solar";
          const isBat = cat === "battery";
          const isGas = row.type === "fuel_gasoline";
          const isProp = row.type === "fuel_propane";
          const qtyLabel = isGas ? "Gallons on hand" : isProp ? "Pounds on hand" : "How many";
          return (
            <li key={row.uid} className="pp-gear-row sign-panel p-4">
              <div className="pp-gear-head">
                {siblings.length > 1 ? (
                  <select className="field" aria-label="Kind of gear" value={row.type} onChange={(e) => update(row.uid, { type: e.target.value })}>
                    {siblings.map((t) => <option key={t.type} value={t.type}>{displayName(t, phone)}</option>)}
                  </select>
                ) : <p className="pp-gear-name">{displayName(T, phone, row.type)}</p>}
                <button type="button" className="pp-gear-remove" onClick={() => remove(row.uid)} aria-label={`Remove ${T?.name ?? row.type}`}>Remove</button>
              </div>
              {T?.help ? <p className="pp-help">{T.help}</p> : null}
              <div className="pp-gear-fields">
                <label>
                  <span>{qtyLabel}</span>
                  <input className="field" inputMode="decimal" value={row.qty} placeholder={isGas || isProp ? "0" : "1"} onChange={(e) => update(row.uid, { qty: e.target.value.replace(/[^0-9.]/g, "") })} />
                </label>
                {isGen ? (
                  <>
                    <label>
                      <span>Running watts</span>
                      <input className="field" inputMode="numeric" value={row.running_w} placeholder={T?.running_w ? `typical ${T.running_w}` : ""} onChange={(e) => update(row.uid, { running_w: e.target.value.replace(/[^0-9]/g, "") })} />
                    </label>
                    <label>
                      <span>Starting watts</span>
                      <input className="field" inputMode="numeric" value={row.surge_w} placeholder={T?.surge_w ? `typical ${T.surge_w}` : "optional"} onChange={(e) => update(row.uid, { surge_w: e.target.value.replace(/[^0-9]/g, "") })} />
                    </label>
                    {row.type === "generator_dual_fuel" || T?.fuel === "either" ? (
                      <label>
                        <span>Fuel</span>
                        <select className="field" value={row.fuel || "either"} onChange={(e) => update(row.uid, { fuel: e.target.value })}>
                          <option value="either">Either</option>
                          <option value="gasoline">Gasoline</option>
                          <option value="propane">Propane</option>
                        </select>
                      </label>
                    ) : null}
                  </>
                ) : null}
                {isStation ? (
                  <>
                    <label>
                      <span>Watt-hours (Wh)</span>
                      <input className="field" inputMode="numeric" value={row.wh} placeholder={T?.wh ? `typical ${T.wh}` : ""} onChange={(e) => update(row.uid, { wh: e.target.value.replace(/[^0-9]/g, "") })} />
                    </label>
                    <label>
                      <span>Output watts</span>
                      <input className="field" inputMode="numeric" value={row.w} placeholder={T?.w ? `typical ${T.w}` : ""} onChange={(e) => update(row.uid, { w: e.target.value.replace(/[^0-9]/g, "") })} />
                    </label>
                    <label>
                      <span>Starting watts</span>
                      <input className="field" inputMode="numeric" value={row.surge_w} placeholder={T?.surge_w ? `typical ${T.surge_w}` : "optional"} onChange={(e) => update(row.uid, { surge_w: e.target.value.replace(/[^0-9]/g, "") })} />
                    </label>
                  </>
                ) : null}
                {isSolar ? (
                  <label>
                    <span>Watts per panel</span>
                    <input className="field" inputMode="numeric" value={row.w} placeholder={T?.w ? `typical ${T.w}` : "160"} onChange={(e) => update(row.uid, { w: e.target.value.replace(/[^0-9]/g, "") })} />
                  </label>
                ) : null}
                {isBat ? (
                  <label>
                    <span>Watt-hours (Wh)</span>
                    <input className="field" inputMode="numeric" value={row.wh} placeholder={T?.wh ? `typical ${T.wh}` : ""} onChange={(e) => update(row.uid, { wh: e.target.value.replace(/[^0-9]/g, "") })} />
                  </label>
                ) : null}
              </div>
              {T?.typical_range ? <p className="pp-dim">{T.typical_range}</p> : null}
            </li>
          );
        })}
      </ul>
      <div className="pp-gear-add">
        <p className="pp-label">Add something you already have</p>
        <div className="pp-gear-add-btns">
          {ADD_GEAR.map((b) => (
            <button key={b.type} type="button" className="chip" onClick={() => patch({ gear: [...s.gear, emptyGear(b.type)] })}>{b.label}</button>
          ))}
        </div>
      </div>
      <Help text={help ? help.replace(/`power_owned_generator_w`/g, "the generator size already on your profile").replace("power_owned_generator_w", "the generator size already on your profile") : help} />
    </>
  );
}

function ComfortStep({ s, patch, planner, step }: { s: State; patch: (p: Partial<State>) => void; planner: PlannerData; step: PlannerStep }) {
  const phone = usePhoneWidth();
  const opts = COMFORT_ORDER.map((id) => {
    const lv = planner.comfort_levels[id];
    const plain = id === "normal_life" ? `${lv?.plain ?? ""} ${GAS_LOAD_NOTE}`.trim() : lv?.plain;
    const longLabel = lv?.wizard_label ?? lv?.label ?? id;
    const label = phone && id === "normal_life" ? "Normal life" : longLabel;
    return { value: id, label, plain };
  });
  return (
    <>
      <p className="pp-ask">{step.question}</p>
      <RadioCards
        name="comfort"
        value={s.comfort || "comfortable"}
        options={opts}
        onChange={(v) => patch({ comfort: v, picks: applyComfortAdds(s.picks, planner, s.household, s.comfort, v) })}
      />
      {s.comfort === "normal_life" ? <p className="pp-note">{GAS_LOAD_NOTE}</p> : null}
      <Help text={step.help} />
    </>
  );
}

function ApplianceStep({
  s, patch, planner, hh, question, help,
}: { s: State; patch: (p: Partial<State>) => void; planner: PlannerData; hh: PlannerData["household_defaults"][string] | undefined; question?: string; help?: string }) {
  const phone = usePhoneWidth();
  const [info, setInfo] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", watts: "", hours: "" });
  const picked = new Map(s.picks.map((p) => [p.id, p]));
  const groups = useMemo(() => {
    const m = new Map<string, PlannerApp[]>();
    for (const a of planner.appliances) m.set(a.category, [...(m.get(a.category) ?? []), a]);
    return [...m.entries()];
  }, [planner]);
  const set = (id: string, change: Partial<Pick> | null, app: PlannerApp) => {
    if (change === null) return patch({ picks: s.picks.filter((p) => p.id !== id) });
    const cur = picked.get(id);
    if (!cur) return patch({ picks: [...s.picks, { id, qty: 1, hours: app.default_hours_per_day, ...change }] });
    patch({ picks: s.picks.map((p) => (p.id === id ? { ...p, ...change } : p)) });
  };
  const here = s.household;
  return (
    <>
      <p className="pp-ask">{question}</p>
      {s.comfort === "normal_life" ? <p className="pp-note">{GAS_LOAD_NOTE}</p> : null}
      {hh?.notes?.length ? (
        <details className="pp-details">
          <summary>Notes for your house</summary>
          <ul>{hh.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </details>
      ) : null}
      {groups.map(([category, apps]) => (
        <fieldset key={category} className="pp-group">
          <legend>{category}</legend>
          <ul>
            {apps.map((a) => {
              const p = picked.get(a.id);
              const pills = flagPills(a);
              const elsewhere = COUNTED_ONCE_AT[a.id] && COUNTED_ONCE_AT[a.id] !== here;
              return (
                <li key={a.id} className="pp-app" data-on={Boolean(p)}>
                  <div className="pp-app-row">
                    <label className="pp-app-main">
                      <input type="checkbox" checked={Boolean(p)} onChange={(e) => set(a.id, e.target.checked ? {} : null, a)} />
                      <span>
                        {displayName(a, phone)}
                        {pills.map((t) => <em key={t} className="pp-pill">{t}</em>)}
                      </span>
                    </label>
                    <button type="button" className="pp-i" aria-expanded={info === a.id} aria-label={`About ${a.name}`} onClick={() => setInfo(info === a.id ? null : a.id)}>i</button>
                  </div>
                  {info === a.id ? <p className="pp-help">{a.help} <span className="pp-dim">({fmt(a.running_w)} W running{a.surge_w ? `, ${fmt(a.surge_w)} W extra to start` : ""})</span></p> : null}
                  {elsewhere ? (
                    <p className="pp-help">This one is shared with another household and counted once, on the other house’s list. Check it only if you run it on your own power.</p>
                  ) : null}
                  {p ? (
                    <div className="pp-ctl">
                      <span className="pp-qty" role="group" aria-label={`How many ${a.name}`}>
                        <button type="button" aria-label="One fewer" onClick={() => set(a.id, { qty: Math.max(1, p.qty - 1) }, a)}>−</button>
                        <output>{p.qty}</output>
                        <button type="button" aria-label="One more" onClick={() => set(a.id, { qty: Math.min(20, p.qty + 1) }, a)}>+</button>
                      </span>
                      <label className="pp-hours">
                        <input
                          className="field" type="number" inputMode="decimal" min={0} max={24} step={0.5} value={p.hours}
                          onChange={(e) => set(a.id, { hours: Math.max(0, Math.min(24, Number(e.target.value) || 0)) }, a)}
                          aria-label={`Hours a day for ${a.name}`}
                        />
                        <span>hours a day</span>
                      </label>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </fieldset>
      ))}
      <fieldset className="pp-group">
        <legend>Something else</legend>
        <p className="pp-help">Not on the list? Give it a name, the watts (look for “W” on its label, or amps × 120) and the hours a day.</p>
        {s.custom.map((c, i) => (
          <p key={i} className="pp-custom">
            <b>{c.name || "Something else"}</b> · {fmt(c.running_w)} W · {c.hours} h a day
            <button type="button" className="pp-link" onClick={() => patch({ custom: s.custom.filter((_, j) => j !== i) })}>Remove</button>
          </p>
        ))}
        <div className="pp-add">
          <input className="field" placeholder="Name" aria-label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input className="field" placeholder="Watts" aria-label="Watts" inputMode="numeric" value={draft.watts} onChange={(e) => setDraft({ ...draft, watts: e.target.value.replace(/[^0-9]/g, "") })} />
          <input className="field" placeholder="Hours/day" aria-label="Hours a day" inputMode="decimal" value={draft.hours} onChange={(e) => setDraft({ ...draft, hours: e.target.value.replace(/[^0-9.]/g, "") })} />
          <button
            type="button" className="print-btn alt" disabled={!draft.name.trim() || !Number(draft.watts)}
            onClick={() => { patch({ custom: [...s.custom, { name: draft.name.trim(), running_w: Number(draft.watts), hours: Math.min(24, Number(draft.hours) || 1) }] }); setDraft({ name: "", watts: "", hours: "" }); }}
          >
            Add
          </button>
        </div>
      </fieldset>
      <Help text={help} />
    </>
  );
}

const CPAP_MAKES: Opt[] = [
  { value: "resmed_airsense_11", label: "ResMed AirSense 11" },
  { value: "resmed_airsense_10", label: "ResMed AirSense 10" },
  { value: "resmed_airmini", label: "ResMed AirMini" },
  { value: "philips_dreamstation", label: "Philips DreamStation" },
  { value: "other_or_unknown", label: "Other, or not sure" },
];

type TurbineOpt = { id: string; label: string; rated_w: number; volts: number; plain?: string };
function WindControls({ s, patch, planner, live }: { s: State; patch: (p: Partial<State>) => void; planner: PlannerData; live: PlanResult }) {
  const turbines = ((planner as PlannerData & { wind_turbines?: TurbineOpt[] }).wind_turbines ?? []);
  const climate = (planner as PlannerData & { climate?: { households?: Record<string, { wind?: { default_avg_mph?: number; note?: string } }> } }).climate;
  const areaMph = climate?.households?.[s.household]?.wind?.default_avg_mph;
  const areaNote = climate?.households?.[s.household]?.wind?.note;
  const w = live.wind;
  return (
    <div className="pp-wind">
      <h3 className="pp-sub">Average wind speed</h3>
      <label className="pp-label" htmlFor="pp-wind-mph">Yearly average where the turbine would stand, in mph (optional)</label>
      <input
        id="pp-wind-mph" className="field" inputMode="decimal" value={s.windMph}
        placeholder={areaMph ? `Area average: ${areaMph} mph` : "for example 8"}
        onChange={(e) => patch({ windMph: e.target.value.replace(/[^0-9.]/g, "") })}
      />
      <p className="pp-help">
        {areaMph ? `Left blank, we use ${areaMph} mph, the long-term NASA POWER average at about 33 ft for your area. ` : ""}
        A taller tower or open land can be 15 to 25% windier. Below about 9 to 10 mph average a small turbine makes very little, so wind is usually a supplement to solar.
        {areaNote ? ` ${areaNote}` : ""}
      </p>
      <label className="pp-opt pp-wind-use" data-on={s.useWind}>
        <input type="checkbox" checked={s.useWind} onChange={(e) => patch({ useWind: e.target.checked })} />
        <span>Add a small wind turbine to my plan</span>
      </label>
      {s.useWind ? (
        <>
          <h3 className="pp-sub">Turbine size</h3>
          <RadioCards
            name="wind-turbine" value={s.windW}
            options={turbines.map((t) => ({ value: t.rated_w, label: t.label, plain: t.plain }))}
            onChange={(v) => patch({ windW: Number(v) })}
          />
        </>
      ) : null}
      {w?.note ? <p className="pp-note" data-testid="wind-note">{w.note}</p> : null}
    </div>
  );
}

function MoreStep({ s, patch, options, step, live }: { s: State; patch: (p: Partial<State>) => void; options: Record<string, Opt[]>; step: PlannerStep; live: PlanResult }) {
  const hasCpap = s.picks.some((p) => p.id.startsWith("cpap")) || Boolean(live.medical?.cpap_count);
  const hasCentralAc = s.picks.some((p) => /^central_ac|^heat_pump/.test(p.id));
  const ownsGeneratorInGear = s.gear.some((g) => g.type.startsWith("generator_"));
  const ownsGenerator = s.owned.some((o) => o.includes("generator")) && !ownsGeneratorInGear;
  const ownsHome = s.own === "own" || s.own === "family_land";
  const toggle = (v: string) => patch({ owned: s.owned.includes(v) ? s.owned.filter((x) => x !== v) : [...s.owned, v] });
  return (
    <>
      <p className="pp-ask">{step.question}</p>
      <fieldset className="pp-group">
        <legend>Do you already own a generator or solar?</legend>
        <div className="pp-opts">
          {(options.power_already_owned ?? []).map((o) => (
            <label key={o.value} className="pp-opt" data-on={s.owned.includes(o.value)}>
              <input type="checkbox" checked={s.owned.includes(o.value)} onChange={() => toggle(o.value)} />
              <span>{o.label}</span>
            </label>
          ))}
        </div>
        <p className="pp-help">Leave all unchecked if you have neither.</p>
      </fieldset>
      {ownsGenerator ? (
        <div className="pp-fieldrow">
          <label className="pp-label" htmlFor="pp-gen">Running watts of your generator (see the label)</label>
          <input id="pp-gen" className="field" inputMode="numeric" placeholder="for example 3500" value={s.ownedGenW} onChange={(e) => patch({ ownedGenW: e.target.value.replace(/[^0-9]/g, "") })} />
        </div>
      ) : null}
      {ownsHome ? (
        <div className="pp-fieldrow">
          <label className="pp-label" htmlFor="pp-panel">What brand is your electrical panel (breaker box)? The label inside the door tells you.</label>
          <select id="pp-panel" className="field" value={s.panel} onChange={(e) => patch({ panel: e.target.value })}>
            {(options.panel_brand ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <p className="pp-help">This decides which interlock kit fits.</p>
        </div>
      ) : null}
      <div className="pp-fieldrow">
        <label className="pp-label" htmlFor="pp-water">Well or city water?</label>
        <select id="pp-water" className="field" value={s.water} onChange={(e) => patch({ water: e.target.value })}>
          <option value="">Not sure</option>
          {(options.water_source ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      {hasCpap ? (
        <div className="pp-fieldrow">
          <label className="pp-label" htmlFor="pp-cpap">What kind of CPAP is it?</label>
          <select id="pp-cpap" className="field" value={s.cpapMake} onChange={(e) => patch({ cpapMake: e.target.value })}>
            {CPAP_MAKES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <p className="pp-help">This picks the right battery and cable.</p>
        </div>
      ) : null}
      {hasCentralAc ? (
        <label className="pp-opt" data-on={s.softStart}>
          <input type="checkbox" checked={s.softStart} onChange={(e) => patch({ softStart: e.target.checked })} />
          <span>My central AC has a soft-start kit</span>
        </label>
      ) : null}
    </>
  );
}

/* ---------- the plan ---------- */

function Stat({ big, unit, label }: { big: string; unit: string; label: string }) {
  return (
    <div className="pp-stat">
      <p className="pp-statn">{big}<small> {unit}</small></p>
      <p className="pp-statl">{label}</p>
    </div>
  );
}

function List({ items, gl = false }: { items?: string[]; gl?: boolean }) {
  if (!items?.length) return null;
  return <ul className="pp-list">{items.map((t) => <li key={t}>{gl ? <Gl text={t} /> : t}</li>)}</ul>;
}

function Results({
  r, s, planner, catalog, hh, houseName, base, onEdit, saveMsg, onRetry,
}: {
  r: PlanResult; s: State; planner: PlannerData; catalog: PlannerCatalog; hh: PlannerData["household_defaults"][string] | undefined;
  houseName: string; base: string; onEdit: () => void; saveMsg: string; onRetry: () => void;
}) {
  const phone = usePhoneWidth();
  const tier = planner.tiers[r.tier];
  const open = useContext(GlossCtx);
  const byKey = useMemo(() => new Map(catalog.categories.flatMap((c) => c.items).map((i) => [i.key, i])), [catalog]);
  const itemLabel = (item: { id?: string; name: string; generic_name?: string; short_name?: string } | undefined, fallback = "") => {
    if (!item) return fallback;
    if (phone) {
      const short = item.short_name || catalogShort(planner, item.id) || byKey.get(item.id ?? "")?.short_name;
      if (short) return short;
    }
    return item.generic_name ?? item.name ?? fallback;
  };
  // the planner's text names catalog products by id ("pw022"); show the product name instead
  const nice = (t: string | null) => (t ? t.replace(/\bp[wx]\d{3}\b/g, (id) => byKey.get(id)?.generic_name ?? byKey.get(id)?.name ?? id) : t);
  const medical = r.medical && r.medical.cpap_count > 0 ? r.medical : null;
  const cpapUser = hh?.per_person_items?.cpap_dry?.user;
  const phases = [1, 2, 3].map((n) => ({
    n, lines: r.shoppingList.filter((l) => l.phase === n),
    total: Object.entries(r.budget?.phase_totals ?? {}).find(([k]) => k.startsWith(`phase${n}`))?.[1] ?? 0,
  }));
  const range = tier?.cost_range_usd;
  const wx = r.allWeather;
  const electrician = (name: string) => /interlock|transfer switch|inlet/i.test(name);
  return (
    <div className="pp-results">
      <div className="pp-stats paper-card">
        <Stat big={fmt(r.runningW)} unit="W" label="running at once" />
        <Stat big={fmt(r.surgeW)} unit="W" label="extra for a second to start the biggest motor" />
        <Stat big={fmt(r.dailyWh)} unit="Wh" label={`a day (about ${(r.dailyWh / 1000).toFixed(1)} kWh)`} />
        <button type="button" className="pp-link" onClick={() => open("Watt-hour")}>What do these numbers mean?</button>
      </div>

      {r.comfort_estimates && Object.keys(r.comfort_estimates).length ? (
        <section className="paper-card pp-comfort" aria-labelledby="pp-comfort">
          <h2 id="pp-comfort" className="font-display">How comfortable, and what it takes</h2>
          <p className="pp-dim">These three levels are estimates from the things you checked. The one you chose is highlighted. You can go back and pick a different level.</p>
          <ul className="pp-comfort-grid">
            {COMFORT_ORDER.map((id) => {
              const e = r.comfort_estimates?.[id];
              if (!e) return null;
              const label = phone && id === "normal_life" ? "Normal life" : (e.label || planner.comfort_levels[id]?.label || id);
              const chosen = (r.comfort || s.comfort) === id;
              return (
                <li key={id} className="pp-comfort-card" data-on={chosen}>
                  {chosen ? <p className="pp-badge">You chose this</p> : null}
                  <h3>{label}</h3>
                  <p className="pp-comfort-nums"><b>{fmt(e.runningW)} W</b> running · <b>{fmt(e.surgeW)} W</b> start-up · <b>{fmt(e.dailyWh)} Wh</b> a day</p>
                  <p className="pp-dim">{e.itemCount} item{e.itemCount === 1 ? "" : "s"}{e.designSeason ? ` · sized for ${e.designSeason}` : ""}</p>
                  {planner.comfort_levels[id]?.plain ? <p className="pp-help">{planner.comfort_levels[id].plain}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {r.owned || r.gap ? (
        <section className="paper-card pp-owned" aria-labelledby="pp-owned" data-covered={r.gap?.covered || r.generator?.owned ? "yes" : "no"}>
          <h2 id="pp-owned" className="font-display">What you already have</h2>
          {r.gap?.covered || r.generator?.owned ? (
            <p className="pp-note strong">Your current generator covers it{r.owned?.runningW ? ` (about ${fmt(r.owned?.runningW)} running watts)` : ""}.</p>
          ) : null}
          {r.owned?.hasGenerator || r.owned?.hasStation || (r.owned?.panelW ?? 0) > 0 || (r.owned?.storedWh ?? 0) > 0 ? (
            <p>
              {r.owned?.hasGenerator ? <>Your generator can run about <b>{fmt(r.owned?.runningW)} W</b> and start about <b>{fmt(r.owned?.startingW)} W</b>. </> : null}
              {r.owned?.hasStation ? <>A power station is already in the plan. </> : null}
              {(r.owned?.panelW ?? 0) > 0 ? <>Your panels add about <b>{fmt(r.owned?.panelW)} W</b>. </> : null}
              {(r.owned?.storedWh ?? 0) > 0 ? <>Stored batteries: about <b>{fmt(r.owned?.storedWh)} Wh</b> usable. </> : null}
              {r.owned?.solarDailyWh ? <>On a clear day the panels would make about <b>{fmt(r.owned?.solarDailyWh)} Wh</b>. </> : null}
              {r.gap?.fuelDaysOnHand != null ? <>The fuel you have on hand would last about <b>{r.gap.fuelDaysOnHand} days</b> at this load. </> : null}
            </p>
          ) : <p className="pp-dim">You have not listed any backup power yet, so this plan sizes everything from scratch.</p>}
          {r.gap && !r.gap.covered ? (
            <div className="pp-gap">
              <h3 className="pp-sub">What is still missing</h3>
              {r.gap.surgeOnly && r.gap.softStartFixes ? (
                <p>Your generator can keep everything running. The only shortfall is the start-up jolt on the air conditioner. A soft-start kit (below) usually fixes that, so you may not need a bigger generator.</p>
              ) : (
                <p>
                  Gap: {r.gap.runningW ? <><b>{fmt(r.gap.runningW)} W</b> more running</> : "running watts are covered"}
                  {r.gap.surgeW ? <> · <b>{fmt(r.gap.surgeW)} W</b> more to start the biggest motor</> : " · starting watts are covered"}
                  {r.gap.dailyWh ? <> · <b>{fmt(r.gap.dailyWh)} Wh</b> more a day</> : null}.
                </p>
              )}
            </div>
          ) : null}
        </section>
      ) : null}

      {medical ? (
        <section className="paper-card pp-medical" aria-labelledby="pp-med">
          <p className="pp-badge">Medical plan · battery only</p>
          <h2 id="pp-med" className="font-display">{cpapUser ? `${cpapUser}’s CPAP: runs without a generator` : "CPAP: runs without a generator"}</h2>
          <p className="pp-big"><Gl text={medical.battery_only_option} /></p>
          <ul className="pp-list">
            <li>{medical.cpap_count === 1 ? "One CPAP machine" : `${medical.cpap_count} CPAP machines`} in this plan. Turn the humidifier off on battery.</li>
            {medical.nights_per_battery_estimate ? <li>About {medical.nights_per_battery_estimate} night per charge for each 95 Wh battery.</li> : null}
            <li>Charge the battery by day from the power station or a solar panel, and keep one full spare.</li>
          </ul>
          {medical.cable_note ? <p className="pp-note">{nice(medical.cable_note)}</p> : null}
          {medical.oxygen_note ? <p className="pp-note">{medical.oxygen_note}</p> : null}
          <h3 className="pp-sub">Buy for the CPAP</h3>
          <ul className="pp-buy">
            {medical.products.map((id) => {
              const item = byKey.get(id);
              const line = r.shoppingList.find((l) => l.id === id);
              if (!item) return null;
              return (
                <li key={id}>
                  <span>{line && line.qty > 1 ? `${line.qty} × ` : ""}{itemLabel(item)}</span>
                  <span className="pp-price">{item.price !== null && item.price !== undefined ? money(item.price) : "Ask for price"}</span>
                  {item.url ? <ExternalLink href={item.url} className="pp-link">Where to buy</ExternalLink> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="paper-card pp-tier" aria-labelledby="pp-tier">
        <p className="pp-badge alt">Your best fit</p>
        <h2 id="pp-tier" className="font-display">{displayName({ name: r.tierLabel, short_name: tier?.short_name }, phone)}</h2>
        {r.gap?.covered || r.generator?.owned ? (
          <p className="pp-note strong">Your current generator covers it, so we are not recommending a new generator.</p>
        ) : r.tierSummary ? <p className="pp-big">{r.tierSummary}</p> : null}
        <List items={r.explain} gl />
        {range ? (
          <p className="pp-cost">
            <b>Typical cost:</b> {money(range.low)} to {money(range.high)} <span className="pp-dim">(parts only, priced {planner.priced ?? ""}; no shipping, tax or electrician)</span>
          </p>
        ) : null}
        <p className={r.tier === "D" ? "pp-note strong" : "pp-note"}>Tier D whole-home systems need an installer quote.</p>
        {r.warnings.length ? (
          <>
            <h3 className="pp-sub">Watch out for</h3>
            <List items={r.warnings} gl />
          </>
        ) : null}
        <div className="pp-cols">
          {tier?.pros?.length ? <div><h3 className="pp-sub">Good about it</h3><List items={tier.pros} gl /></div> : null}
          {tier?.cons?.length ? <div><h3 className="pp-sub">Not so good</h3><List items={tier.cons} gl /></div> : null}
        </div>
        {tier?.safety?.length ? <details className="pp-details" open><summary>Safety</summary><List items={tier.safety} gl /></details> : null}
        {tier?.maintenance?.length ? <details className="pp-details"><summary>Upkeep</summary><List items={tier.maintenance} gl /></details> : null}
      </section>

      <div className="pp-safe-label" role="note">
        <b>An electrician installs interlocks, transfer switches and inlets.</b> Never plug a generator into a wall outlet or wire it to the house yourself.
      </div>

      <section className="paper-card pp-sizes" aria-labelledby="pp-sizes">
        <h2 id="pp-sizes" className="font-display">What size to get</h2>
        <div className="pp-cols">
          <div>
            <h3 className="pp-sub">Generator</h3>
            {r.gap?.covered || r.generator?.owned ? (
              <>
                <p className="pp-note strong">Your current generator covers it.</p>
                <p>About {fmt(r.owned?.runningW ?? r.generator?.running_w)} running watts, {fmt(r.owned?.startingW ?? r.generator?.starting_w)} starting watts. This list needs about {fmt(r.runningW)} running and {fmt(r.surgeW)} to start.</p>
                <p className="pp-note">Confirm generator specs on its label.</p>
              </>
            ) : r.generator ? (
              <>
                <p><b>{displayName({ name: r.generator.name, short_name: r.generator.short_name || catalogShort(planner, r.generator.id) }, phone)}</b></p>
                <p>Needs at least about {fmt(r.generatorRequiredW)} W of <Gl text="running watts" /> so it is not strained{r.owned?.hasGenerator ? `, sized around the ${fmt(r.owned?.runningW)} W you already have` : ""}.</p>
                {r.generator.outlets ? <p className="pp-dim">Outlets: {r.generator.outlets}</p> : null}
                <p className="pp-note strong">Confirm generator specs on its label.</p>
                {r.generator.spec_confidence ? <p className="pp-dim">{r.generator.spec_confidence}</p> : null}
              </>
            ) : (
              <p>No generator in this plan.{s.fuel === "none" ? " You chose solar and batteries only." : ""}</p>
            )}
          </div>
          <div>
            <h3 className="pp-sub">Battery</h3>
            {r.batteryWh ? (
              <>
                <p><b>{fmt(r.batteryWh)} Wh</b> <span className="pp-dim">for the critical items</span></p>
                {r.station ? <p>{r.station.units} × power station of {fmt(r.station.wh_each)} Wh ({fmt(r.station.ac_w_each)} W out).</p> : null}
              </>
            ) : <p>No battery needed.</p>}
          </div>
          <div>
            <h3 className="pp-sub">Solar</h3>
            {r.solarW ? (
              <>
                <p><b>{fmt(r.solarW)} W</b> of panels ({r.panelCount} × 160 W)</p>
                <p className="pp-dim">Sized for {r.designSeason ?? "winter"} sun, about {r.sunHoursUsed} <Gl text="peak sun hours" /> a day. Covers about {r.solarCoveragePct}% of the daily use.</p>
              </>
            ) : <p>No solar in this plan.</p>}
          </div>
          <div>
            <h3 className="pp-sub">Fuel for {s.days} days</h3>
            {r.fuel?.applies ? (
              <>
                <p><b>{r.fuel.gasoline_gal_storage} gal</b> of gasoline ({r.fuel.gasoline_cans_5gal} five-gallon cans), or <b>{r.fuel.propane_lb_storage} lb</b> of propane ({r.fuel.propane_20lb_cylinders} twenty-pound cylinders).</p>
                <p className="pp-dim">About {r.fuel.gasoline_gal_per_day} gal or {r.fuel.propane_lb_per_day} lb a day.</p>
                {r.fuel.shelf_life?.propane ? <p className="pp-dim">Propane: {r.fuel.shelf_life.propane}. Stabilized gasoline: {r.fuel.shelf_life.gasoline_stabilized_months}.</p> : null}
                <List items={r.fuel.notes} gl />
              </>
            ) : <p>No fuel needed.</p>}
          </div>
        </div>
        {r.wind?.note ? <p className="pp-dim" data-testid="result-wind">Wind: {r.wind.note}</p> : null}
        {r.smallSpace?.note ? <p className="pp-dim" data-testid="result-small-space">Small heater and air conditioner: {r.smallSpace.note}</p> : null}
      </section>

      {wx ? (
        <section className="paper-card pp-weather" aria-labelledby="pp-wx">
          <h2 id="pp-wx" className="font-display">Bad weather</h2>
          <dl>
            {wx.cloudy ? <><dt>Cloudy days</dt><dd><Gl text={wx.cloudy} /></dd></> : null}
            {wx.calm ? <><dt>Calm days (no wind)</dt><dd><Gl text={wx.calm} /></dd></> : null}
            {wx.snowy ? <><dt>Snow and ice</dt><dd><Gl text={wx.snowy} /></dd></> : null}
            {wx.long_outage ? <><dt>A long outage</dt><dd><Gl text={wx.long_outage} /></dd></> : null}
            {wx.hot && (s.climate === "hot" || s.climate === "both") ? <><dt>Hot weather</dt><dd><Gl text={wx.hot} /></dd></> : null}
            {wx.cold && (s.climate === "cold" || s.climate === "both") ? <><dt>Cold weather</dt><dd><Gl text={wx.cold} /></dd></> : null}
            {wx.household_notes ? Object.entries(wx.household_notes).map(([k, v]) => <div key={k} className="contents"><dt>For your house ({k})</dt><dd><Gl text={v} /></dd></div>) : null}
          </dl>
        </section>
      ) : null}

      <section className="paper-card pp-shop" aria-labelledby="pp-shop">
        <h2 id="pp-shop" className="font-display">{r.owned?.hasGenerator || r.owned?.hasStation || (r.owned?.panelW ?? 0) > 0 ? "What you still need, in order" : "What to buy, in order"}</h2>
        {r.shoppingList.length === 0 ? <p className="pp-note">The shopping list is empty: you already have what this plan needs.</p> : null}
        <p className="pp-big">
          Everything: <b>{money(r.totalCost)}</b>
          {r.budget?.budget_total ? (
            <> · your budget {money(r.budget.budget_total)}: {r.budget.fits ? "it all fits" : `phase${(r.budget.phases_that_fit ?? 0) === 1 ? "" : "s"} 1${(r.budget.phases_that_fit ?? 0) > 1 ? `–${r.budget.phases_that_fit}` : ""} fit${(r.budget.phases_that_fit ?? 0) === 1 ? "s" : ""}, buy in order`}</>
          ) : null}
        </p>
        {phases.map(({ n, lines, total }) => (lines.length ? (
          <div key={n} className="pp-phase">
            <h3 className="pp-sub">{PHASE_NAME[n].title}</h3>
            <p className="pp-dim">{PHASE_NAME[n].sub} Subtotal {money(total)}.</p>
            {n === 3 ? <p className="pp-note">An electrician installs interlocks, transfer switches and inlets.</p> : null}
            <ul className="pp-buy">
              {lines.map((l) => (
                <li key={l.id}>
                  <span>
                    <b>{l.qty > 1 ? `${l.qty} × ` : ""}{itemLabel(l)}</b>
                    {electrician(l.name) ? <em className="pp-pill">Electrician installs</em> : null}
                    {l.reason ? <small className="pp-dim block">{nice(l.reason)}</small> : null}
                  </span>
                  <span className="pp-price">{l.line_total !== null ? <>{money(l.line_total)}{l.qty > 1 ? <small className="pp-dim block">{money(l.price)} each</small> : null}</> : "Price not listed"}</span>
                  {l.url ? <ExternalLink href={l.url} className="pp-link">Where to buy</ExternalLink> : <span className="pp-dim">Ask for a quote</span>}
                </li>
              ))}
            </ul>
          </div>
        ) : null))}
        <p className="pp-dim">Prices from {planner.priced ?? "Dec 4, 2026"}, before shipping and tax. Electrician and permit costs are not included.</p>
        <p className="pp-note">Confirm generator specs on its label before you buy.</p>
      </section>

      <section className="paper-card pp-gloss" aria-labelledby="pp-gl">
        <h2 id="pp-gl" className="font-display">Words we used</h2>
        <p className="pp-dim">Tap an underlined word anywhere above, or find it here.</p>
        <ul className="pp-glossary">
          {planner.glossary.map((g) => (
            <li key={g.term}><details><summary>{g.term}</summary><p>{g.plain}</p></details></li>
          ))}
        </ul>
      </section>

      <p className="pp-after no-print">
        <button type="button" className="print-btn alt" onClick={onEdit}>Change my answers</button>
        <Link href={`${base}/power`} className="print-btn alt"><Icon name="plug" className="ico" /> Back to the Power list</Link>
        {saveMsg === "error" ? <button type="button" className="print-btn" onClick={onRetry}>Try saving again</button> : null}
      </p>
      <ul className="pp-caveats">{planner.caveats.map((c) => <li key={c}>{c.replace(/(?:pw|px)\d{3}(?:, (?:pw|px)\d{3})*(?: and (?:pw|px)\d{3})?/g, "the items listed here")}</li>)}</ul>
      <p className="sr-only">{houseName}</p>
    </div>
  );
}

/** The saved plan worked out from profile answers, without the wizard (used by the printable binder). Runs in the browser, offline too. */
export function planForAnswers(answers: Answers, planner: PlannerData, catalog: PlannerCatalog, householdId: string): PlanResult {
  const s = buildState(answers, planner, householdId);
  return plan(planInput(s), plannerRespectingUnchecks(planner, s), catalog);
}
