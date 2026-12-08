// Each person's daily food targets from the "Tell us about your household" answers
// (age, sex, weight, height and activity level). Pure math: no network and no database.

/** Carbs, protein and fat, in grams. */
export type Grams = [number, number, number];

export type Sex = "" | "male" | "female";
export type Activity = "" | "sedentary" | "light" | "moderate" | "very";
export const ACTIVITY_LABEL: Record<Exclude<Activity, "">, string> = { sedentary: "Sedentary", light: "Light", moderate: "Moderate", very: "Very active" };
/** Standard activity multipliers applied to BMR (Mifflin-St Jeor). */
export const ACTIVITY_FACTOR: Record<Exclude<Activity, "">, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725 };

/** What the household form stores for one person (strings, as typed). */
export type PersonInput = {
  id: string;
  name: string;
  role: string;
  age: string;
  child: boolean;
  sex: Sex;
  weightLb: string;
  heightFt: string;
  heightIn: string;
  activity: Activity;
  clothing: string;
  shoe: string;
};

export const DEMO_PEOPLE: PersonInput[] = [
  { id: "adult-1", name: "Adult 1", role: "adult", age: "", child: false, sex: "male", weightLb: "", heightFt: "", heightIn: "", activity: "", clothing: "", shoe: "" },
  { id: "adult-2", name: "Adult 2", role: "partner", age: "", child: false, sex: "female", weightLb: "", heightFt: "", heightIn: "", activity: "", clothing: "", shoe: "" },
  { id: "child-1", name: "Child", role: "child", age: "3", child: true, sex: "female", weightLb: "", heightFt: "", heightIn: "", activity: "", clothing: "", shoe: "" },
];

/** Site defaults: food.json plans about 2,200 kcal a day per adult and 1,200 for a young child. */
const DEFAULT_ADULT_KCAL = 2200;
const DEFAULT_CHILD_KCAL = 1200;
const DEFAULT_ADULT_SPLIT: Grams = [0.55, 0.15, 0.3];
const DEFAULT_CHILD_SPLIT: Grams = [0.5, 0.15, 0.35];

const LB_PER_KG = 2.2046226218;
const CM_PER_IN = 2.54;
const num = (v: unknown) => {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export type PersonTarget = {
  id: string;
  name: string;
  detail: string;
  child: boolean;
  kcalDay: number;
  gramsDay: Grams;
  servingsDay: number;
  /** "entered" when the target comes from the household form; "default" otherwise. */
  source: "entered" | "default";
  /** Short explanation of how the calorie number was found. */
  basis: string;
  /** True when calories came from the form but protein had no weight to work from. */
  proteinDefault: boolean;
};

/**
 * Children ages 2 to 17: Dietary Guidelines for Americans 2020-2025, Appendix 2, Table A2-2
 * (sedentary, moderately active, active). Index 0 is age 2.
 */
const CHILD_TABLE: Record<"male" | "female", Array<[number, number, number]>> = {
  male: [
    [1000, 1000, 1000], [1000, 1400, 1400], [1200, 1400, 1600], [1200, 1400, 1600], [1400, 1600, 1800], [1400, 1600, 1800],
    [1400, 1600, 2000], [1600, 1800, 2000], [1600, 1800, 2200], [1800, 2000, 2200], [1800, 2200, 2400], [2000, 2200, 2600],
    [2000, 2400, 2800], [2200, 2600, 3000], [2400, 2800, 3200], [2400, 2800, 3200],
  ],
  female: [
    [1000, 1000, 1000], [1000, 1200, 1400], [1200, 1400, 1400], [1200, 1400, 1600], [1200, 1400, 1600], [1200, 1600, 1800],
    [1400, 1600, 1800], [1400, 1600, 1800], [1400, 1800, 2000], [1600, 1800, 2000], [1600, 2000, 2200], [1600, 2000, 2200],
    [1800, 2000, 2400], [1800, 2000, 2400], [1800, 2000, 2400], [1800, 2000, 2400],
  ],
};

/** The table has three activity levels; "light" sits between sedentary and moderate (rounded down to the table's 200 kcal steps). */
function childKcal(sex: "male" | "female", age: number, activity: Exclude<Activity, "">): number {
  const row = CHILD_TABLE[sex][Math.min(15, Math.max(0, age - 2))];
  if (activity === "sedentary") return row[0];
  if (activity === "moderate") return row[1];
  if (activity === "very") return row[2];
  return Math.floor((row[0] + row[1]) / 2 / 200) * 200;
}

/** Protein RDA for children (g a day) and the g/kg figure used when a weight is entered. */
function childProtein(sex: Sex, age: number): { rda: number; perKg: number } {
  if (age <= 3) return { rda: 13, perKg: 1.05 };
  if (age <= 8) return { rda: 19, perKg: 0.95 };
  if (age <= 13) return { rda: 34, perKg: 0.95 };
  return { rda: sex === "male" ? 52 : 46, perKg: 0.85 };
}

export function personTarget(p: PersonInput): PersonTarget {
  const age = num(p.age);
  const child = p.child || (age > 0 && age < 18);
  const sex = p.sex;
  const lb = num(p.weightLb);
  const kg = lb / LB_PER_KG;
  const inches = num(p.heightFt) * 12 + num(p.heightIn);
  const cm = inches * CM_PER_IN;
  // A young child (or one with no age yet) is sized for age 3, as the food plan is.
  const childAge = child ? (age >= 4 ? Math.min(17, Math.floor(age)) : 3) : 0;
  const detail = [child && age < 4 ? "sized for age 3" : age ? `age ${age}` : "", sex].filter(Boolean).join(", ");
  const servingsDay = child && childAge <= 5 ? 5 : 4; // eating occasions: 3 meals + 1 snack (adults), 3 meals + 2 snacks (young children)
  const name = p.name.trim() || "Someone";

  if (!child) {
    if (sex && lb && inches && age) {
      const bmr = 10 * kg + 6.25 * cm - 5 * age + (sex === "male" ? 5 : -161);
      const factor = ACTIVITY_FACTOR[p.activity || "sedentary"];
      const kcal = Math.round((bmr * factor) / 10) * 10;
      const protein = 0.8 * kg;
      const fat = (kcal * 0.3) / 9;
      const carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4);
      const level = ACTIVITY_LABEL[p.activity || "sedentary"].toLowerCase();
      return { id: p.id, name, detail, child, kcalDay: kcal, gramsDay: [carbs, protein, fat], servingsDay, source: "entered", basis: `Mifflin-St Jeor × ${factor} (${level}${p.activity ? "" : ", the default"})`, proteinDefault: false };
    }
    const kcal = DEFAULT_ADULT_KCAL;
    return { id: p.id, name, detail, child, kcalDay: kcal, gramsDay: [(kcal * DEFAULT_ADULT_SPLIT[0]) / 4, (kcal * DEFAULT_ADULT_SPLIT[1]) / 4, (kcal * DEFAULT_ADULT_SPLIT[2]) / 9], servingsDay, source: "default", basis: "Site default", proteinDefault: true };
  }

  // Child: the Dietary Guidelines table once sex and activity are known; otherwise the site's 1,200 kcal default.
  if (sex && p.activity) {
    const kcal = childKcal(sex, childAge, p.activity);
    const { rda, perKg } = childProtein(sex, childAge);
    const protein = lb ? Math.max(rda, perKg * kg) : rda;
    const fatShare = childAge <= 3 ? 0.35 : 0.3;
    const fat = (kcal * fatShare) / 9;
    const carbs = Math.max(0, (kcal - protein * 4 - fat * 9) / 4);
    return { id: p.id, name, detail, child, kcalDay: kcal, gramsDay: [carbs, protein, fat], servingsDay, source: "entered", basis: `Dietary Guidelines table (${ACTIVITY_LABEL[p.activity].toLowerCase()})`, proteinDefault: !lb };
  }
  const kcal = DEFAULT_CHILD_KCAL;
  return { id: p.id, name, detail, child, kcalDay: kcal, gramsDay: [(kcal * DEFAULT_CHILD_SPLIT[0]) / 4, (kcal * DEFAULT_CHILD_SPLIT[1]) / 4, (kcal * DEFAULT_CHILD_SPLIT[2]) / 9], servingsDay, source: "default", basis: "Site default", proteinDefault: true };
}

