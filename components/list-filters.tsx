"use client";

import { useLists } from "@/components/bundle";
import { optionLabel, optionValue, type FilterState, type ListFilter } from "@/lib/question-schema";
import { TIER_HINT } from "@/lib/tier-labels";
import { CategoryFold } from "@/components/category-fold";
import type { CategoryKind, FoldGroup } from "@/lib/category-filter";
import { LocationControl } from "@/components/location-control";

export function ListFilters({
  value,
  onChange,
  foldCategories = false,
  foldKinds,
  foldGroups,
  foldStat,
}: {
  value: FilterState;
  onChange: (next: FilterState) => void;
  /** Show the category filter as folding groups (Option B) instead of the wall of buttons. */
  foldCategories?: boolean;
  /** Lists the page shows, so the folding groups only offer categories that can match. */
  foldKinds?: ReadonlyArray<CategoryKind>;
  /** Groups the page built itself (Week page: this week's lines). */
  foldGroups?: FoldGroup[];
  /** Progress per item when the page counts it its own way. */
  foldStat?: (key: string) => { need: number; have: number } | null;
}) {
  const { questions, spaceProfile } = useLists();
  const hasCpap = spaceProfile.hasCpap === true;
  return (
    <div className="no-print mt-4 space-y-3">
      <LocationControl compact />
      {questions.filters.map((filter) =>
        foldCategories && filter.id === "category" ? (
          <CategoryFold
            key={filter.id}
            value={value.category}
            onChange={(next) => onChange({ ...value, category: next })}
            kinds={foldKinds}
            groups={foldGroups}
            statFor={foldStat}
          />
        ) : (
        <FilterControl
          key={filter.id}
          filter={filter}
          value={value[filter.id]}
          hasCpap={hasCpap}
          onChange={(next) => onChange({ ...value, [filter.id]: next })}
        />
        ),
      )}
    </div>
  );
}

/** Shared category chips come from questions.json; only houses with a CPAP user should see that word. */
function filterOptionLabel(option: Parameters<typeof optionLabel>[0], hasCpap: boolean): string {
  const label = optionLabel(option);
  if (!hasCpap && label === "Medical, prescriptions and CPAP") return "Medical and prescriptions";
  return label;
}

function FilterControl({
  filter,
  value,
  onChange,
  hasCpap,
}: {
  filter: ListFilter;
  value: string | string[] | undefined;
  onChange: (next: string | string[]) => void;
  hasCpap: boolean;
}) {
  const options = filter.options ?? [];
  if (filter.type === "multiselect") {
    const picked = Array.isArray(value) ? value : [];
    return (
      <fieldset>
        <legend className="text-base font-semibold">{filter.label}</legend>
        {filter.id === "tier" ? <p className="mt-1 text-sm text-[var(--ink-soft)]">{TIER_HINT}</p> : null}
        <div className="mt-2 flex flex-wrap gap-2">
          {options.map((option) => {
            const id = optionValue(option);
            const on = picked.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange(on ? picked.filter((item) => item !== id) : [...picked, id])}
                className={`min-h-12 border-2 border-[var(--ink)] px-3 text-base font-semibold ${on ? "bg-[var(--ember)] text-[var(--cream)]" : "bg-[var(--card)]"}`}
              >
                {filterOptionLabel(option, hasCpap)}
              </button>
            );
          })}
        </div>
      </fieldset>
    );
  }
  const current = typeof value === "string" ? value : "";
  return (
    <label className="block text-base font-semibold">
      {filter.label}
      <select className="field mt-1" value={current} onChange={(event) => onChange(event.target.value)}>
        <option value="">All</option>
        {options.map((option) => (
          <option key={optionValue(option)} value={optionValue(option)}>
            {filterOptionLabel(option, hasCpap)}
          </option>
        ))}
      </select>
    </label>
  );
}
