import { notFound } from "next/navigation";
import { TierLock } from "@/components/premium-lock";
import { DefenseView, type DefenseRow } from "@/components/defense-view";
import { hasFeature } from "@/lib/entitlements";
import { householdExists } from "@/lib/tenant";
import { readDefense } from "@/lib/catalog";
import { localDealsFor, resolveDefense, type DefenseFile, type LawTopic } from "@/lib/defense";
import { loadQuestions } from "@/lib/households";
import { profileAnswers } from "@/lib/inventory-sheet";
import { HOUSEHOLD_AREA, STATE_NAMES } from "@/lib/location-data";
import { resolveLocation } from "@/lib/location";

export default async function DefensePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "defense"))) return <TierLock title="Hunting & Defense" householdId={id} feature="defense" detail="Basic can browse the supply lists. Plus opens the full hunting and defense planner." />;
  const file = readDefense() as unknown as DefenseFile;
  const answers = await profileAnswers(id);
  const r = resolveDefense(file, id, answers);
  const house = file.households[id];
  const loc = resolveLocation(id, answers);
  const storeSourceId = (() => {
    if (loc.knownArea) {
      const ids = Object.entries(HOUSEHOLD_AREA).filter(([, area]) => area === loc.areaId).map(([hid]) => hid);
      for (const hid of [id, ...ids]) {
        if (file.households[hid]?.local_stores?.length) return hid;
      }
    }
    return loc.defenseState === house?.state ? id : null;
  })();
  const localStores = (storeSourceId ? file.households[storeSourceId]?.local_stores : null) ?? [];
  const lawKey = loc.lawChecked ? (file.households[storeSourceId ?? id]?.state_law_key ?? r.state) : "";
  const items: DefenseRow[] = r.items.map((i) => ({
    key: i.key, name: i.name, generic_name: i.generic_name, pick: i.pick, rating: i.rating ?? undefined, year_qty: i.year_qty, add_more: i.add_more,
    unit: i.unit, price: i.price ?? null, est_cost: i.est_cost ?? null, best_store: i.best_store, url: i.url ?? null, price_status: i.price_status,
    tier: i.tier, notes: i.notes, sale: i.sale ?? null, category: i.category, fit: i.fit, openQuestions: i.openQuestions, owned: i.owned,
    ownedNote: i.ownedNote ?? null, dupOf: i.dupOf ?? null, isAlternative: i.isAlternative, alternative_to: i.alternative_to ?? null,
    counted: i.counted, countedIfYes: i.countedIfYes, optionalCounts: Boolean(i.optional) && i.count_in_totals !== false && !i.isAlternative && !i.dupOf && !i.owned, count_in_totals: i.count_in_totals !== false, cost: i.cost, optional: Boolean(i.optional), ffl: Boolean(i.ffl_required),
    fflNote: i.ffl_note ?? null, stateNote: i.stateNote ?? null, qtyRule: i.qty_rule ?? null, links: i.links?.[r.state] ? { "hunter education class": i.links[r.state] } : null, isStorage: i.isStorage,
  }));
  const visibleKeys = new Map(r.items.map((i) => [i.key, i]));
  const stateLaw = lawKey ? (file.legal_notes as unknown as Record<string, { state?: string; topics?: LawTopic[] }>)[lawKey] : undefined;
  const rules = file.rules;
  const labels: Record<string, string> = {};
  for (const s of loadQuestions(id).sections) for (const q of s.questions) labels[q.id] = q.label;
  const buyOrder = (house?.buy_order_hint ?? []).map((entry) => {
    const key = typeof entry === "string" ? entry : entry.key;
    const name = typeof entry === "string"
      ? (visibleKeys.get(key)?.generic_name ?? visibleKeys.get(key)?.name ?? key)
      : (entry.generic_name ?? entry.name ?? visibleKeys.get(key)?.generic_name ?? key);
    return { key, name, hidden: !visibleKeys.has(key) };
  }).filter((b) => !b.hidden);
  return (
    <DefenseView
      items={items}
      flags={{ storageNeeded: r.storageNeeded, storagePlanned: r.storagePlanned, hasChild: r.hasChild, systemsOn: r.systemsOn }}
      storageCurrent={typeof answers.firearms_storage_current === "string" ? answers.firearms_storage_current : null}
      state={r.state}
      stateName={STATE_NAMES[r.state] ?? r.state}
      rules={{
        four: rules.four_firearm_safety_rules,
        toddler: [...rules.toddler_proof_storage, ...(rules.household_text?.[id] ?? [])],
        range: rules.range_and_field_basics,
        disclaimer: rules.disclaimer,
      }}
      law={{ disclaimer: file.legal_notes.disclaimer, federal: file.legal_notes.federal.topics, state: stateLaw?.topics ?? [], stateTitle: loc.lawChecked ? (stateLaw?.state ?? r.state) : (loc.lawPendingNote || `We have not yet checked ${loc.stateName} hunting and firearms rules.`) }}
      licenses={loc.lawChecked ? (file.licenses_and_hunter_ed[r.state] ?? null) : null}
      ammoTargets={file.ammo_targets.filter((t) => {
        const it = visibleKeys.get(t.item);
        return it && it.fit !== "no";
      })}
      ammoNote={file.ammo_storage_note ?? ""}
      stores={localStores}
      localDeals={localDealsFor(file, id, r.state).filter((d) => d.price_status === "sale" && !(visibleKeys.get(d.item)?.fit === "no") && visibleKeys.has(d.item)).map((d) => ({ item: d.name, store: d.store, price: d.price, was_price: d.was_price ?? null, url: d.url ?? null }))}
      sizingNotes={house?.sizing_notes ?? []}
      buyOrder={buyOrder}
      caveats={file.caveats}
      disclaimer={file.disclaimer}
      priced={file.priced ?? ""}
      questionLabels={labels}
    />
  );
}
