"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { Badge, SignTitle, Tape } from "@/components/r4";
import { itemHref } from "@/components/use-hash-target";
import { BoughtChoices } from "@/components/bought";
import { JustAdded } from "@/components/just-added";
import { ADD_CATEGORIES } from "@/lib/add-categories";

export type AdditionRow = {
  id: string;
  by: string;
  name: string;
  qty: number;
  unit: string;
  jar?: { result: { display: string }; counted: boolean } | null;
  meat?: { result: { label: string; creditLb: number }; counted: boolean } | null;
  category: string;
  note: string;
  status: "matched" | "added" | "needs_sorting";
  matchedKey: string | null;
  matchedName: string | null;
  sortNote: string;
  hasPhoto: boolean;
  at: number;
};

export function useAdditions() {
  const { meta } = useLists();
  const { user } = useProgress();
  const [rows, setRows] = useState<AdditionRow[] | null>(null);
  const load = useCallback(async () => {
    const response = await fetch(`/api/households/${meta.id}/additions`, { credentials: "include", cache: "no-store" });
    if (response.ok) setRows(((await response.json()) as { additions: AdditionRow[] }).additions);
  }, [meta.id]);
  useEffect(() => {
    if (user) void load();
  }, [user, load]);
  return { rows, load };
}

export function AddView() {
  const { meta } = useLists();
  const { refresh } = useProgress();
  const { rows, load } = useAdditions();

  useEffect(() => {
    const again = () => void load();
    window.addEventListener("drp:logged", again);
    return () => window.removeEventListener("drp:logged", again);
  }, [load]);

  const remove = async (row: AdditionRow) => {
    if (!window.confirm(`Remove “${row.name || "photo item"}”? ${row.status === "matched" ? "Its count comes back off your list." : ""}`)) return;
    await fetch(`/api/households/${meta.id}/additions?id=${row.id}`, { method: "DELETE", credentials: "include" });
    await Promise.all([load(), refresh()]);
  };

  const mine = (rows ?? []).filter((r) => r.status !== "matched");

  return (
    <div>
      <SignTitle
        kicker="Bought something? Found something in the pantry?"
        title="I Bought Stuff"
        sub="The easiest way is a photo of the receipt: your assistant reads it and adds every item to the right list. No receipt? Snap the item or type it."
      />
      <div className="paper-card relative p-5">
        <BoughtChoices inline />
      </div>

      <div className="paper-card mt-10 p-5">
        <JustAdded limit={12} />
      </div>

      <section className="mt-10" id="my-additions">
        <SignTitle as="h2" slab kicker="Things that are not on the lists" title="My Additions" />
        <p className="no-print mb-3">
          <Link className="font-semibold text-[var(--rust-deep)] underline" href={`/h/${meta.id}/added-print`}>
            Print the Added items page
          </Link>{" "}
          (with blank lines to write in).
        </p>
        {rows === null ? <p className="text-lg">Loading…</p> : null}
        {rows && !mine.length ? <p className="text-lg">Nothing here yet.</p> : null}
        <ul className="grid gap-4 sm:grid-cols-2">
          {mine.map((row) => (
            <AdditionCard key={row.id} row={row} onRemove={() => void remove(row)} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function AdditionCard({ row, onRemove }: { row: AdditionRow; onRemove: () => void }) {
  const { meta } = useLists();
  return (
    <li className="paper-card relative flex gap-3 p-4">
      {row.status === "needs_sorting" ? <Badge kind="banner" big="TO SORT" color="sage" className="cb-tag" /> : <Tape at="tl" tone="sage" />}
      {row.hasPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/households/${meta.id}/additions/${row.id}/photo`} alt="" className="h-20 w-20 shrink-0 rounded-[3px] border-2 border-[var(--char)] object-cover" loading="lazy" />
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-xl font-semibold">{row.name || "Photo item — sorting tonight"}</p>
        <p className="newsprint">
          {row.jar ? row.jar.result.display : row.meat ? `${row.meat.result.creditLb} lb counted` : `${row.qty} ${row.unit}`} · {ADD_CATEGORIES.find((c) => c.value === row.category)?.label ?? row.category}
        </p>
        {row.matchedKey ? (
          <p className="text-base">
            Counted on{" "}
            <Link className="font-semibold text-[var(--rust-deep)] underline" href={itemHref(meta.id, row.matchedKey)}>
              {row.matchedName}
            </Link>
          </p>
        ) : null}
        {row.note ? <p className="text-base">{row.note}</p> : null}
        {row.sortNote ? <p className="text-base text-[var(--ink-soft)]">{row.sortNote}</p> : null}
        <p className="text-sm text-[var(--ink-soft)]">
          {row.by} · {new Date(row.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </p>
        <button type="button" className="mt-1 min-h-11 text-base font-semibold underline" onClick={onRemove}>
          Remove
        </button>
      </div>
    </li>
  );
}
