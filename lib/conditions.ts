// Evaluates the applies_if / show_if grammar from shared/power.json (sizing.applies_if_grammar)
// and shared/questions.json. Result: true, false, or null when a needed question is unanswered.
/** One field test inside match_entry (or a repeater field test): the same operators as a plain condition. */
export type EntryTest = { equals?: unknown; in?: unknown[]; includes_any?: unknown[]; contains_any?: string[]; gt?: number; gte?: number; lt?: number; lte?: number; between?: [number, number] };

export type Condition = {
  question?: string;
  id?: string;
  equals?: unknown;
  in?: unknown[];
  includes_any?: unknown[];
  field?: string;
  contains_any?: string[];
  count_gte?: number;
  gt?: number;
  gte?: number;
  lt?: number;
  lte?: number;
  between?: [number, number];
  match_entry?: Record<string, EntryTest>;
  all_of?: Condition[];
  any_of?: Condition[];
} | null | undefined;

type Answers = Record<string, unknown>;

function blank(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value)) return false; // an empty multiselect is a real answer ("none")
  return false;
}

function numeric(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof b === "boolean") {
    if (a === "yes") return b === true;
    if (a === "no") return b === false;
  }
  return a !== undefined && a !== null && b !== undefined && b !== null && String(a) === String(b);
}

/** Tests one value against the operators of a condition. Every operator named must hold. Returns null when the condition names none of them. */
export function testValue(value: unknown, test: EntryTest): boolean | null {
  let used = false;
  let ok = true;
  const need = (r: boolean) => { used = true; if (!r) ok = false; };
  const list = Array.isArray(value) ? value : [value];
  if ("equals" in test) need(sameValue(value, test.equals));
  if (Array.isArray(test.in)) need(list.some((v) => test.in!.some((w) => sameValue(v, w))));
  if (Array.isArray(test.includes_any)) need(list.some((v) => test.includes_any!.some((w) => sameValue(v, w))));
  if (Array.isArray(test.contains_any)) {
    const text = String(value ?? "").toLowerCase();
    need(test.contains_any.some((n) => text.includes(String(n).toLowerCase())));
  }
  if (typeof test.gt === "number") { const n = numeric(value); need(n !== null && n > test.gt); }
  if (typeof test.gte === "number") { const n = numeric(value); need(n !== null && n >= test.gte); }
  if (typeof test.lt === "number") { const n = numeric(value); need(n !== null && n < test.lt); }
  if (typeof test.lte === "number") { const n = numeric(value); need(n !== null && n <= test.lte); }
  if (Array.isArray(test.between) && test.between.length === 2) { const n = numeric(value); need(n !== null && n >= test.between[0] && n <= test.between[1]); }
  return used ? ok : null;
}

/** The repeater rows (objects) a pets-style condition matches. Used to size per-pet quantities. */
export function matchingEntries(cond: Condition, answers: Answers): Array<Record<string, unknown>> {
  if (!cond || typeof cond !== "object") return [];
  const key = cond.question ?? cond.id ?? "";
  const rows = (Array.isArray(answers[key]) ? (answers[key] as unknown[]) : []).filter((r) => r && typeof r === "object") as Array<Record<string, unknown>>;
  if (cond.match_entry) {
    return rows.filter((row) => Object.entries(cond.match_entry!).every(([f, test]) => testValue(row[f], test) === true));
  }
  if (cond.field) return rows.filter((row) => testValue(row[cond.field as string], cond as EntryTest) === true);
  return rows;
}

export function evalCondition(cond: Condition, answers: Answers): boolean | null {
  if (!cond || typeof cond !== "object") return true;
  if (Array.isArray(cond.all_of)) {
    let unknown = false;
    for (const part of cond.all_of) {
      const r = evalCondition(part, answers);
      if (r === false) return false;
      if (r === null) unknown = true;
    }
    return unknown ? null : true;
  }
  if (Array.isArray(cond.any_of)) {
    let unknown = false;
    for (const part of cond.any_of) {
      const r = evalCondition(part, answers);
      if (r === true) return true;
      if (r === null) unknown = true;
    }
    return unknown ? null : false;
  }
  let key = cond.question ?? cond.id ?? "";
  let rowLocal = false;
  // A condition with only "field" tests that field of the repeater row it sits in (the row is merged into the answers).
  if (!key && cond.field) { key = cond.field; rowLocal = true; }
  if (!key) return true;
  const value = answers[key];
  if (blank(value)) return null;
  if (cond.match_entry) {
    const rows = Array.isArray(value) ? value : [];
    return rows.some((row) => row && typeof row === "object" && Object.entries(cond.match_entry!).every(([f, test]) => testValue((row as Record<string, unknown>)[f], test) === true));
  }
  if (rowLocal) {
    const r = testValue(value, cond as EntryTest);
    if (r !== null) return r;
  }
  if (cond.field && !rowLocal) {
    const rows = Array.isArray(value) ? value : [];
    if (Array.isArray(cond.contains_any)) {
      const needles = cond.contains_any.map((n) => String(n).toLowerCase());
      return rows.some((row) => {
        const text = String((row as Record<string, unknown>)?.[cond.field as string] ?? "").toLowerCase();
        return needles.some((n) => text.includes(n));
      });
    }
    if (cond.equals !== undefined) {
      return rows.some((row) => sameValue((row as Record<string, unknown>)?.[cond.field as string], cond.equals));
    }
    const generic = rows.map((row) => testValue((row as Record<string, unknown>)?.[cond.field as string], cond as EntryTest));
    if (generic.some((r) => r !== null)) return generic.some((r) => r === true);
  }
  if (Array.isArray(cond.between)) { const n = numeric(value); return n !== null && n >= cond.between[0] && n <= cond.between[1]; }
  if (typeof cond.lte === "number") { const n = numeric(value); return n !== null && n <= cond.lte; }
  if (typeof cond.count_gte === "number") {
    // a number answer (chicken_count: 12) counts as itself; a repeater counts its rows
    if (typeof value === "number" || (typeof value === "string" && value.trim() !== "" && !Number.isNaN(Number(value)))) return Number(value) >= cond.count_gte;
    const rows = Array.isArray(value) ? value.filter((row) => row && typeof row === "object") : [];
    return rows.length >= cond.count_gte;
  }
  if (Array.isArray(cond.includes_any)) {
    const list = Array.isArray(value) ? value.map(String) : [String(value)];
    return cond.includes_any.some((v) => list.includes(String(v)));
  }
  if (Array.isArray(cond.in)) {
    if (Array.isArray(value)) return value.some((v) => cond.in!.map(String).includes(String(v)));
    return cond.in.map(String).includes(String(value));
  }
  if (typeof cond.gt === "number") return Number(value) > cond.gt;
  if (typeof cond.gte === "number") return Number(value) >= cond.gte;
  if (typeof cond.lt === "number") return Number(value) < cond.lt;
  if ("equals" in cond) {
    if (typeof cond.equals === "boolean") {
      if (value === "yes") return cond.equals === true;
      if (value === "no") return cond.equals === false;
    }
    return value === cond.equals || String(value) === String(cond.equals);
  }
  return true;
}

/** Collects the question ids a condition depends on (for "answer this to see if it fits"). */
export function conditionQuestions(cond: Condition, out: Set<string> = new Set()): Set<string> {
  if (!cond || typeof cond !== "object") return out;
  for (const part of cond.all_of ?? []) conditionQuestions(part, out);
  for (const part of cond.any_of ?? []) conditionQuestions(part, out);
  const key = cond.question ?? cond.id;
  if (key) out.add(key);
  return out;
}
