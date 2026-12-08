"use client";

import { useMemo, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { useHidden } from "@/components/hidden";
import { buildFoldGroups, foldLabel, plural, restrictFoldGroups, type CategoryKind, type FoldGroup, type FoldTile } from "@/lib/category-filter";

type Stat = { need: number; have: number; items: number };
type Cat = { category?: string; items?: Array<Record<string, unknown>> };

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || 0);

/**
 * Option B "folding groups" category filter for the Inventory, Week and Gear pages.
 * Each major group is a header you tap to open. Inside are its category tiles, each with a % and a progress bar.
 * Food opens into its macro groups, then their subcategories. Only one group (and one macro group) is open at a time.
 * Tapping a tile filters the lists below. "All categories" clears the filter.
 */
export function CategoryFold({
  value,
  onChange,
  kinds,
  groups: groupsOverride,
  statFor,
}: {
  value: string | string[] | undefined;
  onChange: (next: string[]) => void;
  /** Which lists this page shows, e.g. ["gear"] on the Gear page. Groups with nothing from these lists are left out. */
  kinds?: ReadonlyArray<CategoryKind>;
  /** Groups built by the page itself, e.g. the Week page builds them from this week's lines. */
  groups?: FoldGroup[];
  /** Progress for one item ("<kind>:<key>"), when the page counts it differently, e.g. checked this week. */
  statFor?: (key: string) => { need: number; have: number } | null;
}) {
  const lists = useLists();
  const { have } = useProgress();
  const { isHidden } = useHidden();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [openMacro, setOpenMacro] = useState<string | null>(null);

  const builtGroups = useMemo(
    () =>
      restrictFoldGroups(buildFoldGroups(
        {
          food: lists.food as { categories?: Cat[] },
          health: lists.health as { categories?: Cat[] },
          gear: lists.gear as { categories?: Cat[] } | null,
        },
        isHidden,
      ), kinds),
    [lists.food, lists.health, lists.gear, isHidden, kinds],
  );
  const groups = groupsOverride ?? builtGroups;

  // Progress per item, the same way the category headers on this page count it: by cost, capped at the packs needed.
  const stats = useMemo(() => {
    const map = new Map<string, Stat>();
    const add = (kind: "food" | "health" | "gear", categories: Cat[] | undefined) => {
      for (const category of categories ?? []) {
        for (const item of category.items ?? []) {
          const key = `${kind}:${String(item.key ?? "")}`;
          if (!item.key || isHidden(key)) continue;
          let need = 0;
          let got = 0;
          if (kind === "food") {
            need = num(item.total_kcal);
            const packs = num(item.packs_needed);
            got = packs ? (need * Math.min(have(key), packs)) / packs : 0;
          } else if (kind === "health") {
            need = num(item.est_year_cost);
            const packs = num(item.year_qty_for_3) || num(item.year_qty) || num(item.year_qty_for_2);
            got = packs ? (need * Math.min(have(key), packs)) / packs : 0;
          } else {
            need = 1;
            got = have(key) > 0 ? 1 : 0;
          }
          map.set(key, { need, have: got, items: 1 });
        }
      }
    };
    add("food", (lists.food as { categories?: Cat[] }).categories);
    add("health", (lists.health as { categories?: Cat[] }).categories);
    add("gear", (lists.gear as { categories?: Cat[] } | null)?.categories);
    return map;
  }, [lists.food, lists.health, lists.gear, have, isHidden]);

  const statOf = (keys: string[]): Stat =>
    keys.reduce<Stat>(
      (acc, key) => {
        const custom = statFor ? statFor(key) : undefined;
        const s = custom === undefined ? stats.get(key) : custom ? { ...custom, items: 1 } : null;
        return s ? { need: acc.need + s.need, have: acc.have + s.have, items: acc.items + 1 } : acc;
      },
      { need: 0, have: 0, items: 0 },
    );
  const pctOf = (s: Stat) => (s.need > 0 ? Math.round((s.have / s.need) * 100) : null);

  const picked = Array.isArray(value) ? value : value ? [value] : [];
  const current = picked.find((v) => /^(grp|chip|macro|sub):/.test(v)) ?? null;
  const currentId = current ? current.split("|")[0] : null;
  const encode = (id: string, keys: string[]) => `${id}|${keys.join(",")}`;
  const pick = (id: string, keys: string[]) => onChange(currentId === id ? [] : [encode(id, keys)]);

  const Bar = ({ value: v }: { value: number | null }) => (
    <span className="mp-bar cf-bar" aria-hidden="true">
      <span style={{ width: `${v === null ? 0 : Math.max(0, Math.min(100, v))}%`, background: "var(--copper)" }} />
    </span>
  );
  const pctText = (v: number | null) => (v === null ? "" : `${v}%`);

  const Tile = ({ tile }: { tile: FoldTile }) => {
    const s = statOf(tile.keys);
    const on = currentId === tile.id;
    return (
      <button type="button" className="mp-tile" data-on={on} aria-pressed={on} onClick={() => pick(tile.id, tile.keys)}>
        <span className="mp-tile-name">{tile.label}</span>
        <span className="mp-tile-sub">
          {plural(s.items, "item", "items")}
          {pctOf(s) !== null ? ` · ${pctText(pctOf(s))}` : ""}
        </span>
        <Bar value={pctOf(s)} />
      </button>
    );
  };

  const toggleGroup = (id: string) => {
    setOpenGroup((g) => (g === id ? null : id));
    setOpenMacro(null);
  };

  return (
    <div className="cf no-print" data-category-fold>
      <div className="cf-head">
        <p className="text-base font-semibold">Category</p>
        <button type="button" className="cf-all" aria-pressed={!currentId} data-on={!currentId} onClick={() => onChange([])}>
          All categories
        </button>
      </div>
      {currentId ? (
        <p className="cf-showing" role="status">
          Showing: <b>{foldLabel(groups, currentId)}</b>
        </p>
      ) : null}
      {groups.map((group: FoldGroup) => {
        const open = openGroup === group.id;
        const s = statOf(group.keys);
        const innerCount = group.macros ? group.macros.length : group.tiles.filter((t) => t.id !== `grp:${group.id}`).length;
        const innerNoun = group.macros ? ["macro group", "macro groups"] : ["category", "categories"];
        return (
          <section key={group.id} className="mp-group" data-open={open}>
            <button type="button" className="mp-card" aria-expanded={open} onClick={() => toggleGroup(group.id)}>
              <span className="mp-card-text">
                <span className="mp-card-title">{group.label}</span>
                <span className="mp-card-sub">
                  {plural(innerCount, innerNoun[0], innerNoun[1])}
                  {pctOf(s) !== null ? ` · ${pctText(pctOf(s))}` : ""}
                </span>
                <Bar value={pctOf(s)} />
              </span>
              <span className="mp-toggle" aria-hidden="true">{open ? "−" : "+"}</span>
            </button>
            {open ? (
              <div className="mp-panel">
                {group.macros ? (
                  <>
                    <div className="cf-all-row">
                      <button
                        type="button"
                        className="mp-tile cf-all-group"
                        data-on={currentId === `grp:${group.id}`}
                        aria-pressed={currentId === `grp:${group.id}`}
                        onClick={() => pick(`grp:${group.id}`, group.keys)}
                      >
                        <span className="mp-tile-name">All food</span>
                        <span className="mp-tile-sub">
                          {plural(s.items, "item", "items")}
                          {pctOf(s) !== null ? ` · ${pctText(pctOf(s))}` : ""}
                        </span>
                        <Bar value={pctOf(s)} />
                      </button>
                    </div>
                    {group.macros.map((macro) => {
                      const mOpen = openMacro === macro.id;
                      const ms = statOf(macro.keys);
                      return (
                        <div key={macro.id} className="mp-sub-group" data-open={mOpen}>
                          <button type="button" className="mp-card mp-card-inner" aria-expanded={mOpen} onClick={() => setOpenMacro(mOpen ? null : macro.id)}>
                            <span className="mp-card-text">
                              <span className="mp-card-title mp-card-title-sm">{macro.label}</span>
                              <span className="mp-card-sub">
                                {plural(macro.tiles.length, "category", "categories")}
                                {pctOf(ms) !== null ? ` · ${pctText(pctOf(ms))}` : ""}
                              </span>
                              <Bar value={pctOf(ms)} />
                            </span>
                            <span className="mp-toggle" aria-hidden="true">{mOpen ? "−" : "+"}</span>
                          </button>
                          {mOpen ? (
                            <div className="mp-grid">
                              {macro.tiles.length > 1 ? (
                                <button
                                  type="button"
                                  className="mp-tile"
                                  data-on={currentId === macro.id}
                                  aria-pressed={currentId === macro.id}
                                  onClick={() => pick(macro.id, macro.keys)}
                                >
                                  <span className="mp-tile-name">All {macro.label.toLowerCase()}</span>
                                  <span className="mp-tile-sub">
                                    {plural(ms.items, "item", "items")}
                                    {pctOf(ms) !== null ? ` · ${pctText(pctOf(ms))}` : ""}
                                  </span>
                                  <Bar value={pctOf(ms)} />
                                </button>
                              ) : null}
                              {macro.tiles.map((tile) => (
                                <Tile key={tile.id} tile={tile} />
                              ))}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </>
                ) : (
                  <div className="mp-grid">
                    {group.tiles.map((tile) => (
                      <Tile key={tile.id} tile={tile} />
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
