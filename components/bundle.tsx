"use client";

import { createContext, useContext } from "react";
import { FALLBACK_SCHEMA, type QuestionSchema } from "@/lib/question-schema";
import type { SpaceProfile } from "@/lib/storage-space";
import food from "@/data/food.json";
import health from "@/data/health.json";
import weeklyFood from "@/data/weekly-food.json";
import weeklyHealth from "@/data/weekly-health.json";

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
  foodBudget: number;
  healthBudget: number;
  gearBudget: number | null;
};

export type Bundle = {
  meta: HouseholdMeta;
  placeholder: boolean;
  placeholderNote: string;
  food: typeof food;
  health: typeof health;
  weeklyFood: typeof weeklyFood;
  weeklyHealth: typeof weeklyHealth;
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

const fallback: Bundle = {
  meta: {
    id: "demo",
    name: "Demo Household",
    place: "Example Town, USA",
    people: "Two adults and one young child (example)",
    relation: "Example household",
    pets: "Buddy (40 lb mixed-breed dog, example)",
    hasDog: true,
    foodBudget: 50,
    healthBudget: 50,
    gearBudget: null,
  },
  placeholder: true,
  placeholderNote: "",
  food,
  health,
  weeklyFood,
  weeklyHealth,
  stores: "",
  meals: "",
  plan: "",
  dataNote: null,
  dataUpdatedAt: null,
  gear: null,
  library: null,
  questions: FALLBACK_SCHEMA,
  spaceProfile: { hasCpap: true, hasPets: true, hasChild: false },
};

const BundleContext = createContext<Bundle | null>(null);

export function BundleProvider({ value, children }: { value: Bundle; children: React.ReactNode }) {
  return <BundleContext.Provider value={value}>{children}</BundleContext.Provider>;
}

export function useLists(): Bundle {
  return useContext(BundleContext) ?? fallback;
}
