"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useLists } from "@/components/bundle";
import { Icon } from "@/components/r4";
import { useProgress } from "@/components/progress-provider";
import { featureUnlocked } from "@/lib/pricing";
import { netServerSnapshot, netSnapshot, netSubscribe } from "@/lib/offline/net";

type Change = { sheet: string; row: number; key: string; item: string; field: "Have" | "Notes" | "Price"; from: string; to: string };
type NewRow = { sheet: string; row: number; name: string; qty: number; unit: string; category: string; note: string; price: number | null; store: string };
type RowError = { sheet: string; row: number; message: string };
type Plan = {
  rows: number;
  changes: Change[];
  additions: NewRow[];
  errors: RowError[];
  apply: { checks: Record<string, boolean>; have: Record<string, number>; notes: Array<{ key: string; note?: string; price?: number | null }>; additions: NewRow[] };
};

export function useOnline() {
  return useSyncExternalStore(netSubscribe, () => netSnapshot().online, () => netServerSnapshot().online);
}

export function SpreadsheetButton({ compact = false }: { compact?: boolean }) {
  const { meta } = useLists();
  const { user } = useProgress();
  const base = `/api/households/${meta.id}`;
  const [open, setOpen] = useState(false);
  const online = useOnline();
  if (meta.id !== "demo" && !featureUnlocked(user?.tier, "spreadsheet")) {
    return (
      <p className="no-print text-lg">
        Spreadsheet import and export are part of Plus. <Link href="/upgrade">See plans</Link>
      </p>
    );
  }
  return (
    <div className="no-print sheet-tools">
      <span className="inline-flex flex-wrap items-center gap-2">
        <a className="print-btn sage" href={`${base}/inventory.xlsx`} download aria-disabled={!online} onClick={(e) => { if (!online) { e.preventDefault(); alert("Downloading the spreadsheet needs a connection. Your lists still work offline, and Print binder works offline too."); } }}>
          <Icon name="sheet" className="h-6 w-6" /> Download inventory spreadsheet
        </a>
        {compact ? null : (
          <a className="csv-link inline-flex min-h-12 items-center px-1 text-lg font-bold text-[var(--copper-d)] underline" href={`${base}/inventory.csv?sheet=edit`} download>
            or .csv
          </a>
        )}
        <button type="button" className="print-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          <Icon name="sheet" className="h-6 w-6" /> {open ? "Close upload" : "Upload a changed spreadsheet"}
        </button>
        {compact ? null : (
          <Link href={`/h/${meta.id}/binder`} className="inline-flex min-h-12 items-center px-1 text-lg font-bold text-[var(--copper-d)] underline">
            Print binder
          </Link>
        )}
      </span>
      {open ? <SpreadsheetUpload onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

export function SpreadsheetUpload({ onClose }: { onClose?: () => void }) {
  const { meta } = useLists();
  const { setMany } = useProgress();
  const online = useOnline();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<Plan | null>(null);
  const [done, setDone] = useState("");
  const [name, setName] = useState("");

  async function read(f: File) {
    setBusy(true); setError(""); setPlan(null); setDone(""); setName(f.name);
    try {
      const form = new FormData();
      form.set("file", f, f.name);
      const res = await fetch(`/api/households/${meta.id}/inventory-upload`, { method: "POST", credentials: "include", body: form });
      const body = await res.json().catch(() => ({ error: "That file couldn't be read." }));
      if (!res.ok) throw new Error(body.error ?? "That file couldn't be read.");
      setPlan(body as Plan);
    } catch (e) {
      setError(e instanceof Error && e.message !== "Failed to fetch" ? e.message : "Reading a spreadsheet needs a connection. Try again when you're back online.");
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!plan) return;
    setBusy(true); setError("");
    const problems: string[] = [];
    try {
      const { checks, have, notes, additions } = plan.apply;
      if (Object.keys(checks).length || Object.keys(have).length) setMany({ checks, have });
      if (notes.length) {
        const res = await fetch(`/api/households/${meta.id}/notes`, { method: "PUT", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ items: notes }) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) problems.push(body.error ?? "Notes didn't save.");
        else if (Array.isArray(body.errors)) problems.push(...body.errors);
      }
      for (const a of additions) {
        const form = new FormData();
        form.set("name", a.name);
        form.set("qty", String(a.qty));
        form.set("unit", a.unit);
        form.set("category", a.category);
        form.set("note", a.note);
        if (a.price != null) form.set("price", String(a.price));
        form.set("store", a.store);
        const res = await fetch(`/api/households/${meta.id}/additions`, { method: "POST", credentials: "include", body: form });
        if (!res.ok) problems.push(`“${a.name}”: ${(await res.json().catch(() => ({}))).error ?? "didn't save"}`);
      }
      const total = plan.changes.length + plan.additions.length;
      window.dispatchEvent(new Event("drp:logged"));
      window.dispatchEvent(new Event("drp:notes"));
      setDone(problems.length ? `Saved, with ${problems.length} problem${problems.length === 1 ? "" : "s"}: ${problems.join(" ")}` : `Saved ${total} change${total === 1 ? "" : "s"}.${online ? "" : " They're on this phone and will sync when you're back online."}`);
      setPlan(null);
      if (file.current) file.current.value = "";
    } finally {
      setBusy(false);
    }
  }

  const total = plan ? plan.changes.length + plan.additions.length : 0;
  const preview = plan ? summaryLine(plan) : "";
  return (
    <section className="paper-card sheet-upload mt-3 p-4" aria-label="Upload a changed spreadsheet">
      <h3 className="font-display text-2xl">Upload a changed spreadsheet</h3>
      <p className="mt-1 text-lg">Change the Have, Notes or Price columns (or add rows at the bottom), save as .xlsx or .csv, then pick the file. You&apos;ll see every change before anything is saved.</p>
      <label className="print-btn sage mt-3 inline-flex cursor-pointer">
        <Icon name="sheet" className="h-6 w-6" /> {busy && !plan ? "Reading…" : "Choose spreadsheet"}
        <input ref={file} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); }} />
      </label>
      {name && !plan && !done && !error && busy ? <p className="mt-2 text-lg">Reading {name}…</p> : null}
      {error ? <p className="mt-3 text-lg font-bold text-[var(--copper-d)]" role="alert">{error}</p> : null}
      {done ? <p className="mt-3 text-lg font-bold text-[var(--forest,#22352a)]" role="status">{done}</p> : null}
      {plan ? (
        <div className="mt-4">
          <p className="sheet-summary text-xl font-bold">{preview}</p>
          {plan.changes.length ? (
            <ul className="sheet-diff mt-2">
              {plan.changes.map((c, i) => (
                <li key={`${c.key}-${c.field}-${i}`}>
                  <b>{c.item}</b>: {c.field === "Have" ? "" : `${c.field.toLowerCase()} `}<span className="from">{c.from}</span> → <span className="to">{c.to}</span>
                  <small> · {c.sheet}, row {c.row}</small>
                </li>
              ))}
            </ul>
          ) : null}
          {plan.additions.length ? (
            <>
              <p className="mt-3 text-lg font-bold">New items (added to My Additions):</p>
              <ul className="sheet-diff">
                {plan.additions.map((a, i) => (
                  <li key={`add-${i}`}><b>{a.name}</b>: {a.qty}{a.unit ? ` ${a.unit}` : ""}{a.price != null ? ` · $${a.price.toFixed(2)}` : ""}<small> · {a.sheet}, row {a.row}</small></li>
                ))}
              </ul>
            </>
          ) : null}
          {plan.errors.length ? (
            <>
              <p className="mt-3 text-lg font-bold text-[var(--copper-d)]">{plan.errors.length} row{plan.errors.length === 1 ? "" : "s"} can&apos;t be used (they&apos;ll be skipped):</p>
              <ul className="sheet-errors">
                {plan.errors.map((e, i) => <li key={`err-${i}`}>{e.sheet}, row {e.row}: {e.message}</li>)}
              </ul>
            </>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-3">
            {total ? (
              <button type="button" className="print-btn sage" disabled={busy} onClick={() => void apply()}>
                {busy ? "Saving…" : `Save ${total} change${total === 1 ? "" : "s"}`}
              </button>
            ) : null}
            <button type="button" className="print-btn" disabled={busy} onClick={() => { setPlan(null); if (file.current) file.current.value = ""; onClose?.(); }}>Cancel</button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function summaryLine(plan: Plan): string {
  const total = plan.changes.length + plan.additions.length;
  if (!total) return plan.errors.length ? "No changes to save." : "No changes found. The spreadsheet matches the app.";
  const first = plan.changes.slice(0, 3).map((c) => `${c.item.split(",")[0].split(" (")[0]}${c.field === "Have" ? "" : ` ${c.field.toLowerCase()}`} ${c.from} to ${c.to}`);
  const more = total - first.length;
  return `${total} change${total === 1 ? "" : "s"}${first.length ? `: ${first.join("; ")}` : ""}${more > 0 ? `${first.length ? "; " : ": "}and ${more} more` : ""}`;
}
