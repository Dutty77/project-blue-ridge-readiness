"use client";

import Link from "next/link";
import { useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { announceLogged } from "@/components/bought";
import { JarFields, newJarDraft, useStockFeed, type FeedRow, type JarDraft } from "@/components/jar-kit";
import { allocate, computeMeat, cutLabel, freezerRisk, MEAT, planPercent, prettyDate, proteinLines, shelfHint, storageLabel, typeLabel, type MeatInput } from "@/lib/meat";
import { convertJars } from "@/lib/jars";

type Draft = {
  type: string; storage: string; cuts: string[]; mode: "lb" | "pkg" | "jars";
  lb: string; packages: string; lbPer: string; jars: JarDraft; jarLb: string; processedOn: string; finished: boolean;
};
const blank = (): Draft => ({ type: "", storage: "frozen", cuts: [], mode: "lb", lb: "", packages: "", lbPer: "", jars: { ...newJarDraft(), size: 32 }, jarLb: "", processedOn: "", finished: true });

function draftToInput(d: Draft): MeatInput {
  const num = (v: string) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };
  const jarsIn = d.storage === "canned" && d.mode === "jars" ? draftToInputJar(d.jars) : null;
  return {
    type: d.type, storage: d.storage, cuts: d.cuts,
    lb: d.storage === "canned" && d.mode === "jars" ? num(d.jarLb) : d.mode === "lb" ? num(d.lb) : null,
    packages: d.mode === "pkg" ? num(d.packages) : null,
    lbPerPackage: d.mode === "pkg" ? num(d.lbPer) : null,
    jars: jarsIn, weightIsFinished: d.finished, processedOn: d.processedOn || null,
  };
}
function draftToInputJar(j: JarDraft) {
  const count = Number(j.count) || 0;
  return count > 0 ? { sizeFlOz: j.size, count, fill: j.fill } : null;
}

function inputToDraftMeat(i: MeatInput): Draft {
  const d = blank();
  d.type = i.type; d.storage = i.storage; d.cuts = i.cuts ?? []; d.processedOn = i.processedOn ?? ""; d.finished = i.weightIsFinished !== false;
  if (i.storage === "canned" && i.jars) { d.mode = "jars"; d.jars = { ...newJarDraft(), size: i.jars.sizeFlOz, count: String(i.jars.count), fill: i.jars.fill }; d.jarLb = i.lb ? String(i.lb) : ""; }
  else if (i.packages && i.lbPerPackage) { d.mode = "pkg"; d.packages = String(i.packages); d.lbPer = String(i.lbPerPackage); }
  else { d.mode = "lb"; d.lb = i.lb ? String(i.lb) : ""; }
  return d;
}

