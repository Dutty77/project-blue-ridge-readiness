import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { getStore } from "@/lib/db";
import { FALLBACK_SCHEMA, type Question, type QuestionSchema } from "@/lib/question-schema";
import { withTierLabels } from "@/lib/tier-labels";
import { withSeedAnswers } from "@/lib/seed-answers";
import { hasConditions, personalizeLists } from "@/lib/personalize";
import { spaceProfileFromAnswers, type SpaceProfile } from "@/lib/storage-space";
import { applyBathroomAndCompost, applyWeeklyHealthBathroom, withBathroomAndCompostQuestions } from "@/lib/bathroom-compost";
import { seedBankQuestionSection } from "@/lib/seed-bank";
import { hasFeature } from "@/lib/entitlements";
import { resolveLocation, substituteStoreName, type ResolvedLocation } from "@/lib/location";

export type HouseholdMeta = {
  id: string;
  name: string;
  place: string;
  people: string;
  relation?: string;
  planHorizon?: string;
  headline?: string;
  pets: string;
  hasDog: boolean;
  code: string;
  readToken: string;
  storesHeading: string;
  foodBudget: number;
  healthBudget: number;
  gearBudget: number | null;
};

function bundledHouseholds(): HouseholdMeta[] {
  const file = path.join(process.cwd(), "data", "access.json");
  const parsed = JSON.parse(readFileSync(file, "utf8")) as { households: HouseholdMeta[] };
  return parsed.households;
}

export const HOUSEHOLDS: HouseholdMeta[] = bundledHouseholds();

export function householdById(id: string): HouseholdMeta | undefined {
  return HOUSEHOLDS.find((house) => house.id === id);
}

export function householdByCode(code: string): HouseholdMeta | undefined {
  const needle = code.trim().toLowerCase();
  return HOUSEHOLDS.find((house) => house.code === needle);
}

export function tokenMatches(id: string, token: string): boolean {
  const house = householdById(id);
  if (!house) return false;
  return token.trim() === house.readToken;
}

export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (match) return match[1].trim();
  const url = new URL(request.url);
  return url.searchParams.get("token") ?? "";
}

const PLACEHOLDER_NOTE =
  "Placeholder list. This house's own prices have not arrived yet. The figures below are the demo stockpile, shown so the pages work. Do not treat them as this town's shelf prices.";

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function folderFor(id: string): { dir: string } | null {
  const dir = path.join(process.cwd(), "data", "households", id);
  if (existsSync(path.join(dir, "food.json"))) return { dir };
  return null;
}

export type HouseholdBundle = {
  meta: HouseholdMeta;
  placeholder: boolean;
  placeholderNote: string;
  food: Record<string, unknown>;
  health: Record<string, unknown>;
  weeklyFood: Record<string, unknown>;
  weeklyHealth: Record<string, unknown>;
  stores: string;
  meals: string;
  plan: string;
  dataNote: string | null;
  dataUpdatedAt: number | null;
  gear: Record<string, unknown> | null;
  library: Record<string, unknown> | null;
  questions: QuestionSchema;
  spaceProfile: SpaceProfile;
};

