// Display names for the buying tiers. The stored keys (essential, next_tier, full_self_sufficiency) never change,
// so saved answers and data files keep working. questions.json is re-synced from the content team, so the
// questionnaire and list-filter options are relabeled here at load time.

export const TIER_HINT = "Tiers are the order to buy in. Start with Buy first, then Buy next, then Buy later.";

/** Full labels, for pickers and filters. */
export const TIER_LABEL: Record<string, string> = {
  essential: "1. Buy first",
  next_tier: "2. Buy next",
  next: "2. Buy next",
  full: "3. Buy later",
  full_self_sufficiency: "3. Buy later",
};

/** Short labels, for small badges on items. */
export const TIER_SHORT: Record<string, string> = {
  essential: "Buy first",
  next_tier: "Buy next",
  next: "Buy next",
  full: "Buy later",
  full_self_sufficiency: "Buy later",
};

type Opt = string | { value: string; label: string; group?: string };

function relabelOptions(options: Opt[] | undefined): Opt[] | undefined {
  if (!Array.isArray(options)) return options;
  return options.map((option) => {
    if (typeof option === "string") return option;
    const label = TIER_LABEL[option.value];
    return label ? { ...option, label } : option;
  });
}

type Q = { id: string; help?: string; options?: Opt[]; fields?: Q[] };
type S = { sections: Array<{ questions: Q[] }>; filters?: Array<{ id: string; label: string; options?: Opt[] }> };

const COOP_HELP = "If yes, the list skips the coop and shows supplies only. If no, a coop and run stay in Buy next.";

/** Relabel the tier options in the questionnaire ("Tiers to show") and in the list filters, and use the tier hint. */
export function withTierLabels<T extends S>(schema: T): T {
  const fixQuestion = (q: Q): Q => {
    let next = q;
    if (q.id === "tiers_to_show") next = { ...next, options: relabelOptions(q.options), help: TIER_HINT };
    if (q.id === "coop_status") next = { ...next, help: COOP_HELP };
    if (next.fields) next = { ...next, fields: next.fields.map(fixQuestion) };
    return next;
  };
  const sections = schema.sections.map((section) => ({ ...section, questions: section.questions.map(fixQuestion) }));
  const filters = schema.filters?.map((filter) => (filter.id === "tier" ? { ...filter, options: relabelOptions(filter.options) } : filter));
  return { ...schema, sections, ...(filters ? { filters } : {}) } as T;
}

const THEME_TIERS: Array<[RegExp, string]> = [
  [/^essential$/i, TIER_SHORT.essential],
  [/^next( tier)?$/i, TIER_SHORT.next_tier],
  [/^full( self[- ]sufficiency)?$/i, TIER_SHORT.full_self_sufficiency],
];

/** Month themes in the gear schedule that are just a tier name ("Essential", "Next Tier") get the new tier label. */
export function tierTheme(theme: string | undefined | null): string {
  const t = String(theme ?? "").trim();
  for (const [re, label] of THEME_TIERS) if (re.test(t)) return label;
  return t
    .replace(/\bnext tier\b/gi, TIER_SHORT.next_tier)
    .replace(/\bfull self[- ]sufficiency\b/gi, TIER_SHORT.full_self_sufficiency)
    .replace(/\bessential\b/gi, TIER_SHORT.essential);
}
