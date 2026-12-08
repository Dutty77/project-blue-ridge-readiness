// Personalizes a household's lists from its profile answers (the content team's applies_if / qty_formula grammar, see
// data/shared/questions.json "applies_if_syntax"). Only lists that carry conditions are changed: a house whose
// files have no applies_if or qty_formula (the original four) comes back untouched.
//   - an item, category or section whose applies_if is not true is hidden; an unanswered question (null) hides it
//   - qty_formula / per_pet_qty / qty_per_user_per_year size the item from the repeater entries (pets, cpaps, ...)
import { evalCondition, matchingEntries, type Condition } from "@/lib/conditions";

type Answers = Record<string, unknown>;
type Obj = Record<string, unknown>;

export function hasConditions(raw: string): boolean {
  return /"applies_if":\s*\{/.test(raw) || raw.includes('"qty_formula":{') || raw.includes('"qty_formula": {');
}

// ---------- tiny arithmetic evaluator for per_pet expressions: numbers, names, + - * / **, ( ), max(), min(), ceil(), round() ----------
type Tok = { t: "num" | "id" | "op"; v: string };
function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const re = /\s*(\d+\.?\d*|\.\d+|[A-Za-z_][A-Za-z0-9_]*|\*\*|[-+*/(),])/y;
  let m: RegExpExecArray | null;
  let pos = 0;
  while (pos < src.length) {
    re.lastIndex = pos;
    m = re.exec(src);
    if (!m) { if (src.slice(pos).trim() === "") break; throw new Error("bad expression"); }
    pos = re.lastIndex;
    const v = m[1];
    out.push({ t: /^[\d.]/.test(v) ? "num" : /^[A-Za-z_]/.test(v) ? "id" : "op", v });
  }
  return out;
}

export function evalExpr(src: string, vars: Record<string, number>): number {
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i];
  const eat = (v?: string) => { const t = toks[i]; if (!t || (v && t.v !== v)) throw new Error("parse"); i += 1; return t; };
  const fns: Record<string, (...a: number[]) => number> = { max: Math.max, min: Math.min, ceil: Math.ceil, floor: Math.floor, round: Math.round, abs: Math.abs };
  function primary(): number {
    const t = eat();
    if (t.t === "num") return Number(t.v);
    if (t.v === "(") { const n = sum(); eat(")"); return n; }
    if (t.v === "-") return -unary();
    if (t.v === "+") return unary();
    if (t.t === "id") {
      if (peek()?.v === "(") {
        eat("(");
        const args: number[] = [];
        if (peek()?.v !== ")") { args.push(sum()); while (peek()?.v === ",") { eat(","); args.push(sum()); } }
        eat(")");
        const f = fns[t.v];
        if (!f) throw new Error("fn");
        return f(...args);
      }
      const v = vars[t.v];
      if (v === undefined || !Number.isFinite(v)) return NaN;
      return v;
    }
    throw new Error("parse");
  }
  function unary(): number { return primary(); }
  function power(): number { const base = primary(); if (peek()?.v === "**") { eat("**"); return Math.pow(base, unaryPow()); } return base; }
  function unaryPow(): number { if (peek()?.v === "-") { eat("-"); return -power(); } return power(); }
  function product(): number { let n = power(); while (peek() && (peek()!.v === "*" || peek()!.v === "/")) { const op = eat().v; const r = power(); n = op === "*" ? n * r : n / r; } return n; }
  function sum(): number { let n = product(); while (peek() && (peek()!.v === "+" || peek()!.v === "-")) { const op = eat().v; const r = product(); n = op === "+" ? n + r : n - r; } return n; }
  const result = sum();
  if (i < toks.length) throw new Error("parse");
  return result;
}

function numericVars(row: Obj): Record<string, number> {
  const vars: Record<string, number> = {};
  for (const [k, v] of Object.entries(row)) {
    const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
    if (Number.isFinite(n)) vars[k] = n;
  }
  return vars;
}

type Formula = { sum_over?: string; where?: Record<string, unknown[]>; per_pet?: string; per_pet_unit?: string; pack_units?: number; divide_by?: number; round?: string };