export async function loadHouseholdBundle(id: string): Promise<HouseholdBundle | null> {
  const { resolveHousehold } = await import("@/lib/tenant");
  const meta = await resolveHousehold(id);
  if (!meta) return null;
  const store = await getStore();
  const saved = await store.all(
    "SELECT slot, body, note, updated_at FROM household_files WHERE household_id = ?",
    [id],
  );
  const update = await store.get(
    "SELECT note, updated_at FROM household_updates WHERE household_id = ?",
    [id],
  );
  const folder = folderFor(id);
  // Rows written by the one-time db-migrate seed are only a snapshot of the bundled files.
  // When this deploy ships its own copy of the file, that copy is newer, so it wins.
  // Rows posted through the data API (nightly updates) still override.
  const SLOT_FILE: Record<string, string> = {
    food: "food.json", health: "health.json", weeklyFood: "weekly-food.json", weeklyHealth: "weekly-health.json", gear: "gear.json",
  };
  const fresh = saved.filter((row) => {
    const file = SLOT_FILE[String(row.slot)];
    // The data API always writes household_updates too; rows without one came from the seed.
    const seedOnly = String(row.note ?? "") === "Bundled household list" || !update;
    return !(seedOnly && file && folder && existsSync(path.join(folder.dir, file)));
  });
  const savedMap = new Map(fresh.map((row) => [String(row.slot), String(row.body)]));
  const fallback = path.join(process.cwd(), "data");
  const readSlot = (slot: string, filename: string): string => {
    if (savedMap.has(slot)) return savedMap.get(slot) as string;
    if (folder && existsSync(path.join(folder.dir, filename))) {
      return readFileSync(path.join(folder.dir, filename), "utf8");
    }
    return readFileSync(path.join(fallback, filename), "utf8");
  };
  const placeholder = !folder && saved.length === 0;
  const gear = readOptionalJson(id, "gear.json");
  const library = readSharedJson("library.json") ?? readOptionalJson(id, "library.json");
  const foodRaw = readSlot("food", "food.json");
  const healthRaw = readSlot("health", "health.json");
  const gearRaw = savedMap.get("gear") ?? (folder && existsSync(path.join(folder.dir, "gear.json")) ? readFileSync(path.join(folder.dir, "gear.json"), "utf8") : null);
  let foodList = JSON.parse(foodRaw) as Record<string, unknown>;
  let healthList = JSON.parse(healthRaw) as Record<string, unknown>;
  let petsText: string | null = null;
  let gearList = savedMap.has("gear") ? (JSON.parse(savedMap.get("gear") as string) as Record<string, unknown>) : gear;
  const answers = await storedAnswers(id, store);
  const tailor = id === "demo" || (await hasFeature(id, "household-filter"));
  const loc = tailor ? resolveLocation(id, answers, meta.place) : null;
  // Plus and above size lists from the household profile and location. Basic sees the generic lists.
  if (tailor && (hasConditions(foodRaw) || hasConditions(healthRaw) || (gearRaw !== null && hasConditions(gearRaw)))) {
    const lists = personalizeLists({ food: foodList, health: healthList, gear: gearList }, answers);
    petsText = describePets(answers.pets);
    foodList = lists.food;
    healthList = lists.health;
    gearList = lists.gear;
  }
  const applied = applyBathroomAndCompost({ food: foodList, health: healthList, gear: gearList }, answers, id);
  foodList = applied.food;
  healthList = applied.health;
  gearList = applied.gear;
  const weeklyHealthRaw = JSON.parse(readSlot("weeklyHealth", "weekly-health.json")) as Record<string, unknown>;
  const weeklyHealth = applyWeeklyHealthBathroom(loc ? applyStoreNames(weeklyHealthRaw, loc) : weeklyHealthRaw, answers);
  const spaceProfile = spaceProfileFromAnswers(answers, meta);
  if (loc) {
    foodList = applyStoreNames(foodList, loc);
    healthList = applyStoreNames(healthList, loc);
    gearList = gearList ? applyStoreNames(gearList, loc) : gearList;
  }
  const place = loc?.place || meta.place;
  return {
    meta: petsText ? { ...meta, place, pets: petsText, hasDog: true } : { ...meta, place },
    placeholder,
    placeholderNote: placeholder ? PLACEHOLDER_NOTE : "",
    food: foodList,
    health: healthList,
    weeklyFood: loc
      ? applyStoreNames(JSON.parse(readSlot("weeklyFood", "weekly-food.json")) as Record<string, unknown>, loc)
      : (JSON.parse(readSlot("weeklyFood", "weekly-food.json")) as Record<string, unknown>),
    weeklyHealth,
    stores: savedMap.has("stores")
      ? (savedMap.get("stores") as string)
      : markdownTopSection(readSharedText("stores.md"), meta.storesHeading),
    meals: savedMap.has("meals") ? (savedMap.get("meals") as string) : readSharedText("meals.md"),
    plan: savedMap.has("plan") ? (savedMap.get("plan") as string) : readSharedText("plan.md"),
    dataNote: update?.note ? String(update.note) : null,
    dataUpdatedAt: update?.updated_at ? Number(update.updated_at) : null,
    gear: gearList,
    library,
    questions: loadQuestions(id, answers),
    spaceProfile,
  };
}

