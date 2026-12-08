"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { useHidden } from "@/components/hidden";
import { planForAnswers } from "@/components/power-planner";
import type { PlannerCatalog, PlannerData } from "@/lib/power-planner-data";
import type { PlanResult } from "@/lib/power-planner-types";
import { Thumb } from "@/components/thumb";
import { listFromKey } from "@/lib/thumbs";
import { SpaceSection } from "@/components/space-section";
import { MapsLinks } from "@/components/maps-links";

type Row = { key: string; section: string; category: string; item: string; unit: string; target: number | null; have: number; price: number | null; store: string; notes: string; mode: "have" | "check" | "week" | "info" };
type StoreLite = { name: string; kind: string; town: string; address: string; minutes: number | null; miles: number | null; adDay: string };

const LIST_SECTIONS: Array<{ id: string; title: string; section: string; blurb: string }> = [
  { id: "food", title: "Food", section: "Food", blurb: "Have and Need are in packs. Write the count on the line when the phone isn't handy." },
  { id: "weekly", title: "Weekly shopping", section: "Weekly", blurb: "One list per week. Tick the box when it's bought." },
  { id: "health", title: "Health & medicine", section: "Health", blurb: "Have and Need are in packs or items." },
  { id: "gear", title: "Gear", section: "Gear", blurb: "Tick when you have it; write how many." },
  { id: "power", title: "Power", section: "Power", blurb: "" },
  { id: "defense", title: "Hunting & defense", section: "Defense", blurb: "" },
  { id: "livestock", title: "Livestock & garden", section: "Livestock", blurb: "" },
  { id: "jars", title: "Jars & meat", section: "Jars & meat", blurb: "Jars, bands and lids on hand, plus home-canned jars and meat already logged." },
  { id: "seed", title: "Seed bank", section: "Seed bank", blurb: "" },
];

const n = (v: number | null | undefined) => (v == null ? "" : String(Math.round(v * 100) / 100));
const today = () => new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

