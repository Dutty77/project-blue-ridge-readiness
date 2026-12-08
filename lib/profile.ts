export type Profile = {
  members: { name: string; ageRange: string; role: "adult" | "child" }[];
  pets: { type: string; breed: string; weight: string }[];
  prescriptions: { has: "" | "yes" | "no"; count: string; refrigeration: "" | "yes" | "no" };
  devices: { cpap: "" | "yes" | "no"; other: string };
  diet: string[];
  dietNotes: string;
  favorites: string;
  comfort: string;
  wontEat: string;
  alreadyHave: string;
  foodBudget: string;
  healthBudget: string;
  stores: string;
  notes: string;
};

export const EMPTY_PROFILE: Profile = {
  members: [{ name: "", ageRange: "", role: "adult" }],
  pets: [{ type: "", breed: "", weight: "" }],
  prescriptions: { has: "", count: "", refrigeration: "" },
  devices: { cpap: "", other: "" },
  diet: [],
  dietNotes: "",
  favorites: "",
  comfort: "",
  wontEat: "",
  alreadyHave: "",
  foodBudget: "",
  healthBudget: "",
  stores: "",
  notes: "",
};

export function profileFilled(profile: Profile): boolean {
  const named = profile.members.some((member) => member.name.trim());
  return Boolean(
    named &&
      profile.prescriptions.has &&
      profile.devices.cpap &&
      profile.foodBudget.trim() &&
      profile.healthBudget.trim(),
  );
}
