"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { useHidden } from "@/components/hidden";
import { SignTitle } from "@/components/r4";
import { itemHref } from "@/components/use-hash-target";

type Entry = { key: string; name: string; extra: string; section: string };

function rows(file: unknown, prefix: string, label: string, sectionFilter?: (s: string) => boolean): Entry[] {
  const cats = (file as { categories?: Array<{ category: string; items?: Array<Record<string, unknown>> }> } | null)?.categories ?? [];
  return cats
    .filter((c) => !sectionFilter || sectionFilter(c.category))
    .flatMap((c) =>
      (c.items ?? []).map((i) => ({
        key: `${prefix}:${String(i.key)}`,
        name: String(i.name ?? ""),
        extra: [i.pick, i.clean_pick, i.pack].filter(Boolean).join(" "),
        section: `${label} · ${c.category}`,
      })),
    );
}

export function SearchView({ extra }: { extra: Entry[] }) {
  const { meta, food, health, gear } = useLists();
  const { isChecked, have } = useProgress();
  const [q, setQ] = useState("");
  useEffect(() => {
    setQ(new URLSearchParams(window.location.search).get("q") ?? "");
  }, []);
  const all = useMemo(() => {
    const list: Entry[] = [
      ...rows(food, "food", "Food", (s) => !s.startsWith("Dog")),
      ...rows(food, "dogfood", "Dog food", (s) => s.startsWith("Dog")),
      ...rows(health, "health", "Health & Medicine"),
      ...((health as { dog?: { items?: Array<Record<string, unknown>> } }).dog?.items ?? []).map((i) => ({
        key: `doghealth:${String(i.key)}`, name: String(i.name), extra: "", section: "Dog health",
      })),
      ...rows(gear, "gear", "Gear"),
      ...extra,
    ];
    const live = (gear as { livestock?: Record<string, unknown> } | null)?.livestock;
    if (live) {
      list.push(...rows(live.chickens, "livestock", "Chickens"), ...rows(live.bees, "livestock", "Bees"));
    }
    return list;
  }, [food, health, gear, extra]);
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const { isHidden } = useHidden();
  const results = words.length
    ? all.filter((e) => !isHidden(e.key)).filter((e) => {
        const hay = `${e.name} ${e.extra} ${e.section}`.toLowerCase();
        return words.every((w) => hay.includes(w));
      })
    : [];

  return (
    <div>
      <SignTitle kicker="Food · Health · Gear · Power · Animals" title="Search" />
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          window.history.replaceState(null, "", `?q=${encodeURIComponent(q)}`);
        }}
      >
        <label className="sr-only" htmlFor="q">Search every list</label>
        <input id="q" className="field !text-xl" autoFocus placeholder="Type a word, like rice, battery or bandage" value={q} onChange={(e) => setQ(e.target.value)} />
      </form>
      {words.length ? <p className="mt-3 text-lg">{results.length} found</p> : <p className="mt-3 text-lg">Search every list at once.</p>}
      <ul className="mt-4 grid gap-3">
        {results.slice(0, 120).map((r) => {
          const on = isChecked(r.key) || have(r.key) > 0;
          return (
            <li key={r.key + r.section}>
              <Link href={itemHref(meta.id, r.key)} className="paper-card flex min-h-14 flex-col p-3 no-underline">
                <span className="text-lg font-semibold text-[var(--char)]">{r.name}</span>
                <span className="newsprint">
                  {r.section}
                  {on ? " · have / bought" : ""}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
