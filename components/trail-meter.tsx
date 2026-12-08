"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { useHidden } from "@/components/hidden";
import { MeritBadge, TinPlate, trailPhrase } from "@/components/tin-signs";

type Section = { name: string; done: boolean };

function healthTarget(item: Record<string, unknown>): number {
  for (const key of ["year_qty_for_3", "year_qty", "year_qty_for_2"] as const) {
    if (key in item && item[key] != null) return Number(item[key]);
  }
  return 0;
}


export function useSectionProgress(): { sections: Section[]; done: number; total: number } {
  const { food, health } = useLists();
  const { have } = useProgress();
  const { isHidden } = useHidden();
  const sections = useMemo(() => {
    const list: Section[] = [];
    for (const category of food.categories) {
      const items = category.items.filter((item) => (item.packs_needed ?? 0) > 0 && !isHidden(`food:${item.key}`));
      if (!items.length) continue;
      list.push({
        name: category.category,
        done: items.every((item) => have(`food:${item.key}`) >= (item.packs_needed ?? 0)),
      });
    }
    const preservation = (
      food as {
        preservation?: { items?: Array<{ key: string; qty: number; already_listed?: boolean; merge_key?: string | null }> };
      }
    ).preservation;
    const presItems = (preservation?.items ?? []).filter((item) => !isHidden(`gear:${item.merge_key || item.key}`));
    if (presItems.length) {
      list.push({
        name: "Food Preservation",
        done: presItems.every((item) => have(`gear:${item.merge_key || item.key}`) >= (item.qty || 1)),
      });
    }
    for (const category of health.categories) {
      const items = category.items.filter((item) => {
        const qty = healthTarget(item);
        return qty > 0 && !isHidden(`health:${item.key}`);
      });
      if (!items.length) continue;
      list.push({
        name: category.category,
        done: items.every((item) => have(`health:${item.key}`) >= healthTarget(item)),
      });
    }
    return list;
  }, [food, health, have, isHidden]);
  const done = sections.filter((section) => section.done).length;
  return { sections, done, total: sections.length };
}

export function TrailMeter() {
  const { sections, done, total } = useSectionProgress();
  const [recent, setRecent] = useState<string[]>([]);
  const prev = useRef<Set<string>>(new Set());
  const ready = useRef(false);
  useEffect(() => {
    const now = new Set(sections.filter((section) => section.done).map((section) => section.name));
    if (ready.current) {
      const gained = [...now].filter((name) => !prev.current.has(name));
      if (gained.length) {
        setRecent(gained);
        const timer = window.setTimeout(() => setRecent([]), 5000);
        return () => window.clearTimeout(timer);
      }
    } else {
      ready.current = true;
    }
    prev.current = now;
    return undefined;
  }, [sections]);
  const percent = total ? Math.round((done / total) * 100) : 0;
  return (
    <div>
      <TinPlate tone="forest" uid="trail-meter" className="trail-meter mt-5">
        <p className="newsprint !text-[var(--mustard)]">Trail progress</p>
        <p className="font-display mt-1 text-2xl leading-snug">{trailPhrase(done, total)}</p>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/20" aria-hidden="true">
          <div className="trail-meter__fill h-full" style={{ width: `${percent}%` }} />
        </div>
        <p className="sr-only">
          {done} of {total} inventory sections are fully stocked.
        </p>
        {recent.length ? (
          <div className="celebrate-confetti tin-deco mt-2" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        ) : null}
        {recent.map((name) => (
          <MeritBadge key={name} label={name} />
        ))}
      </TinPlate>
    </div>
  );
}