export function MeatForm({ edit, onDone }: { edit?: FeedRow; onDone?: () => void }) {
  const { meta, food } = useLists();
  const { refresh } = useProgress();
  const [d, setD] = useState<Draft>(edit?.meat ? inputToDraftMeat(edit.meat.input) : blank());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const input = draftToInput(d);
  const result = computeMeat(input);
  const lines = proteinLines(food as unknown as Parameters<typeof proteinLines>[0]);
  const pct = result.ok ? planPercent(result.creditLb, lines) : null;
  const alloc = result.ok ? allocate(result.creditLb, lines) : [];
  const canned = d.storage === "canned";
  const jarsOnly = canned && d.mode === "jars";

  const submit = async () => {
    setBusy(true); setMsg(null);
    try {
      const url = `/api/households/${meta.id}/additions`;
      let res: Response;
      if (edit) {
        res = await fetch(url, { method: "PATCH", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: edit.id, meat: input }) });
      } else {
        const form = new FormData();
        form.set("name", "Meat & game");
        form.set("category", "meat");
        form.set("meat", JSON.stringify(input));
        res = await fetch(url, { method: "POST", credentials: "include", body: form });
      }
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save.");
      setMsg({ text: body.message, ok: true });
      if (!edit) setD(blank());
      announceLogged();
      await refresh();
      if (edit) onDone?.();
    } catch (e) {
      setMsg({ text: e instanceof Error ? e.message : "Could not save." });
    } finally { setBusy(false); }
  };

  return (
    <div className="jar-fields meat-form" aria-label="Meat and game entry">
      <fieldset className="jar-group">
        <legend>What kind</legend>
        <div className="jar-chips" role="group" aria-label="Kind of meat">
          {MEAT.types.map((t) => (
            <button key={t.id} type="button" className="jar-chip" aria-pressed={d.type === t.id} onClick={() => set({ type: t.id })}><b>{t.label}</b></button>
          ))}
        </div>
      </fieldset>
      <fieldset className="jar-group">
        <legend>How it is stored</legend>
        <div className="jar-chips" role="group" aria-label="Storage">
          {MEAT.storage.map((s) => (
            <button key={s.id} type="button" className="jar-chip" aria-pressed={d.storage === s.id} onClick={() => set({ storage: s.id, mode: s.id === "canned" ? "jars" : d.mode === "jars" ? "lb" : d.mode })}><b>{s.label}</b></button>
          ))}
        </div>
      </fieldset>
      <fieldset className="jar-group">
        <legend>How much</legend>
        <div className="jar-chips three" role="group" aria-label="Amount style">
          <button type="button" className="jar-chip" aria-pressed={d.mode === "lb"} onClick={() => set({ mode: "lb" })}><b>Pounds</b></button>
          <button type="button" className="jar-chip" aria-pressed={d.mode === "pkg"} onClick={() => set({ mode: "pkg" })}><b>Packages</b><small>× lb each</small></button>
          {canned ? <button type="button" className="jar-chip" aria-pressed={d.mode === "jars"} onClick={() => set({ mode: "jars" })}><b>Jars</b><small>pressure-canned</small></button> : null}
        </div>
        {d.mode === "lb" ? (
          <label className="grid gap-1 text-lg font-semibold mt-3">
            Pounds (packaged weight)
            <input className="field" inputMode="decimal" aria-label="Pounds" value={d.lb} onChange={(e) => set({ lb: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="e.g. 45" />
          </label>
        ) : null}
        {d.mode === "pkg" ? (
          <div className="grid grid-cols-2 gap-3 mt-3">
            <label className="grid gap-1 text-lg font-semibold">Packages
              <input className="field" inputMode="decimal" aria-label="Packages" value={d.packages} onChange={(e) => set({ packages: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="e.g. 30" />
            </label>
            <label className="grid gap-1 text-lg font-semibold">Pounds each
              <input className="field" inputMode="decimal" aria-label="Pounds per package" value={d.lbPer} onChange={(e) => set({ lbPer: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="e.g. 1.5" />
            </label>
          </div>
        ) : null}
        {jarsOnly ? (
          <div className="mt-3">
            <JarFields draft={d.jars} onChange={(jars) => set({ jars })} item={null} compact />
            <label className="grid gap-1 text-lg font-semibold mt-3">
              Pounds of meat that went into the jars <small className="font-normal">(optional, makes the count exact)</small>
              <input className="field" inputMode="decimal" aria-label="Pounds of meat in the jars" value={d.jarLb} onChange={(e) => set({ jarLb: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="e.g. 14" />
            </label>
          </div>
        ) : null}
        <p className="mt-2 text-base text-[var(--ink-soft)]">{MEAT.packaged_weight_note}</p>
      </fieldset>
      <fieldset className="jar-group">
        <legend>Cuts <small>(optional)</small></legend>
        <div className="jar-chips" role="group" aria-label="Cuts">
          {MEAT.cuts.map((c) => (
            <button key={c.id} type="button" className="jar-chip" aria-pressed={d.cuts.includes(c.id)} onClick={() => setD((cur) => ({ ...cur, cuts: cur.cuts.includes(c.id) ? cur.cuts.filter((x) => x !== c.id) : [...cur.cuts, c.id] }))}><b>{c.label}</b></button>
          ))}
        </div>
      </fieldset>
      {d.storage === "jerky" ? (
        <label className="jar-check">
          <input type="checkbox" checked={d.finished} onChange={(e) => set({ finished: e.target.checked })} />
          <span>This weight is the finished jerky <small>(about 4 oz of jerky per raw pound, USDA)</small></span>
        </label>
      ) : null}
      <label className="grid gap-1 text-lg font-semibold">
        Date processed <small className="font-normal">(optional, shows a use-by hint)</small>
        <input type="date" className="field" aria-label="Date processed" value={d.processedOn} onChange={(e) => set({ processedOn: e.target.value })} />
      </label>
      <div className={`jar-result ${result.ok ? "ok" : ""}`} role="status" aria-live="polite">
        {result.ok ? (
          <>
            <p className="jar-line"><b>{result.label}</b></p>
            <p>
              Counts <b>{Math.round(result.creditLb * 10) / 10} lb</b> toward your protein plan
              {pct !== null ? ` (${pct}% of the year's canned meat and fish)` : ""}
              {alloc.length ? `, shared across ${alloc.map((a) => a.name.split(",")[0].toLowerCase()).join(" and ")}` : ""}.
            </p>
            {result.creditNote ? <p className="jar-how">{result.creditNote}</p> : null}
            {result.hint ? <p className="jar-how">{result.hint.text}{result.hint.useFirstBy ? ` Use first by about ${prettyDate(result.hint.useFirstBy)}${result.hint.qualityThrough && result.hint.qualityThrough !== result.hint.useFirstBy ? `; quality fades after about ${prettyDate(result.hint.qualityThrough)}` : ""}.` : ""}</p> : null}
            {result.atRisk ? <p className="jar-risk"><b>Blackout risk:</b> frozen meat. A full freezer holds about 2 days without power, half-full about 1 day.</p> : null}
          </>
        ) : (
          <p className="jar-how">{result.problem}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="print-btn big" disabled={busy || !result.ok} onClick={() => void submit()}>{busy ? "Saving…" : edit ? "Save changes" : "Add meat & game"}</button>
        {edit || (msg?.ok && onDone) ? <button type="button" className="print-btn alt" onClick={onDone}>{edit ? "Cancel" : "Done"}</button> : null}
      </div>
      {msg ? <p className="text-lg font-semibold" role="status">{msg.text}</p> : null}
    </div>
  );
}

/** Row editor inside the Just Added panel. */
export function MeatEditor({ row, onClose, onSaved }: { row: FeedRow; onClose: () => void; onSaved: () => Promise<void> }) {
  const { meta } = useLists();
  const remove = async () => {
    if (!window.confirm(`Remove ${row.name}? Its pounds come back off your protein plan.`)) return;
    await fetch(`/api/households/${meta.id}/additions?id=${row.id}`, { method: "DELETE", credentials: "include" });
    await onSaved();
  };
  return (
    <li className="ja-row ja-edit">
      <p className="jar-title">{row.name}</p>
      <MeatForm edit={row} onDone={() => void onSaved()} />
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="print-btn alt" onClick={onClose}>Close</button>
        <button type="button" className="print-btn alt" onClick={() => void remove()}>Remove</button>
      </div>
    </li>
  );
}

/** Meat & game block on the Food inventory tab. */
export function MeatSection() {
  const { meta, food } = useLists();
  const { user, refresh } = useProgress();
  const rows = useStockFeed().filter((r) => r.meat);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const lines = proteinLines(food as unknown as Parameters<typeof proteinLines>[0]);
  const totalLb = rows.reduce((s, r) => s + (r.meat?.result.lb ?? 0), 0);
  const creditLb = rows.reduce((s, r) => s + (r.meat?.result.creditLb ?? 0), 0);
  const frozen = rows.filter((r) => r.meat?.input.storage === "frozen").reduce((s, r) => s + (r.meat?.result.lb ?? 0), 0);
  const risk = freezerRisk(frozen);
  const pct = planPercent(creditLb, lines);
  const remove = async (r: FeedRow) => {
    if (!window.confirm(`Remove ${r.name}? Its pounds come back off your protein plan.`)) return;
    await fetch(`/api/households/${meta.id}/additions?id=${r.id}`, { method: "DELETE", credentials: "include" });
    announceLogged();
    await refresh();
  };
  return (
    <section className="mt-8 paper-card p-5" id="meat-game" aria-labelledby="meat-title">
      <h2 id="meat-title" className="font-display text-3xl">Meat &amp; game</h2>
      <p className="mt-2 text-lg leading-relaxed">
        Bought beef or pork in bulk? Shot a deer or a hog? Log it here by the pound. It counts toward your canned meat and fish plan{pct !== null ? " (and the leaderboard)" : ""}.
      </p>
      {rows.length ? (
        <p className="mt-2 text-lg font-semibold">
          {Math.round(totalLb * 10) / 10} lb logged{pct !== null ? ` · ${Math.min(pct, 999)}% of the year's canned meat and fish plan` : ""}
        </p>
      ) : null}
      {frozen > 0 ? (
        <div className="jar-risk mt-3" role="note">
          <b>Blackout risk: {risk.frozenLb} lb is frozen.</b> A full freezer keeps food frozen about {risk.fullHours / 24} days without power, a half-full one about {risk.halfHours / 24} day (USDA FSIS). Past that, can, dehydrate or cook it first.{" "}
          <Link className="font-semibold underline" href={`/h/${meta.id}/power-planner`}>Open the blackout power planner</Link> and add the “Large upright freezer (for meat)” to see what it takes to keep it running.
        </div>
      ) : null}
      {rows.length ? (
        <ul className="jar-entries mt-3" aria-label="Meat and game entries">
          {rows.map((r) => {
            const hint = r.meat ? shelfHint(r.meat.input) : null;
            return editing === r.id ? (
              <li key={r.id}><div className="w-full"><MeatForm edit={r} onDone={() => setEditing(null)} /></div></li>
            ) : (
              <li key={r.id}>
                <span>
                  <b>{r.name}</b>
                  {r.meat?.input.cuts?.length ? <small> · {r.meat.input.cuts.map(cutLabel).join(", ")}</small> : null}
                  {r.meat?.input.processedOn ? <small> · processed {prettyDate(r.meat.input.processedOn)}</small> : null}
                  {r.meat?.result.atRisk ? <em> · at risk in a long blackout</em> : null}
                  {hint?.useFirstBy ? <small className="block">Use first by about {prettyDate(hint.useFirstBy)} (quality fades after {prettyDate(hint.qualityThrough ?? hint.useFirstBy)}).</small> : hint ? <small className="block">{hint.text.split(".")[0]}.</small> : null}
                  {r.meat?.result.creditNote ? <small className="block">{r.meat.result.creditNote}</small> : null}
                </span>
                <span className="jar-entry-actions">
                  <button type="button" className="link-btn" onClick={() => setEditing(r.id)}>Fix</button>
                  <button type="button" className="link-btn" onClick={() => void remove(r)}>Remove</button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {open ? (
        <div className="jar-panel mt-3"><MeatForm onDone={() => setOpen(false)} /></div>
      ) : (
        <button type="button" className="print-btn mt-4" disabled={!user} onClick={() => setOpen(true)}>Add meat or game</button>
      )}
      <p className="mt-3 text-sm text-[var(--ink-soft)]">Shelf-life hints come from USDA FSIS (freezer chart, jerky) and NCHFP/USDA canning guidance. Frozen meat stays safe at 0 °F; the dates are for quality.</p>
    </section>
  );
}

export { storageLabel, typeLabel, convertJars };
