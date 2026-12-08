import { evalCondition, type Condition } from "@/lib/conditions";

export type ShowIf = NonNullable<Condition>;

export type Question = {
  id: string;
  label: string;
  help?: string;
  type: "text" | "number" | "select" | "multiselect" | "boolean" | "slider" | "repeater" | "photo";
  options?: Array<string | { value: string; label: string; group?: string }>;
  /** multiselect: when never answered, start with every option checked (the list shows all until saved). */
  default_when_unanswered?: "show_all";
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  required?: boolean;
  drives?: string | string[];
  show_if?: ShowIf;
  fields?: Question[];
};

export type QuestionSection = { id: string; title: string; questions: Question[] };

export type ListFilter = {
  id: string;
  label: string;
  field?: string;
  type?: string;
  options?: Array<string | { value: string; label: string }>;
};

export type QuestionSchema = {
  sections: QuestionSection[];
  filters: ListFilter[];
};

export const FALLBACK_SCHEMA: QuestionSchema = {
  sections: [
    {
      id: "people",
      title: "People",
      questions: [
        {
          id: "members",
          label: "People in the house",
          help: "Add each adult and child. Age, clothing size, and shoe size help later lists.",
          type: "repeater",
          required: true,
          fields: [
            { id: "name", label: "Name", type: "text", required: true },
            { id: "age", label: "Age", type: "number", min: 0, max: 120, unit: "years" },
            {
              id: "role",
              label: "Adult or child",
              type: "select",
              options: ["Adult", "Child"],
              required: true,
            },
            { id: "clothing", label: "Clothing size", type: "text" },
            { id: "shoe", label: "Shoe size", type: "text" },
          ],
        },
      ],
    },
    {
      id: "pets",
      title: "Pets",
      questions: [
        { id: "has_pets", label: "Any pets?", type: "boolean", required: true },
        {
          id: "pets",
          label: "Pets",
          type: "repeater",
          show_if: { id: "has_pets", equals: true },
          fields: [
            { id: "name", label: "Name", type: "text" },
            { id: "type", label: "Type", type: "text", required: true },
            { id: "breed", label: "Breed", type: "text" },
            { id: "weight", label: "Weight", type: "number", min: 0, max: 250, unit: "lb" },
          ],
        },
      ],
    },
    {
      id: "medical",
      title: "Prescriptions and powered devices",
      questions: [
        { id: "has_prescriptions", label: "Any prescriptions?", type: "boolean", required: true },
        {
          id: "prescription_count",
          label: "How many prescriptions",
          type: "number",
          min: 0,
          max: 40,
          show_if: { id: "has_prescriptions", equals: true },
        },
        {
          id: "prescription_fridge",
          label: "Any need refrigeration?",
          type: "boolean",
          show_if: { id: "has_prescriptions", equals: true },
        },
        { id: "has_cpap", label: "Anyone uses a CPAP?", type: "boolean", required: true },
        {
          id: "cpaps",
          label: "CPAP machines",
          type: "repeater",
          show_if: { id: "has_cpap", equals: true },
          fields: [
            { id: "who", label: "Who", type: "text", required: true },
            { id: "model", label: "Model", type: "text" },
            { id: "needs_power", label: "Needs power every night", type: "boolean" },
          ],
        },
        { id: "other_devices", label: "Other powered medical devices", type: "text" },
      ],
    },
    {
      id: "food",
      title: "Food, budget, and stores",
      questions: [
        {
          id: "diet",
          label: "Allergies and diet needs",
          type: "multiselect",
          options: ["Gluten-free", "Diabetic", "Low-sodium", "Vegetarian", "Dairy-free", "Nut allergy"],
        },
        { id: "diet_notes", label: "Other allergy or diet notes", type: "text" },
        { id: "favorites", label: "Favorite foods", type: "text" },
        { id: "comfort", label: "Comfort foods", type: "text" },
        { id: "wont_eat", label: "Foods they will not eat", type: "text" },
        { id: "already_have", label: "Items already on hand", type: "text" },
        { id: "already_have_photo", label: "Photo of what you already have", type: "photo" },
        {
          id: "monthly_budget",
          label: "Monthly budget for the whole list",
          help: "This previews a new pace. The saved week list changes when the nightly update runs.",
          type: "slider",
          min: 50,
          max: 800,
          step: 10,
          unit: "dollars per month",
          drives: "budget_pace",
          required: true,
        },
        { id: "food_budget", label: "Weekly food budget", type: "number", min: 0, max: 500, unit: "dollars", required: true },
        { id: "health_budget", label: "Weekly health budget", type: "number", min: 0, max: 500, unit: "dollars", required: true },
        { id: "stores", label: "Preferred stores", type: "text" },
        { id: "notes", label: "Notes", type: "text" },
      ],
    },
  ],
  filters: [
    { id: "tier", label: "Tier", field: "tier", type: "select" },
    { id: "scenario", label: "Power", field: "scenario", type: "select" },
    { id: "season", label: "Season", field: "season", type: "select" },
    { id: "category", label: "Category", field: "category", type: "select" },
    { id: "budget_pace", label: "Budget pace", type: "budget" },
    { id: "already_have", label: "Already have", field: "already_have", type: "boolean" },
    { id: "on_sale", label: "On sale only", type: "sale" },
  ],
};

