import { notFound } from "next/navigation";
import { BinderView } from "@/components/binder-view";
import { TierLock } from "@/components/premium-lock";
import { hasFeature } from "@/lib/entitlements";
import { householdExists } from "@/lib/tenant";
import { profileAnswers } from "@/lib/inventory-sheet";
import { readPlannerData } from "@/lib/power-planner-data";
import { buildSheetModel } from "@/lib/sheet-model";
import { storesFor } from "@/lib/stores-file";
import { householdLocation } from "@/lib/location-server";
import { applyLocationToPlanner } from "@/lib/location";
import { SHOW_PLANNER } from "@/lib/flags";

/** Printable household binder: every list with check boxes and have/need columns, household info, contacts, power plan, stores. */
export default async function BinderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "binder"))) return <TierLock title="Print binder" householdId={id} feature="binder" detail="Printing, the binder, and PDF lists are part of Plus." />;
  const model = await buildSheetModel(id);
  if (!model) notFound();
  const answers = await profileAnswers(id);
  const loc = await householdLocation(id);
  const area = storesFor(id, loc);
  const stores = (area?.stores ?? []).slice(0, 6).map((s) => ({
    name: s.name, kind: s.type ?? s.kind ?? "", town: s.town ?? "", address: s.address ?? "",
    minutes: s.drive_min ?? s.drive_minutes ?? null, miles: s.miles ?? null, adDay: s.ad_day ?? "",
  }));
  let planner = null;
  let catalog = null;
  if (SHOW_PLANNER) {
    const data = readPlannerData();
    planner = applyLocationToPlanner({
      ...data.planner,
      household_defaults: Object.fromEntries(
        Object.entries(data.planner.household_defaults).map(([hh, d]) => [hh, hh === id ? d : { appliances: d.appliances, defaults: d.defaults }]),
      ),
    }, id, loc);
    catalog = data.catalog;
  }
  const rows = model.rows.map(({ key, section, category, item, unit, target, have, price, store, notes, mode }) => ({ key, section, category, item, unit, target, have, price, store, notes, mode }));
  return <BinderView rows={rows} answers={answers} stores={stores} storesLabel={area?.pendingNote ? `${area.label}. ${area.pendingNote}` : (area?.label ?? "")} planner={planner} catalog={catalog} />;
}
