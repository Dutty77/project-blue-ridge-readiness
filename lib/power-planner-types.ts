/** Shapes returned by data/shared/power-planner.js plan(). Only what the wizard screens read. */
export type PlanItemLine = {
  id: string; name: string; short_name?: string; generic_name?: string; qty: number; price: number | null; price_status?: string;
  line_total: number | null; url: string | null; reason?: string; phase: 1 | 2 | 3; pick_one_of?: string[];
};
export type PlanResult = {
  runningW: number; surgeW: number; dailyWh: number;
  tier: "A" | "B" | "C" | "D"; tierLabel: string; tierSummary?: string;
  explain: string[]; warnings: string[];
  generatorRequiredW?: number;
  generator: { id?: string | null; name: string; short_name?: string; running_w: number; starting_w: number; outlets?: string; big_enough?: boolean; spec_confidence?: string; owned?: boolean } | null;
  gap?: {
    runningW: number; surgeW: number; dailyWh: number; fuelDaysOnHand: number | null;
    covered: boolean; runningCovered: boolean; surgeCovered: boolean; surgeOnly: boolean; softStartFixes: boolean; dailyCovered: boolean;
  };
  owned?: {
    runningW: number; startingW: number; display_w?: number; hasGenerator: boolean; hasStation: boolean;
    panelW: number; storedWh: number; gasoline_gal?: number; propane_lb?: number; solarDailyWh?: number; dailyWh?: number;
    entries?: Array<{ type: string; name?: string; short_name?: string; qty?: number; running_w?: number; starting_w?: number; wh?: number; w?: number }>;
  };
  comfort_estimates?: Record<string, { runningW: number; surgeW: number; dailyWh: number; itemCount: number; designSeason?: string; label?: string }>;
  comfort?: string | null;
  generatorSizing?: { min_running_rating_w: number; min_starting_rating_w: number; rule: string } | null;
  batteryWh: number; batteryDays?: number;
  station: { id: string; units: number; wh_each: number; ac_w_each: number } | null;
  solarW: number; solarCoveragePct?: number; panelCount: number; sunHoursUsed?: number; designSeason?: string;
  fuel: {
    applies: boolean; days?: number; gasoline_gal_per_day?: number; propane_lb_per_day?: number; gasoline_gal_storage?: number;
    propane_lb_storage?: number; gasoline_cans_5gal?: number; propane_20lb_cylinders?: number; note?: string; notes?: string[];
    shelf_life?: { gasoline_stabilized_months?: string; propane?: string };
  } | null;
  wind: {
    suitable_to_consider: boolean; note?: string; assumed_avg_mph?: number; avg_source?: string; selected?: boolean; est_wh_per_day?: number;
    counted_wh_per_day?: number; low_wind?: boolean; pct_of_daily_need?: number; minimum_useful_avg_mph?: number;
    turbine?: { id: string; label: string; rated_w: number; volts: number; rotor_ft: number; kit_id: string };
  } | null;
  smallSpace?: {
    season: string; wh_per_day: number; running_w: number; surge_w: number; battery_wh_to_run_on_battery: number; power_stations_1kwh: number;
    solar_w_to_run_on_solar: number; has_1500w_heater: boolean; ids: string[]; note: string;
  } | null;
  medical: { cpap_count: number; nights_per_battery_estimate: number | null; products: string[]; battery_only_option: string; cable_note: string | null; oxygen_note: string | null } | null;
  shoppingList: PlanItemLine[]; totalCost: number; unpricedIds?: string[];
  budget: { total_cost: number; phase_totals: Record<string, number>; budget_total?: number | null; fits?: boolean | null; phases_that_fit?: number } | null;
  allWeather: {
    cloudy?: string; calm?: string; snowy?: string; long_outage?: string; hot?: string; cold?: string;
    household_notes?: Record<string, string>;
  } | null;
};
export type PlanFn = (input: Record<string, unknown>, planner: unknown, catalog: unknown) => PlanResult;
