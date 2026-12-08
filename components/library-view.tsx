"use client";

import { useState } from "react";
import { PrintButton } from "@/components/print-button";
import { SnapButton } from "@/components/snap-button";
import { useProgress } from "@/components/progress-provider";

type LibItem = {
  key: string;
  name: string;
  notes?: string;
  needsPower: boolean;
  group: string;
};

export function LibraryView({ library }: { library: Record<string, unknown> }) {
  const [power, setPower] = useState<"all" | "power" | "no_power">("all");
  const groups = sections(library);
  const title = String(library.title ?? "Library and family fun");

  return (
    <div>
      <div className="print-only">
        <p className="font-display text-4xl">Project Blue Ridge Readiness</p>
        <p>{title}</p>
      </div>
      <h1 className="font-display text-5xl">{title}</h1>
      <div className="no-print mt-3 flex flex-wrap gap-2">
        <PrintButton label="Print library" addedLink={false} />
        <button type="button" className={chip(power === "all")} onClick={() => setPower("all")}>
          All
        </button>
        <button type="button" className={chip(power === "power")} onClick={() => setPower("power")}>
          Needs power
        </button>
        <button type="button" className={chip(power === "no_power")} onClick={() => setPower("no_power")}>
          No power
        </button>
      </div>
      {groups.map((group) => {
        const items = group.items.filter((item) =>
          power === "all" ? true : power === "power" ? item.needsPower : !item.needsPower,
        );
        if (!items.length) return null;
        return (
          <section key={group.name} className="mt-8">
            <h2 className="font-display text-3xl">{group.name}</h2>
            <ul className="mt-3 space-y-3">
              {items.map((item) => (
                <LibraryRow key={item.key} item={item} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function LibraryRow({ item }: { item: LibItem }) {
  const { isChecked, toggle, checkedBy } = useProgress();
  const key = `library:${item.key}`;
  const on = isChecked(key);
  return (
    <li className={`sign-panel p-4 ${on ? "bg-[#f3ead0]" : ""}`}>
      <label className="flex items-start gap-4">
        <input type="checkbox" className="mt-1 size-8" checked={on} onChange={() => toggle(key)} />
        <span>
          <span className="block text-xl font-semibold">{item.name}</span>
          <span className="mt-1 block text-base">{item.needsPower ? "Needs power" : "No power"}</span>
          {item.notes ? <span className="mt-1 block text-base">{item.notes}</span> : null}
          {checkedBy(key) ? <span className="mt-1 block text-base">Checked by {checkedBy(key)}</span> : null}
        </span>
      </label>
      <div className="pl-12">
        <SnapButton itemKey={key} />
      </div>
    </li>
  );
}

function sections(library: Record<string, unknown>): Array<{ name: string; items: LibItem[] }> {
  const groups: Array<{ name: string; items: LibItem[] }> = [];
  const stages = arrayOf(library.stages ?? library.age_stages ?? library.by_age);
  for (const stage of stages) {
    const stageName = String(stage.stage ?? stage.age ?? stage.name ?? "Age stage");
    const subjects = arrayOf(stage.subjects ?? stage.categories);
    if (subjects.length === 0 && Array.isArray(stage.items)) {
      groups.push({ name: stageName, items: mapItems(stage.items, stageName) });
    }
    for (const subject of subjects) {
      const subjectName = String(subject.subject ?? subject.name ?? "Subject");
      groups.push({
        name: `${stageName} · ${subjectName}`,
        items: mapItems(subject.items, `${stageName}-${subjectName}`),
      });
    }
  }
  const entertainment = arrayOf(library.entertainment ?? library.entertainment_categories);
  for (const category of entertainment) {
    const name = String(category.category ?? category.name ?? "Entertainment");
    groups.push({ name, items: mapItems(category.items, name) });
  }
  return groups;
}

function arrayOf(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === "object") as Array<Record<string, unknown>>;
}

function mapItems(value: unknown, group: string): LibItem[] {
  return arrayOf(value).map((item, index) => {
    const scenario = String(item.scenario ?? item.power ?? "");
    const needsPower =
      item.needs_power === true || scenario === "power" || scenario === "needs_power";
    return {
      key: String(item.key ?? `${group}-${index}`),
      name: String(item.name ?? item.title ?? "Item"),
      notes: item.notes ? String(item.notes) : "",
      needsPower,
      group,
    };
  });
}

function chip(on: boolean): string {
  return `min-h-12 border-2 border-[var(--ink)] px-3 text-base font-semibold ${on ? "bg-[var(--ember)] text-[var(--cream)]" : "bg-[var(--card)]"}`;
}