/** Total over the matching entries. null when nothing can be sized yet (no entry, or an entry without its weight). */
function formulaTotal(f: Formula, answers: Answers): number | null {
  const rows = (Array.isArray(answers[f.sum_over ?? "pets"]) ? (answers[f.sum_over ?? "pets"] as unknown[]) : []).filter((r) => r && typeof r === "object") as Obj[];
  const where = f.where ?? {};
  let total = 0;
  let used = 0;
  for (const row of rows) {
    if (!Object.entries(where).every(([k, allowed]) => allowed.map(String).includes(String(row[k])))) continue;
    const expr = f.per_pet ?? "0";
    let n: number;
    try { n = evalExpr(expr, numericVars(row)); } catch { continue; }
    if (!Number.isFinite(n)) continue;
    const count = Number(row.pet_count);
    if (!/pet_count/.test(expr) && Number.isFinite(count) && count > 1) n *= Math.round(count);
    total += n;
    used += 1;
  }
  return used > 0 ? total : null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const cents = (n: number) => Math.round(n * 100) / 100;

function size(item: Obj, answers: Answers): Obj {
  const out: Obj = { ...item };
  const formula = item.qty_formula as Formula | null | undefined;
  const price = typeof item.pack_price === "number" ? item.pack_price : typeof item.price === "number" ? item.price : null;
  if (formula && typeof formula === "object") {
    const total = formulaTotal(formula, answers);
    if (total === null) return out;
    const foodStyle = "packs_needed" in item;
    let qty = total;
    if (formula.divide_by) qty = total / formula.divide_by;
    if (formula.round === "ceil") qty = Math.ceil(qty - 1e-9);
    if (foodStyle) {
      out.year_qty = formula.divide_by || formula.round ? qty : r1(total);
      if (formula.pack_units) {
        const packs = Math.max(1, Math.ceil(total / formula.pack_units - 1e-9));
        out.packs_needed = packs;
        if (price !== null) out.est_year_cost = cents(packs * price);
      }
    } else {
      out.year_qty = formula.round ? qty : r1(qty);
      if (price !== null) out.est_cost = cents(Number(out.year_qty) * price);
    }
    return out;
  }
  const perPet = typeof item.per_pet_qty === "number" ? item.per_pet_qty : null;
  if (perPet !== null) {
    const rows = matchingEntries(item.applies_if as Condition, answers);
    const n = rows.reduce((s, r) => s + (Number.isFinite(Number(r.pet_count)) && Number(r.pet_count) > 1 ? Math.round(Number(r.pet_count)) : 1), 0);
    const qty = Math.max(1, n) * perPet;
    out.year_qty = qty;
    if (price !== null) out.est_year_cost = cents(qty * price);
    return out;
  }
  const rule = typeof item.qty_rule === "string" ? item.qty_rule : "";
  const base = typeof item.qty_per_user_per_year === "number" ? item.qty_per_user_per_year : /count\(/.test(rule) && typeof item.year_qty === "number" ? item.year_qty : null;
  const countOf = rule.match(/count\((\w+)\)/)?.[1] ?? (typeof item.qty_per_user_per_year === "number" ? "cpaps" : null);
  if (base !== null && countOf) {
    const rows = Array.isArray(answers[countOf]) ? (answers[countOf] as unknown[]).filter((r) => r && typeof r === "object").length : 0;
    const qty = base * Math.max(1, rows);
    out.year_qty = qty;
    const p = typeof item.price === "number" ? item.price : price;
    if (p !== null) out.est_year_cost = cents(qty * p);
  }
  return out;
}

const ITEM_ARRAYS = ["items", "cpap_items", "prescription_items"];

function shown(cond: unknown, answers: Answers): boolean {
  if (!cond || typeof cond !== "object") return true;
  return evalCondition(cond as Condition, answers) === true;
}

function walk(node: unknown, answers: Answers): unknown {
  if (Array.isArray(node)) {
    const out: unknown[] = [];
    for (const el of node) {
      if (el && typeof el === "object" && !Array.isArray(el)) {
        const o = el as Obj;
        if (o.applies_if && !shown(o.applies_if, answers)) continue;
        const walked = walk(o, answers) as Obj;
        // a category whose items were all filtered out is not shown
        if (Array.isArray(o.items) && o.items.length > 0 && Array.isArray(walked.items) && walked.items.length === 0 && typeof o.category === "string") continue;
        out.push("key" in o && ("qty_formula" in o || "per_pet_qty" in o || "qty_rule" in o || "qty_per_user_per_year" in o) ? size(walked, answers) : walked);
      } else out.push(walk(el, answers));
    }
    return out;
  }
  if (node && typeof node === "object") {
    const o = node as Obj;
    const out: Obj = {};
    for (const [k, v] of Object.entries(o)) {
      if (v && typeof v === "object" && !Array.isArray(v) && (v as Obj).applies_if && !shown((v as Obj).applies_if, answers)) {
        // a hidden section keeps its shape, but empty, so views that read it do not break
        const hid: Obj = { ...(v as Obj), hidden: true };
        for (const a of ITEM_ARRAYS) if (Array.isArray(hid[a])) hid[a] = [];
        out[k] = hid;
        continue;
      }
      out[k] = walk(v, answers);
    }
    return out;
  }
  return node;
}

/** Medical sections that the content team keeps beside the main categories become real list categories once they apply, so they show on the Health and Inventory pages.
 *  Dog and other-pet items go into health.dog.items, which is what the Pets page (and the "doghealth" check-offs) already read for the other houses. */
function sumCost(items: Obj[]): number {
  return Math.round(items.reduce((t, i) => t + (typeof i.est_year_cost === "number" ? i.est_year_cost : 0), 0) * 100) / 100;
}

function liftHealthSections(health: Obj): Obj {
  const cats = Array.isArray(health.categories) ? [...(health.categories as Obj[])] : [];
  const add = (label: string, section: unknown, extraKeys: string[] = ["items"]) => {
    const s = section as Obj | undefined;
    if (!s || s.hidden) return;
    const items = extraKeys.flatMap((k) => (Array.isArray(s[k]) ? (s[k] as Obj[]) : []));
    if (items.length) cats.push({ category: label, items, note: s.note });
  };
  add("Hearing aids", health.hearing_aids);
  add("Oxygen", health.oxygen);
  add("Dentures", health.dentures);
  add("Mobility aids", health.mobility_aids);
  const rx = health.prescriptions_and_cpap as Obj | undefined;
  if (rx) { add("Prescriptions", rx, ["prescription_items"]); add("CPAP", rx, ["cpap_items"]); }
  const next: Obj = { ...health, categories: cats };
  for (const k of ["hearing_aids", "oxygen", "dentures", "mobility_aids"]) {
    const s = health[k] as Obj | undefined;
    if (s && Array.isArray(s.items)) next[k] = { ...s, items: [] };
  }
  if (rx) next.prescriptions_and_cpap = { ...rx, prescription_items: [], cpap_items: [] };
  const dog = health.dog as Obj | undefined;
  const other = health.pets as Obj | undefined;
  if (dog || other) {
    const items = [...(Array.isArray(dog?.items) ? (dog!.items as Obj[]) : []), ...(Array.isArray(other?.items) ? (other!.items as Obj[]) : [])];
    next.dog = { ...(dog ?? {}), items, total: sumCost(items) };
    if (other) next.pets = { ...other, items: [] };
  }
  return next;
}

/** "Dogs (conditional, from the pets answers)" reads as "Dogs" once the section is actually showing. */
function tidyLabels(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(tidyLabels);
  if (node && typeof node === "object") {
    const out: Obj = {};
    for (const [k, v] of Object.entries(node as Obj)) {
      out[k] = k === "category" && typeof v === "string"
        ? v.replace(/\s*\((?:only when|conditional|shown only|no prices)[^)]*\)/i, "").trim()
        : tidyLabels(v);
    }
    return out;
  }
  return node;
}

/** The pets category is named like the other houses' dog food category so the Pets page and its check-offs find it. */
function petFood(food: Obj): Obj {
  const cats = Array.isArray(food.categories) ? (food.categories as Obj[]) : [];
  let total = 0;
  const next = cats.map((c) => {
    if (typeof c.category === "string" && /^Pets\b/.test(c.category)) {
      total += sumCost((c.items as Obj[]) ?? []);
      return { ...c, category: "Dog and pet food" };
    }
    return c;
  });
  const summary = { ...((food.summary as Obj) ?? {}), dog_food_total: total, dog_food_total_separate: total, pet_food_total_separate: total };
  return { ...food, categories: next, summary };
}

export function personalizeLists(lists: { food: Obj; health: Obj; gear: Obj | null }, answers: Answers) {
  const food = petFood(tidyLabels(walk(lists.food, answers)) as Obj);
  const health = tidyLabels(liftHealthSections(walk(lists.health, answers) as Obj)) as Obj;
  const gear = lists.gear ? (tidyLabels(walk(lists.gear, answers)) as Obj) : null;
  return { food, health, gear };
}
