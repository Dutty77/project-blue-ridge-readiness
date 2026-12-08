"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { BoughtButton, announceLogged, useBought } from "@/components/bought";
import { itemHref } from "@/components/use-hash-target";
import { JarEditor, type FeedRow } from "@/components/jar-kit";
import { MeatEditor } from "@/components/meat-kit";
import { ADD_CATEGORIES } from "@/lib/add-categories";
import { money } from "@/lib/format";

type Row = {
  id: string;
  by: string;
  name: string;
  qty: number;
  unit: string;
  category: string;
  status: "matched" | "added" | "needs_sorting";
  matchedKey: string | null;
  matchedName: string | null;
  hasPhoto: boolean;
  at: number;
  receiptId: string | null;
  price: number | null;
  store: string;
  flagged: boolean;
  source: string;
  jar?: FeedRow["jar"];
  meat?: FeedRow["meat"];
};
type Receipt = { id: string; by: string; store: string; date: string; status: "pending" | "done" | "unreadable"; note: string; imageCount: number; at: number };

const when = (ms: number) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
const catLabel = (value: string) => (ADD_CATEGORIES.find((c) => c.value === value)?.label ?? value).replace(" — sort it for me", "");

export function JustAdded({ limit = 8, title = "Just Added", kicker }: { limit?: number; title?: string; kicker?: string }) {
  const { meta } = useLists();
  const { user, refresh } = useProgress();
  const { open } = useBought();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [more, setMore] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [a, r] = await Promise.all([
      fetch(`/api/households/${meta.id}/additions`, { credentials: "include", cache: "no-store" }),
      fetch(`/api/households/${meta.id}/receipts`, { credentials: "include", cache: "no-store" }),
    ]);
    if (a.ok) setRows(((await a.json()) as { additions: Row[] }).additions);
    if (r.ok) setReceipts(((await r.json()) as { receipts: Receipt[] }).receipts);
  }, [meta.id]);

  useEffect(() => {
    if (!user) return;
    void load();
    const again = () => void load();
    window.addEventListener("drp:logged", again);
    return () => window.removeEventListener("drp:logged", again);
  }, [user, load]);

  const open_ = receipts.filter((r) => r.status !== "done");
  const flagged = (rows ?? []).filter((r) => r.flagged);
  const recent = (rows ?? []).filter((r) => !r.flagged);
  const shown = [...flagged, ...recent].slice(0, more ? 60 : limit);
  const total = flagged.length + recent.length;

  const dismiss = async (receipt: Receipt) => {
    await fetch(`/api/households/${meta.id}/receipts?id=${receipt.id}`, { method: "DELETE", credentials: "include" });
    await load();
  };

  return (
    <section className="just-added" id="just-added" aria-labelledby="just-added-title">
      {kicker ? <p className="eyebrow">{kicker}</p> : null}
      <h2 id="just-added-title" className="ja-title">{title}</h2>
      {rows && (total || open_.length) ? (
        <div className="ja-actions">
          <BoughtButton />
        </div>
      ) : null}
      {open_.length ? (
        <ul className="ja-receipts">
          {open_.map((receipt) => (
            <li key={receipt.id} className={`ja-receipt ${receipt.status}`}>
              {receipt.status === "unreadable" ? (
                <>
                  <p className="font-semibold">
                    <span className="flag-badge">Clearer photo please</span> Receipt{receipt.store ? ` from ${receipt.store}` : ""} sent {when(receipt.at)} by {receipt.by}
                  </p>
                  <p>{receipt.note || "Your assistant could not read this receipt. Please take the photos again, flat and in good light."}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="print-btn" onClick={() => open("receipt")}>Retake receipt</button>
                    <button type="button" className="print-btn alt" onClick={() => void dismiss(receipt)}>Dismiss</button>
                  </div>
                </>
              ) : (
                <p>
                  <span className="pend-badge">Adding soon</span> Receipt{receipt.store ? ` from ${receipt.store}` : ""} · {receipt.imageCount} photo{receipt.imageCount === 1 ? "" : "s"} · sent {when(receipt.at)} by {receipt.by}. Your assistant adds these within a couple of hours.
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {rows === null && user ? <p className="ja-empty text-lg">Loading…</p> : null}
      {rows && !total && !open_.length ? (
        <div className="ja-empty">
          <p className="text-lg">Nothing logged yet. Bought something? Scan the receipt and it shows up here.</p>
          <BoughtButton />
        </div>
      ) : null}
      {shown.length ? (
        <ul className="ja-list">
          {shown.map((row) =>
            editing === row.id && row.jar ? (
              <JarEditor key={row.id} row={row as unknown as FeedRow} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); announceLogged(); await Promise.all([load(), refresh()]); }} />
            ) : editing === row.id && row.meat ? (
              <MeatEditor key={row.id} row={row as unknown as FeedRow} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); announceLogged(); await Promise.all([load(), refresh()]); }} />
            ) : editing === row.id ? (
              <FixRow key={row.id} row={row} onClose={() => setEditing(null)} onSaved={async () => { setEditing(null); announceLogged(); await Promise.all([load(), refresh()]); }} />
            ) : (
              <li key={row.id} className={`ja-row ${row.flagged ? "flagged" : ""}`}>
                <button type="button" className="ja-tap" onClick={() => setEditing(row.id)} aria-label={`Fix ${row.name || "photo item"}`}>
                  <span className="ja-main">
                    <span className="ja-name">
                      {row.flagged ? <span className="flag-badge">Please confirm</span> : null}
                      {row.name || "Photo item, sorting soon"}
                    </span>
                    <span className="ja-meta">
                      <b>{row.jar ? row.jar.result.display : row.meat ? `${row.meat.result.creditLb} lb counted` : `${row.qty}${row.unit ? ` ${row.unit}` : ""}`}</b> · {row.matchedName ? `on ${row.matchedName}` : row.status === "needs_sorting" ? "to sort" : catLabel(row.category)}
                      {row.price != null ? ` · ${money(row.price)}` : ""}
                      {row.store ? ` · ${row.store}` : ""}
                    </span>
                    <span className="ja-who">
                      {row.receiptId || row.source === "receipt" ? "Receipt" : row.hasPhoto ? "Photo" : "Typed"} · {row.by || "Your assistant"} · {when(row.at)}
                    </span>
                  </span>
                  <span className="ja-fix">Fix</span>
                </button>
              </li>
            ),
          )}
        </ul>
      ) : null}
      {total > limit ? (
        <div className="ja-more">
          <button type="button" className="print-btn alt" onClick={() => setMore((v) => !v)}>
            {more ? "Show fewer" : `Show all ${Math.min(total, 60)}`}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function FixRow({ row, onClose, onSaved }: { row: Row; onClose: () => void; onSaved: () => Promise<void> }) {
  const { meta } = useLists();
  const [name, setName] = useState(row.name);
  const [qty, setQty] = useState(String(row.qty));
  const [category, setCategory] = useState(row.category || "unsure");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const save = async (confirmOnly = false) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/households/${meta.id}/additions`, {
        method: "PATCH",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(confirmOnly ? { id: row.id, confirm: true } : { id: row.id, name, qty: Number(qty), category, confirm: true }),
      });
      const body = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Could not save.");
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm(`Remove “${row.name || "photo item"}”? ${row.status === "matched" ? "Its count comes back off your list." : ""}`)) return;
    setBusy(true);
    await fetch(`/api/households/${meta.id}/additions?id=${row.id}`, { method: "DELETE", credentials: "include" });
    await onSaved();
  };

  return (
    <li className="ja-row editing">
      <div className="grid gap-3 p-4">
        {row.flagged ? <p className="font-semibold"><span className="flag-badge">Please confirm</span> This line on the receipt was hard to read. Fix it, or tap Looks right.</p> : null}
        <label className="grid gap-1 text-lg font-semibold">
          Name
          <input className="field" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="grid grid-cols-[7rem_1fr] gap-3">
          <label className="grid gap-1 text-lg font-semibold">
            How many
            <input className="field" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
          </label>
          <label className="grid gap-1 text-lg font-semibold">
            Kind of thing
            <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
              {ADD_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
        </div>
        {row.matchedKey ? (
          <p className="text-base">
            Counted on <Link className="font-semibold text-[var(--copper-d)] underline" href={itemHref(meta.id, row.matchedKey)}>{row.matchedName}</Link>. Changing the name or kind re-matches it.
          </p>
        ) : null}
        {error ? <p className="font-semibold text-[var(--copper-d)]" role="alert">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="print-btn" disabled={busy} onClick={() => void save()}>Save</button>
          {row.flagged ? <button type="button" className="print-btn sage" disabled={busy} onClick={() => void save(true)}>Looks right</button> : null}
          <button type="button" className="print-btn alt" disabled={busy} onClick={() => void remove()}>Remove</button>
          <button type="button" className="min-h-12 px-2 text-lg font-semibold underline" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </li>
  );
}