export type HouseholdNeeds = {
  people: PersonTarget[];
  kcalDay: number;
  kcalYear: number;
  gramsDay: Grams;
  gramsYear: Grams;
  servingsYear: number;
  anyEntered: boolean;
  allEntered: boolean;
};

export function householdNeeds(people: PersonInput[]): HouseholdNeeds {
  const targets = people.map(personTarget);
  const gramsDay = [0, 1, 2].map((i) => targets.reduce((s, t) => s + t.gramsDay[i], 0)) as Grams;
  const kcalDay = targets.reduce((s, t) => s + t.kcalDay, 0);
  return {
    people: targets,
    kcalDay,
    kcalYear: kcalDay * 365,
    gramsDay,
    gramsYear: gramsDay.map((g) => g * 365) as Grams,
    servingsYear: targets.reduce((s, t) => s + t.servingsDay, 0) * 365,
    anyEntered: targets.some((t) => t.source === "entered"),
    allEntered: targets.every((t) => t.source === "entered"),
  };
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/** The people in a household, from the saved questionnaire answers (the "members" repeater). Rows with no name are skipped. */
export function peopleFromAnswers(answers: Record<string, unknown> | null | undefined): PersonInput[] {
  const rows = Array.isArray(answers?.members) ? (answers.members as unknown[]) : [];
  return rows
    .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object")
    .filter((r) => str(r.member_name).trim())
    .map((r, i) => {
      const sex = str(r.member_sex);
      const activity = str(r.member_activity);
      return {
        id: `m${i}`,
        name: str(r.member_name).trim(),
        role: str(r.member_role),
        age: str(r.member_age),
        child: r.member_is_child === true || r.member_role === "child",
        sex: (sex === "male" || sex === "female" ? sex : "") as Sex,
        weightLb: str(r.member_weight_lb),
        heightFt: str(r.member_height_ft),
        heightIn: str(r.member_height_in),
        activity: (["sedentary", "light", "moderate", "very"].includes(activity) ? activity : "") as Activity,
        clothing: str(r.member_clothing_size),
        shoe: str(r.member_shoe_size),
      };
    });
}
