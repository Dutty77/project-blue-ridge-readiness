"use client";

import { useProgress } from "@/components/progress-provider";

/**
 * Big − / + buttons for "how many do we have".
 * mode "have": the key itself holds the count (food, health, pets).
 * mode "check": a checklist item (gear, power, chickens). The count lives on `${key}:n`
 *   and the item is checked off while the count is 1 or more.
 */
export function QtyStepper({
  itemKey,
  label,
  mode = "have",
  unit,
  target,
  editable = true,
}: {
  itemKey: string;
  label: string;
  mode?: "have" | "check";
  unit?: string;
  target?: number | null;
  editable?: boolean;
}) {
  const { have, setHave, setMany, isChecked, user } = useProgress();
  const countKey = mode === "check" ? `${itemKey}:n` : itemKey;
  const raw = have(countKey);
  const checked = mode === "check" ? isChecked(itemKey) : false;
  const qty = mode === "check" && checked ? Math.max(1, raw) : raw;

  const set = (next: number) => {
    const value = Math.max(0, Math.round(next * 100) / 100);
    if (mode === "check") setMany({ have: { [countKey]: value }, checks: { [itemKey]: value >= 1 } });
    else setHave(countKey, value);
  };

  return (
    <div className="stepper no-print" role="group" aria-label={`How many ${label}`}>
      <button type="button" className="step minus" onClick={() => set(qty - 1)} disabled={!user || qty <= 0} aria-label={`One less ${label}`}>
        −
      </button>
      {editable ? (
        <input
          className="step-n"
          inputMode="decimal"
          aria-label={`How many ${label}`}
          value={String(qty)}
          onChange={(event) => {
            const n = Number(event.target.value);
            if (Number.isFinite(n)) set(n);
          }}
        />
      ) : (
        <span className="step-n" aria-live="polite">{qty}</span>
      )}
      <button type="button" className="step plus" onClick={() => set(qty + 1)} disabled={!user} aria-label={`One more ${label}`}>
        +
      </button>
      <span className="step-l">
        {target ? `of ${target}${unit ? ` ${unit}` : ""}` : unit ? unit : "have"}
      </span>
    </div>
  );
}
