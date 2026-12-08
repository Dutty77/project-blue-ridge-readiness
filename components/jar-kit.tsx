"use client";

import { useCallback, useEffect, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { announceLogged } from "@/components/bought";
import {
  convertJars, JAR_DATA, JAR_FILLS, JAR_SIZES, resolveFood, rowsForItem,
  type ItemInfo, type JarInput, type JarResult,
} from "@/lib/jars";
import type { MeatInput } from "@/lib/meat";
import supplies from "@/data/shared/jar-supplies.json";
import { QtyStepper } from "@/components/qty-stepper";
import { HideButton, useHidden } from "@/components/hidden";
import { Thumb } from "@/components/thumb";
import { listFromKey } from "@/lib/thumbs";
import { NotForUsButton } from "@/components/not-for-us";

/* ---------- the household's additions, shared by every jar/meat widget on the page ---------- */

export type FeedRow = {
  id: string; by: string; name: string; qty: number; unit: string; category: string;
  status: string; matchedKey: string | null; matchedName: string | null; at: number; source: string;
  jar: { input: JarInput; result: JarResult; counted: boolean } | null;
  meat: {
    input: MeatInput;
    result: { lb: number; creditLb: number; creditNote: string; label: string; storageLabel: string; typeLabel: string; atRisk: boolean };
    alloc: Array<{ key: string; name: string; packs: number; lb: number }>; counted: boolean;
  } | null;
};

const feed: { household: string; rows: FeedRow[] | null; loading: boolean } = { household: "", rows: null, loading: false };
const subs = new Set<() => void>();
let listening = false;

async function loadFeed(household: string) {
  if (feed.loading) return;
  feed.loading = true;
  try {
    const res = await fetch(`/api/households/${household}/additions`, { credentials: "include", cache: "no-store" });
    if (res.ok) {
      feed.household = household;
      feed.rows = ((await res.json()) as { additions: FeedRow[] }).additions.filter((r) => r.jar || r.meat);
      subs.forEach((fn) => fn());
    }
  } finally {
    feed.loading = false;
  }
}

/** Jar and meat entries for this household, kept fresh when anything is logged. */
export function useStockFeed(): FeedRow[] {
  const { meta } = useLists();
  const { user } = useProgress();
  const [, tick] = useState(0);
  useEffect(() => {
    if (!user) return;
    const fn = () => tick((n) => n + 1);
    subs.add(fn);
    if (feed.household !== meta.id || !feed.rows) void loadFeed(meta.id);
    const again = () => void loadFeed(meta.id);
    if (!listening) { listening = true; }
    window.addEventListener("drp:logged", again);
    return () => { subs.delete(fn); window.removeEventListener("drp:logged", again); };
  }, [user, meta.id]);
  return feed.household === meta.id && feed.rows ? feed.rows : [];
}

/* ---------- item info from the household's own plan ---------- */

type FoodItem = { key: string; name: string; unit?: string; pack?: string; pack_units?: number; packs_needed?: number };

export function useFoodIndex() {
  const { food } = useLists();
  return useCallback((key: string): (ItemInfo & { packsNeeded: number }) | null => {
    const bare = key.replace(/^(food|dogfood):/, "");
    for (const c of (food as unknown as { categories: Array<{ items: FoodItem[] }> }).categories) {
      for (const it of c.items) {
        if (it.key === bare) return { key: bare, name: it.name, unit: it.unit ?? "", packUnits: Number(it.pack_units) || 1, pack: it.pack, packsNeeded: Number(it.packs_needed) || 0 };
      }
    }
    return null;
  }, [food]);
}

/** For a typed name with no item chosen: find this household's plan item the same way the server does. */
export function useTypedItem(typedName: string) {
  const find = useFoodIndex();
  const row = typedName.trim() ? resolveFood(null, typedName) : null;
  if (!row) return null;
  for (const k of row.item_keys) {
    const hit = find(`food:${k}`);
    if (hit) return hit;
  }
  return null;
}

/* ---------- the jar fields ---------- */

export type JarDraft = { size: number; count: string; fill: number; foodId: string; homeCanned: boolean; weight: string; weightUnit: "oz" | "lb"; perJar: string };
export const newJarDraft = (): JarDraft => ({ size: 32, count: "1", fill: 1, foodId: "", homeCanned: false, weight: "", weightUnit: "oz", perJar: "" });

export function draftToInput(d: JarDraft): JarInput {
  const w = Number(d.weight);
  const p = Number(d.perJar);
  return {
    sizeFlOz: d.size, count: Number(d.count) || 0, fill: d.fill, foodId: d.foodId || null, homeCanned: d.homeCanned,
    jarWeightOz: Number.isFinite(w) && w > 0 ? w * (d.weightUnit === "lb" ? 16 : 1) : null,
    perJarUnits: Number.isFinite(p) && p > 0 ? p : null,
  };
}

export function inputToDraft(i: JarInput): JarDraft {
  const lbs = i.jarWeightOz && i.jarWeightOz >= 16 && Number.isInteger(i.jarWeightOz / 16);
  return {
    size: i.sizeFlOz, count: String(i.count), fill: i.fill, foodId: i.foodId ?? "", homeCanned: !!i.homeCanned,
    weight: i.jarWeightOz ? String(lbs ? i.jarWeightOz / 16 : i.jarWeightOz) : "", weightUnit: lbs ? "lb" : "oz",
    perJar: i.perJarUnits ? String(i.perJarUnits) : "",
  };
}

export function JarFields({
  draft, onChange, item, typedName = "", compact = false,
}: {
  draft: JarDraft; onChange: (d: JarDraft) => void; item: (ItemInfo & { packsNeeded?: number }) | null; typedName?: string; compact?: boolean;
}) {
  const set = (patch: Partial<JarDraft>) => onChange({ ...draft, ...patch });
  const input = draftToInput(draft);
  const result = convertJars(input, item, typedName);
  const variants = item ? rowsForItem(item.key) : [];
  const picked = resolveFood(item, typedName, draft.foodId || null);
  const canLike = item?.unit === "cans";
  const weightUnit = item?.unit === "lb" || item?.unit === "oz";
  const n = Number(draft.count) || 0;
  const share = item?.packsNeeded && result.ok && result.packs ? Math.round((result.packs / item.packsNeeded) * 1000) / 10 : null;
  const step = (d: number) => set({ count: String(Math.max(0, Math.round(((Number(draft.count) || 0) + d) * 100) / 100)) });
  return (
    <div className="jar-fields">
      <fieldset className="jar-group">
        <legend>Jar size</legend>
        <div className="jar-chips" role="group" aria-label="Jar size">
          {JAR_SIZES.map((s) => (
            <button key={s.id} type="button" className="jar-chip" aria-pressed={draft.size === s.fl_oz} onClick={() => set({ size: s.fl_oz })}>
              <b>{s.name}</b>
              <small>{s.fl_oz} fl oz</small>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="jar-group">
        <legend>How many jars</legend>
        <div className="stepper jar-stepper" role="group" aria-label="How many jars">
          <button type="button" className="step minus" onClick={() => step(-1)} aria-label="One less jar" disabled={n <= 0}>−</button>
          <input className="step-n" inputMode="decimal" aria-label="Number of jars" value={draft.count} onChange={(e) => set({ count: e.target.value.replace(/[^0-9.]/g, "") })} />
          <button type="button" className="step plus" onClick={() => step(1)} aria-label="One more jar">+</button>
          <span className="step-l">jar{n === 1 ? "" : "s"}</span>
        </div>
      </fieldset>
      <fieldset className="jar-group">
        <legend>How full</legend>
        <div className="jar-chips three" role="group" aria-label="How full">
          {JAR_FILLS.map((f) => (
            <button key={f.id} type="button" className="jar-chip" aria-pressed={Math.abs(draft.fill - f.fraction) < 0.01} onClick={() => set({ fill: f.fraction })}>
              <b>{f.label}</b>
            </button>
          ))}
        </div>
      </fieldset>
      {variants.length > 1 ? (
        <label className="grid gap-1 text-lg font-semibold">
          What kind is it?
          <select className="field" value={picked?.id ?? ""} onChange={(e) => set({ foodId: e.target.value })}>
            {variants.map((v) => (
              <option key={v.id} value={v.id}>{v.label}</option>
            ))}
          </select>
        </label>
      ) : null}
      {canLike ? (
        <label className="jar-check">
          <input type="checkbox" checked={draft.homeCanned} onChange={(e) => set({ homeCanned: e.target.checked })} />
          <span>Home-canned in the jar <small>(counts jar size against the can size)</small></span>
        </label>
      ) : null}
      {result.needs === "weight" || weightUnit ? (
        <details className="jar-more" open={result.needs === "weight"}>
          <summary>{result.needs === "weight" ? "Weigh one jar (needed for this food)" : "I know what one jar weighs"}</summary>
          <div className="mt-2 flex items-center gap-2">
            <input className="field" inputMode="decimal" aria-label="Weight of one jar" placeholder="weight of ONE jar" value={draft.weight} onChange={(e) => set({ weight: e.target.value.replace(/[^0-9.]/g, "") })} />
            <select className="field !w-24" aria-label="Weight unit" value={draft.weightUnit} onChange={(e) => set({ weightUnit: e.target.value as "oz" | "lb" })}>
              <option value="oz">oz</option>
              <option value="lb">lb</option>
            </select>
          </div>
        </details>
      ) : null}
      {result.needs === "per_jar_units" ? (
        <label className="grid gap-1 text-lg font-semibold">
          How many {item?.unit || "units"} is one jar worth?
          <input className="field" inputMode="decimal" value={draft.perJar} onChange={(e) => set({ perJar: e.target.value.replace(/[^0-9.]/g, "") })} placeholder={`e.g. 0.5 ${item?.unit || ""}`} />
        </label>
      ) : null}
      <div className={`jar-result ${result.ok ? "ok" : ""}`} role="status" aria-live="polite">
        {result.ok ? (
          <>
            <p className="jar-line"><b>{result.display}</b></p>
            {result.packs !== null ? (
              <p>
                Counts as <b>{result.packs}</b> pack{result.packs === 1 ? "" : "s"}{item ? ` of ${item.name}` : ""}
                {share !== null ? ` (${share}% of the year's plan)` : ""}.
              </p>
            ) : null}
            <p className="jar-how">{result.how}{result.note ? ` ${result.note}` : ""}</p>
          </>
        ) : (
          <>
            <p className="jar-line"><b>{result.jarText}</b></p>
            <p className="jar-how">{result.note || "Enter the amount to see what it counts as."}</p>
          </>
        )}
        {compact ? null : result.source && result.ok ? <p className="jar-src">Source: {result.source}</p> : null}
      </div>
    </div>
  );
}

/* ---------- Count jars button for one food item, with its saved jar entries ---------- */

export function JarButton({ itemKey, label }: { itemKey: string; label?: string }) {
  const { meta } = useLists();
  const { user, refresh } = useProgress();
  const find = useFoodIndex();
  const rows = useStockFeed();
  const item = find(itemKey);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<JarDraft>(newJarDraft());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const mine = rows.filter((r) => r.jar && r.matchedKey === `food:${item?.key}`);
  const uncounted = rows.filter((r) => r.jar && !r.jar.counted && r.name === item?.name);
  const all = [...mine, ...uncounted.filter((u) => !mine.includes(u))];
  if (!item) return null;

  const save = async () => {
    setBusy(true);
    setMsg("");
    try {
      const input = draftToInput(draft);
      if (!input.count) throw new Error("Enter how many jars.");
      if (editing) {
        const res = await fetch(`/api/households/${meta.id}/additions`, {
          method: "PATCH", credentials: "include", headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: editing, jar: input }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not save.");
        setMsg(body.message);
      } else {
        const form = new FormData();
        form.set("name", item.name);
        form.set("qty", String(input.count));
        form.set("category", "food");
        form.set("matchKey", `food:${item.key}`);
        form.set("jar", JSON.stringify({ ...input, foodId: input.foodId ?? resolveFood(item, item.name)?.id ?? null }));
        const res = await fetch(`/api/households/${meta.id}/additions`, { method: "POST", credentials: "include", body: form });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Could not save.");
        setMsg(body.message);
      }
      setEditing(null);
      setOpen(false);
      setDraft(newJarDraft());
      announceLogged();
      await refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: FeedRow) => {
    if (!window.confirm(`Remove ${row.jar?.result.display ?? row.name}? Its count comes back off your list.`)) return;
    await fetch(`/api/households/${meta.id}/additions?id=${row.id}`, { method: "DELETE", credentials: "include" });
    announceLogged();
    await refresh();
  };

  return (
    <div className="jar-block no-print" data-jar-item={item.key}>
      {all.length ? (
        <ul className="jar-entries" aria-label={`Jars of ${item.name}`}>
          {all.map((r) => (
            <li key={r.id}>
              <span><b>{r.jar!.result.display}</b>{!r.jar!.counted ? <em> · not counted yet</em> : null}<small> · {r.by}</small></span>
              <span className="jar-entry-actions">
                <button type="button" className="link-btn" onClick={() => { setEditing(r.id); setDraft(inputToDraft(r.jar!.input)); setOpen(true); setMsg(""); }}>Fix</button>
                <button type="button" className="link-btn" onClick={() => void remove(r)}>Remove</button>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {!open ? (
        <button type="button" className="print-btn alt jar-open" disabled={!user} onClick={() => { setOpen(true); setEditing(null); setDraft({ ...newJarDraft(), foodId: resolveFood(item, item.name)?.id ?? "" }); setMsg(""); }} aria-label={`Count jars of ${item.name}`}>
          {label ?? "Count jars"}
        </button>
      ) : (
        <div className="jar-panel">
          <p className="jar-title">{editing ? "Fix this jar entry" : `Jars of ${item.name}`}</p>
          <JarFields draft={draft} onChange={setDraft} item={item} typedName={item.name} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="print-btn" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : editing ? "Save changes" : "Add these jars"}</button>
            <button type="button" className="print-btn alt" onClick={() => { setOpen(false); setEditing(null); }}>Cancel</button>
          </div>
        </div>
      )}
      {msg ? <p className="mt-2 text-base font-semibold" role="status">{msg}</p> : null}
    </div>
  );
}

/* ---------- editor used inside the Just Added panel ---------- */

export function JarEditor({ row, onClose, onSaved }: { row: FeedRow; onClose: () => void; onSaved: () => Promise<void> }) {
  const { meta } = useLists();
  const find = useFoodIndex();
  const [draft, setDraft] = useState<JarDraft>(inputToDraft(row.jar!.input));
  const typed = useTypedItem(row.name);
  const item = (row.matchedKey ? find(row.matchedKey) : null) ?? typed;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async () => {
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/households/${meta.id}/additions`, {
        method: "PATCH", credentials: "include", headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: row.id, jar: draftToInput(draft) }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save.");
      await onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save."); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm(`Remove ${row.jar?.result.display ?? row.name}? Its count comes back off your list.`)) return;
    await fetch(`/api/households/${meta.id}/additions?id=${row.id}`, { method: "DELETE", credentials: "include" });
    await onSaved();
  };
  return (
    <li className="ja-row ja-edit">
      <p className="jar-title">{row.name}</p>
      <JarFields draft={draft} onChange={setDraft} item={item} typedName={row.name} />
      {error ? <p className="mt-2 font-semibold" role="alert">{error}</p> : null}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="print-btn" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</button>
        <button type="button" className="print-btn alt" onClick={onClose}>Cancel</button>
        <button type="button" className="print-btn alt" onClick={() => void remove()}>Remove</button>
      </div>
    </li>
  );
}

export const JAR_NOTE = JAR_DATA.how_it_works;


/* ---------- Mason jars, bands and lids on hand (Food Preservation) ---------- */

export function JarSupplies() {
  const { have } = useProgress();
  const { isHidden } = useHidden();
  const rows = useStockFeed();
  const inUse = new Map<number, number>();
  for (const r of rows) if (r.jar) inUse.set(r.jar.input.sizeFlOz, (inUse.get(r.jar.input.sizeFlOz) ?? 0) + r.jar.input.count);
  const items = supplies.items.filter((i) => !isHidden(`gear:${i.key}`));
  if (!items.length) return null;
  return (
    <section className="mt-8 paper-card p-5" id="jar-supplies" aria-labelledby="jar-supplies-title">
      <h3 id="jar-supplies-title" className="font-display text-2xl">{supplies.title}</h3>
      <p className="mt-2 text-lg leading-relaxed">{supplies.note}</p>
      <ul className="mt-4 space-y-4">
        {items.map((item) => {
          const size = JAR_SIZES.find((s) => s.id === (item as { size?: string }).size);
          const used = size ? inUse.get(size.fl_oz) ?? 0 : 0;
          const owned = have(`gear:${item.key}`);
          const single = (item as { single_use?: boolean }).single_use;
          return (
            <li key={item.key} className="border-t border-[var(--cream-d)] pt-3 first:border-t-0 first:pt-0">
              <div className="item-head">
                <span className="flex min-w-0 items-start gap-3"><Thumb name={item.name} list="jars" /><h4 className="min-w-0 text-xl font-semibold">{item.name}</h4></span>
                <span className="item-actions no-print">
                  <HideButton itemKey={`gear:${item.key}`} name={item.name} />
                  <NotForUsButton draft={{ productName: item.name, itemKey: `gear:${item.key}`, source: "list" }} />
                </span>
              </div>
              <p className="mt-1 text-base">
                {single ? <span className="flag-badge">Single-use for canning</span> : <span className="pend-badge">Reusable</span>}
                {(item as { notes?: string }).notes ? ` ${(item as { notes?: string }).notes}` : ""}
              </p>
              <QtyStepper itemKey={`gear:${item.key}`} label={item.name} unit={item.unit} />
              {size ? (
                <p className="mt-1 text-base text-[var(--ink-soft)]">
                  {used ? `${used} of your ${size.name} jars hold food (from your jar entries). ` : ""}
                  {owned > 0 && used ? `${Math.max(0, Math.round((owned - used) * 100) / 100)} empty.` : ""}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-[var(--ink-soft)]">{supplies.lid_source}</p>
    </section>
  );
}