function applyStoreNames<T>(value: T, loc: ResolvedLocation): T {
  if (Array.isArray(value)) return value.map((item) => applyStoreNames(item, loc)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = k === "best_store" && typeof v === "string" ? substituteStoreName(v, loc) : applyStoreNames(v, loc);
    }
    return out as T;
  }
  return value;
}

/** "Rex (35 lb dog), Tom (10 lb cat)" from the pets repeater; null when no pet has been entered. */
function describePets(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null;
  const parts = raw
    .filter((r) => r && typeof r === "object")
    .map((r) => {
      const row = r as Record<string, unknown>;
      const species = row.pet_species === "other" ? String(row.pet_species_other || "pet") : String(row.pet_species || "pet");
      const count = Number(row.pet_count);
      const w = Number(row.pet_weight_lb);
      const bits = [Number.isFinite(w) && w > 0 ? `${w} lb` : "", species].filter(Boolean).join(" ");
      const name = String(row.pet_name || "").trim();
      const n = Number.isFinite(count) && count > 1 ? `${count} ` : "";
      return name ? `${name} (${bits})` : `${n}${bits}`;
    });
  return parts.length ? parts.join(", ") : null;
}

async function storedAnswers(id: string, store: Awaited<ReturnType<typeof getStore>>): Promise<Record<string, unknown>> {
  const row = await store.get("SELECT data, updated_at FROM profiles WHERE household_id = ?", [id]);
  let stored: Record<string, unknown> = {};
  if (row) {
    try {
      const parsed = JSON.parse(String(row.data)) as { answers?: Record<string, unknown> };
      if (parsed.answers && typeof parsed.answers === "object") stored = parsed.answers;
    } catch {
      stored = {};
    }
  }
  return withSeedAnswers(id, stored, row?.updated_at ? Number(row.updated_at) : null);
}

export function loadQuestions(householdId?: string, answers?: Record<string, unknown>): QuestionSchema {
  const file = readSharedJson("questions.json");
  if (!file || !Array.isArray(file.sections)) return FALLBACK_SCHEMA;
  return withTierLabels(withMemberBodyQuestions(withBathroomAndCompostQuestions(withSeedBankQuestions(withDefenseQuestions(file as unknown as QuestionSchema, householdId), householdId, answers)) as QuestionSchema));
}

/**
 * Sex, weight, height and activity level for each person, so the food page can tailor daily calories and macros to
 * each body. questions.json is the content team's file and is replaced on every re-sync, so these fields are added at load time,
 * right after Age. All of them are optional: a blank answer keeps the site's default target.
 */
const MEMBER_BODY_FIELDS: Question[] = [
  {
    id: "member_sex",
    label: "Sex",
    help: "Optional. Used with age, weight and height to work out daily calories.",
    type: "select",
    options: [
      { value: "male", label: "Male" },
      { value: "female", label: "Female" },
    ],
    drives: ["food.targets"],
  },
  {
    id: "member_weight_lb",
    label: "Weight",
    help: "Optional. Current weight in pounds, like the weight we ask for each dog. It tailors daily calories and protein. Only people signed in to this household can see it.",
    type: "number",
    min: 1,
    max: 700,
    step: 0.1,
    unit: "lb",
    drives: ["food.targets"],
  },
  {
    id: "member_height_ft",
    label: "Height",
    help: "Optional. Feet and inches. Only people signed in to this household can see it.",
    type: "number",
    min: 0,
    max: 8,
    step: 1,
    unit: "ft",
    drives: ["food.targets"],
  },
  {
    id: "member_height_in",
    label: "Height, inches",
    type: "number",
    min: 0,
    max: 11.5,
    step: 0.5,
    unit: "in",
    drives: ["food.targets"],
  },
  {
    id: "member_activity",
    label: "Activity level",
    help: "Optional. Pick the one that fits a normal week. If you leave it blank, adults are counted as Sedentary and children use the site's default target.",
    type: "select",
    options: [
      { value: "sedentary", label: "Sedentary: mostly sitting, little exercise" },
      { value: "light", label: "Light: light exercise or active work 1 to 3 days a week" },
      { value: "moderate", label: "Moderate: exercise or physical work 3 to 5 days a week" },
      { value: "very", label: "Very active: hard exercise or heavy physical work 6 or 7 days a week" },
    ],
    drives: ["food.targets"],
  },
];