export type Answers = Record<string, unknown>;

export function optionValue(option: string | { value: string; label: string }): string {
  return typeof option === "string" ? option : option.value;
}

export function optionLabel(option: string | { value: string; label: string }): string {
  return typeof option === "string" ? option : option.label;
}

export function isShown(question: Question, answers: Answers): boolean {
  if (!question.show_if) return true;
  return evalCondition(question.show_if, answers) === true;
}

export function budgetPrefill(house: {
  id: string;
  foodBudget?: number;
  healthBudget?: number;
  gearBudget?: number | null;
}): Answers {
  const answers: Answers = {
    budget_weekly_food: house.foodBudget ?? 50,
    budget_weekly_health: house.healthBudget ?? 50,
  };
  if (house.gearBudget != null) {
    answers.budget_monthly_gear = house.gearBudget ?? 350;
  }
  return answers;
}

export function answersFilled(schema: QuestionSchema, answers: Answers): boolean {
  for (const section of schema.sections) {
    for (const question of section.questions) {
      if (!question.required || !isShown(question, answers)) continue;
      if (!hasValue(question, answers[question.id])) return false;
    }
  }
  return true;
}

function hasValue(question: Question, value: unknown): boolean {
  if (question.type === "boolean") return value === true || value === false;
  if (question.type === "multiselect") return Array.isArray(value);
  if (question.type === "repeater") return Array.isArray(value) && value.some((row) => row && typeof row === "object");
  if (question.type === "number" || question.type === "slider") return value !== "" && value !== null && value !== undefined;
  return typeof value === "string" ? value.trim().length > 0 : value != null;
}

export type Sale = {
  price?: number;
  was?: number;
  ends?: string;
  url?: string;
  sale_price?: number;
  was_price?: number;
  savings?: number;
  seller?: string;
  promo?: string | null;
  checked?: string;
  notes?: string;
};

export type FilterState = Record<string, string | string[]>;

export function activeSale(item: Record<string, unknown>): Sale | null {
  const sale = item.sale;
  const marked = item.price_status === "sale" || (sale && typeof sale === "object");
  if (!marked) return null;
  const record = sale && typeof sale === "object" ? (sale as Sale) : {};
  if (record.ends && Date.parse(record.ends) < Date.now()) return null;
  return record;
}

const FOLD_PREFIX = /^(grp|chip|macro|sub):/;

export function itemPassesFilters(item: Record<string, unknown>, selected: FilterState): boolean {
  for (const [id, raw] of Object.entries(selected)) {
    const values = (Array.isArray(raw) ? raw : raw ? [raw] : []).filter(
      (value) => value && value !== "all" && value !== "show_all",
    );
    if (values.length === 0 || id === "budget_pace") continue;
    if (id === "on_sale") {
      if ((values.includes("on_sale_only") || values.includes("yes")) && !activeSale(item)) return false;
      continue;
    }
    if (id === "already_have") {
      const owned = item.already_have === true;
      if ((values.includes("hide_owned") || values.includes("need")) && owned) return false;
      if ((values.includes("owned_only") || values.includes("have")) && !owned) return false;
      continue;
    }
    if (id === "scenario") {
      const scenario = item.scenario;
      if (scenario === undefined || scenario === null || scenario === "") continue;
      const want = values[0];
      if (want === "power" && scenario === "no_power") return false;
      if (want === "no_power" && scenario === "power") return false;
      if (want === "both" && scenario !== "both") return false;
      continue;
    }
    if (id === "season") {
      const season = item.season;
      if (season === undefined || season === null || season === "") continue;
      const want = values[0];
      if (want === "cold" && season === "hot") return false;
      if (want === "hot" && season === "cold") return false;
      if (want === "all_year" && season !== "all_year") return false;
      continue;
    }
    if (id === "category") {
      const folded = values.filter((value) => FOLD_PREFIX.test(value));
      if (folded.length) {
        // Folding-groups filter: the value carries the item keys it selects, e.g. "sub:rice_starches|food:rice,food:potato".
        const keys = new Set(folded.flatMap((value) => value.split("|")[1]?.split(",").filter(Boolean) ?? []));
        const kind = String(item.listKind ?? "");
        if (!keys.has(`${kind}:${String(item.key ?? "")}`)) return false;
        continue;
      }
      const category = String(item.category ?? "");
      const listKind = String(item.listKind ?? "");
      if (!category && !listKind) continue;
      const ok = values.some((value) => categoryMatches(category, listKind, value));
      if (!ok) return false;
      continue;
    }
    const field = item[id];
    if (field === undefined || field === null || field === "") continue;
    if (!values.includes(String(field))) return false;
  }
  return true;
}

function categoryMatches(category: string, listKind: string, value: string): boolean {
  if (listKind && listKind === value) return true;
  const slug = category.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  if (slug === value) return true;
  if (value === "dog" && /^(pet|dog)/.test(category.toLowerCase())) return true;
  if (value === "medical" && category.toLowerCase().startsWith("medical")) return true;
  if (value === "food_gear" && category.toLowerCase().includes("food gear")) return true;
  return false;
}