export function BinderView({ rows, answers, stores, storesLabel, planner, catalog }: {
  rows: Row[]; answers: Record<string, unknown>; stores: StoreLite[]; storesLabel: string;
  planner: PlannerData | null; catalog: PlannerCatalog | null;
}) {
  const { meta } = useLists();
  const { have, isChecked, ready } = useProgress();
  const { isHidden } = useHidden();
  const [notes, setNotes] = useState<Record<string, { note: string }>>({});
  const [liveAnswers, setLiveAnswers] = useState(answers);
  const [only, setOnly] = useState<string | null>(null);
  const [printed, setPrinted] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/households/${meta.id}/notes`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((b) => { if (live && b?.notes) setNotes(b.notes); }).catch(() => undefined);
    fetch(`/api/households/${meta.id}/profile`, { credentials: "include" }).then((r) => (r.ok ? r.json() : null)).then((b) => { if (live && b?.answers) setLiveAnswers(b.answers); }).catch(() => undefined);
    return () => { live = false; };
  }, [meta.id]);

  useEffect(() => {
    const after = () => { setOnly(null); document.body.classList.remove("binder-printing"); };
    window.addEventListener("afterprint", after);
    return () => window.removeEventListener("afterprint", after);
  }, []);

  const haveOf = (r: Row) => {
    if (!ready) return r.have;
    if (r.mode === "have") return have(r.key);
    if (r.mode === "check") { const c = have(`${r.key}:n`); return isChecked(r.key) ? Math.max(1, c) : c; }
    if (r.mode === "week") return isChecked(r.key) ? 1 : 0;
    return r.have;
  };

  const plan = useMemo<PlanResult | null>(() => {
    if (!planner || !catalog) return null;
    try { return planForAnswers(liveAnswers, planner, catalog, meta.id); } catch { return null; }
  }, [liveAnswers, planner, catalog, meta.id]);

  const sections = LIST_SECTIONS.map((s) => ({ ...s, rows: rows.filter((r) => r.section === s.section && !isHidden(r.key)) })).filter((s) => s.rows.length);
  const toc = [
    { id: "cover", title: "Household" },
    { id: "contacts", title: "Emergency contacts" },
    { id: "space", title: "How much space you'll need" },
    ...sections.map((s) => ({ id: s.id, title: s.title })),
    ...(plan ? [{ id: "powerplan", title: "Power plan summary" }] : []),
    ...(stores.length ? [{ id: "stores", title: "Closest stores" }] : []),
    { id: "notes", title: "Notes" },
  ];

  const print = (id: string | null) => {
    setOnly(id);
    setPrinted(id ? toc.find((t) => t.id === id)?.title ?? "" : "everything");
    document.body.classList.add("binder-printing");
    setTimeout(() => window.print(), 60);
  };
  const cls = (id: string) => `binder-sec${only && only !== id ? " print-hide" : ""}`;
  const secPrint = (id: string) => (
    <button type="button" className="binder-secprint no-print" onClick={() => print(id)}>Print this section</button>
  );

  return (
    <div className="binder">
      <div className="no-print binder-tools paper-card p-4">
        <h1 className="font-display text-4xl">Print binder</h1>
        <p className="mt-1 text-lg">Every list for {meta.name} with check boxes and Have / Need columns, plus household info, emergency contacts, the power plan and the closest stores. It works offline once this page has been opened online.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" className="print-btn sage" onClick={() => print(null)}>Print everything</button>
          <button type="button" className="print-btn" onClick={() => print(null)}>Download PDF</button>
          <Link href={`/h/${meta.id}/inventory`} className="inline-flex min-h-12 items-center px-1 text-lg font-bold text-[var(--copper-d)] underline">Back to inventory</Link>
        </div>
        <p className="mt-2 text-base">Download PDF: in the print window choose <b>Save as PDF</b> (on iPhone, pinch out on the preview, then Share → Save to Files).</p>
        <p className="mt-3 text-lg font-bold">Or print one section:</p>
        <ul className="binder-toc">
          {toc.map((t) => (
            <li key={t.id}><a href={`#b-${t.id}`}>{t.title}</a> <button type="button" className="binder-secprint" onClick={() => print(t.id)}>Print</button></li>
          ))}
        </ul>
        {printed ? <p className="mt-2 text-base" role="status">Opened the print window for {printed}.</p> : null}
      </div>

      <section id="b-cover" className={`${cls("cover")} binder-cover`}>
        <p className="binder-kicker">Project Blue Ridge Readiness · household binder</p>
        <h2 className="binder-h1">{meta.name}</h2>
        <p className="binder-big">{meta.place}{meta.relation ? ` · ${meta.relation}` : ""}</p>
        <table className="binder-table binder-kv">
          <tbody>
            <tr><th>Who lives here</th><td>{meta.people}</td></tr>
            <tr><th>Pets</th><td>{meta.pets || "None listed"}</td></tr>
            {meta.planHorizon ? <tr><th>Plan</th><td>{meta.planHorizon}</td></tr> : null}
            <tr><th>Printed</th><td>{today()} (counts as of the last sync)</td></tr>
          </tbody>
        </table>
        <h3 className="binder-h3">In this binder</h3>
        <ol className="binder-contents">{toc.slice(1).map((t) => <li key={t.id}>{t.title}</li>)}</ol>
        {secPrint("cover")}
      </section>

      <section id="b-contacts" className={cls("contacts")}>
        <h2 className="binder-h2">Emergency contacts</h2>
        <p className="binder-blurb">Fill these in by hand and keep a copy in the car.</p>
        <table className="binder-table binder-write">
          <thead><tr><th>Who</th><th>Name</th><th>Phone</th><th>Notes</th></tr></thead>
          <tbody>
            {["Out-of-area contact", "Family", "Family", "Neighbor", "Doctor", "Pharmacy", ...(meta.hasDog ? ["Vet"] : []), "Power company", "Water / well service", "Insurance (policy no.)", "Meeting place near home", "Meeting place out of town"].map((who, i) => (
              <tr key={`${who}-${i}`}><td>{who}</td><td /><td /><td /></tr>
            ))}
          </tbody>
        </table>
        <p className="binder-blurb">Emergency: 911 · Poison control: 1-800-222-1222</p>
        {secPrint("contacts")}
      </section>

      <section id="b-space" className={cls("space")}>
        <h2 className="binder-h2">How much space you&apos;ll need</h2>
        <SpaceSection variant="binder" />
        {secPrint("space")}
      </section>

      {sections.map((s) => (
        <section key={s.id} id={`b-${s.id}`} className={cls(s.id)}>
          <h2 className="binder-h2">{s.title}</h2>
          {s.blurb ? <p className="binder-blurb">{s.blurb}</p> : null}
          {s.id === "power" && plan ? <PlanSummary plan={plan} compact /> : null}
          {groupBy(s.rows).map(([category, list]) => (
            <div key={category} className="binder-group">
              <h3 className="binder-h3">{category}</h3>
              <table className="binder-table">
                <thead>
                  <tr><th className="c-box" aria-label="Done" /><th>Item</th><th className="c-num">Need</th><th className="c-num">Have</th><th className="c-num">Still need</th><th className="c-note">Notes</th></tr>
                </thead>
                <tbody>
                  {list.map((r) => {
                    const h = haveOf(r);
                    const need = r.target == null ? null : Math.max(0, r.target - h);
                    const done = r.mode === "week" || r.mode === "check" ? h > 0 : r.target != null && h >= r.target && r.target > 0;
                    return (
                      <tr key={r.key}>
                        <td className="c-box"><span className={`binder-box${done ? " on" : ""}`} aria-label={done ? "done" : "not yet"}>{done ? "✓" : ""}</span></td>
                        <td><Thumb name={r.item} list={listFromKey(r.key)} size="sm" /><b>{r.item}</b>{r.unit ? <small> · {r.unit}</small> : null}{r.store ? <small> · {r.store}</small> : null}</td>
                        <td className="c-num">{n(r.target)}</td>
                        <td className="c-num">{h ? n(h) : ""}</td>
                        <td className="c-num">{need == null ? "" : n(need)}</td>
                        <td className="c-note">{notes[r.key]?.note ?? r.notes}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
          {secPrint(s.id)}
        </section>
      ))}

      {plan ? (
        <section id="b-powerplan" className={cls("powerplan")}>
          <h2 className="binder-h2">Power plan summary</h2>
          <PlanSummary plan={plan} />
          <p className="binder-blurb">From the Power planner answers saved for this household. Change them in the app under Power → Plan your blackout power.</p>
          {secPrint("powerplan")}
        </section>
      ) : null}

      {stores.length ? (
        <section id="b-stores" className={cls("stores")}>
          <h2 className="binder-h2">Closest stores</h2>
          {storesLabel ? <p className="binder-blurb">{storesLabel}</p> : null}
          <table className="binder-table">
            <thead><tr><th>Store</th><th>Address</th><th className="c-num">Drive</th><th>Ad day</th><th className="no-print">Map</th></tr></thead>
            <tbody>
              {stores.map((s, i) => (
                <tr key={`${s.name}-${i}`}><td><b>{s.name}</b>{s.kind ? <small> · {s.kind}</small> : null}</td><td>{s.address || s.town}</td><td className="c-num">{s.minutes != null ? `${s.minutes} min` : ""}{s.miles != null ? ` · ${s.miles} mi` : ""}</td><td>{s.adDay}</td><td className="no-print"><MapsLinks name={s.name} address={s.address} town={s.town} compact /></td></tr>
              ))}
            </tbody>
          </table>
          {secPrint("stores")}
        </section>
      ) : null}

      <section id="b-notes" className={cls("notes")}>
        <h2 className="binder-h2">Notes</h2>
        <div className="binder-lines">{Array.from({ length: 18 }, (_, i) => <div key={i} />)}</div>
        {secPrint("notes")}
      </section>
    </div>
  );
}

function groupBy(rows: Row[]): Array<[string, Row[]]> {
  const map = new Map<string, Row[]>();
  for (const r of rows) {
    const k = r.category || "Other";
    if (!map.has(k)) map.set(k, []);
    map.get(k)!.push(r);
  }
  return [...map.entries()];
}

function PlanSummary({ plan, compact = false }: { plan: PlanResult; compact?: boolean }) {
  const lines: Array<[string, string]> = [
    ["Setup", `${plan.tierLabel}${plan.tierSummary && !compact ? `: ${plan.tierSummary}` : ""}`],
    ["Running load", `${Math.round(plan.runningW).toLocaleString()} W (startup surge ${Math.round(plan.surgeW).toLocaleString()} W)`],
    ["Energy per day", `${Math.round(plan.dailyWh).toLocaleString()} Wh`],
  ];
  if (plan.generator) lines.push(["Generator", `${plan.generator.short_name ?? plan.generator.name} (${plan.generator.running_w.toLocaleString()} W running)${plan.generator.owned ? " · already owned" : ""}`]);
  if (plan.batteryWh) lines.push(["Battery", `${Math.round(plan.batteryWh).toLocaleString()} Wh${plan.batteryDays ? ` · about ${Math.round(plan.batteryDays * 10) / 10} days` : ""}`]);
  if (plan.solarW) lines.push(["Solar", `${plan.solarW.toLocaleString()} W (${plan.panelCount} panel${plan.panelCount === 1 ? "" : "s"})`]);
  if (plan.fuel?.applies) {
    const f = plan.fuel;
    const bits = [f.gasoline_gal_storage ? `${f.gasoline_gal_storage} gal gasoline${f.gasoline_cans_5gal ? ` (${f.gasoline_cans_5gal} × 5-gal cans)` : ""}` : "", f.propane_lb_storage ? `${f.propane_lb_storage} lb propane${f.propane_20lb_cylinders ? ` (${f.propane_20lb_cylinders} × 20-lb tanks)` : ""}` : ""].filter(Boolean);
    if (bits.length) lines.push(["Fuel to store", `${bits.join(" + ")}${f.days ? ` for ${f.days} days` : ""}`]);
  }
  if (plan.medical?.cpap_count) lines.push(["CPAP", `${plan.medical.cpap_count} machine${plan.medical.cpap_count === 1 ? "" : "s"}${plan.medical.nights_per_battery_estimate ? ` · about ${plan.medical.nights_per_battery_estimate} nights per battery` : ""}`]);
  if (plan.totalCost) lines.push(["Shopping list total", `$${Math.round(plan.totalCost).toLocaleString()}`]);
  return (
    <div className="binder-plan">
      <table className="binder-table binder-kv"><tbody>{lines.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>
      {!compact && plan.shoppingList?.length ? (
        <>
          <h3 className="binder-h3">Plan shopping list</h3>
          <table className="binder-table">
            <thead><tr><th className="c-box" /><th>Item</th><th className="c-num">Qty</th><th className="c-num">Price</th></tr></thead>
            <tbody>
              {plan.shoppingList.map((l, i) => {
                const line = l as unknown as { name?: string; short_name?: string; qty?: number; price?: number | null; total?: number | null; owned?: boolean };
                return <tr key={i}><td className="c-box"><span className={`binder-box${line.owned ? " on" : ""}`}>{line.owned ? "✓" : ""}</span></td><td>{line.short_name ?? line.name}</td><td className="c-num">{line.qty ?? 1}</td><td className="c-num">{line.price != null ? `$${Math.round(line.price)}` : ""}</td></tr>;
              })}
            </tbody>
          </table>
        </>
      ) : null}
      {!compact && plan.warnings?.length ? <ul className="binder-warn">{plan.warnings.slice(0, 6).map((w, i) => <li key={i}>{w}</li>)}</ul> : null}
    </div>
  );
}