function withMemberBodyQuestions(schema: QuestionSchema): QuestionSchema {
  const sections = schema.sections.map((section) => ({
    ...section,
    questions: section.questions.map((question) => {
      if (question.id !== "members" || question.type !== "repeater" || !Array.isArray(question.fields)) return question;
      const have = new Set(question.fields.map((field) => field.id));
      const extra = MEMBER_BODY_FIELDS.filter((field) => !have.has(field.id));
      if (!extra.length) return question;
      const fields = [...question.fields];
      const age = fields.findIndex((field) => field.id === "member_age");
      fields.splice(age < 0 ? fields.length : age + 1, 0, ...extra);
      return { ...question, fields };
    }),
  }));
  return { ...schema, sections };
}

/** The Garden Seed Bank questions are built from shared/seed-bank.json for the household's region, so they follow the catalog even if questions.json is re-synced. */
function withSeedBankQuestions(schema: QuestionSchema, householdId?: string, answers?: Record<string, unknown>): QuestionSchema {
  const loc = householdId ? resolveLocation(householdId, answers) : null;
  const section = householdId ? seedBankQuestionSection(householdId, loc) : null;
  if (!section) return schema;
  const rest = schema.sections.filter((s) => s.id !== "garden_seeds");
  const at = rest.findIndex((s) => s.id === "home");
  const sections = [...rest];
  sections.splice(at < 0 ? sections.length : at + 1, 0, section as unknown as QuestionSchema["sections"][number]);
  return { ...schema, sections };
}

/** questions.json is the content team's file and is replaced on every re-sync, so the Hunting & Defense questions come from defense.json at load time. */
function withDefenseQuestions(schema: QuestionSchema, householdId?: string): QuestionSchema {
  const defense = readSharedJson("defense.json") as { questions_suggested_new?: Array<Record<string, unknown>> } | null;
  const have = new Set(schema.sections.flatMap((s) => s.questions.map((q) => q.id)));
  const extra = (defense?.questions_suggested_new ?? [])
    .filter((q) => typeof q.id === "string" && !have.has(q.id as string))
    .map((q) => {
      const question = { ...q } as Record<string, unknown>;
      const extraHelp = householdId && question.household_text && typeof question.household_text === "object"
        ? String((question.household_text as Record<string, string>)[householdId] ?? "")
        : "";
      if (extraHelp) question.help = [question.help, extraHelp].filter(Boolean).join(" ");
      delete question.household_text;
      return question;
    }) as unknown as QuestionSchema["sections"][number]["questions"];
  if (!extra.length || schema.sections.some((s) => s.id === "hunting_defense")) return schema;
  const notes = schema.sections.findIndex((s) => s.id === "notes");
  const section = { id: "hunting_defense", title: "Hunting & defense", questions: extra };
  const sections = [...schema.sections];
  sections.splice(notes < 0 ? sections.length : notes, 0, section);
  return { ...schema, sections };
}

function readOptionalJson(id: string, filename: string): Record<string, unknown> | null {
  const file = path.join(process.cwd(), "data", "households", id, filename);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readSharedText(filename: string): string {
  return readFileSync(path.join(process.cwd(), "data", filename), "utf8");
}

export function markdownTopSection(source: string, headingStart: string): string {
  const lines = source.split("\n");
  const start = lines.findIndex((line) => line.startsWith(headingStart));
  if (start < 0) return source;
  let end = lines.length;
  for (let index = start + 1; index < lines.length; index += 1) {
    if (lines[index].startsWith("# Section ")) {
      end = index;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim();
}

function readSharedJson(filename: string): Record<string, unknown> | null {
  const file = path.join(process.cwd(), "data", "shared", filename);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}
