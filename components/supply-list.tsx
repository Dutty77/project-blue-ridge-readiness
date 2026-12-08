"use client";
import { QtyStepper } from "@/components/qty-stepper";

import { useProgress } from "@/components/progress-provider";
import { money, statusLabel } from "@/lib/format";
import { useLists } from "@/components/bundle";
import { Thumb } from "@/components/thumb";
import { listFromKey } from "@/lib/thumbs";
import { ExternalLink } from "@/components/external-link";

export function SupplyList() {
  const { food } = useLists();
  const { have } = useProgress();
  return (
    <section className="mt-8">
      <h2 className="font-display text-3xl">Packing gear · {money(food.summary.gear_total)}</h2>
      <p className="mt-2 text-lg leading-relaxed">
        These are the gear lines from the food file. The same pieces are bought on the health weeks,
        inside the $50 health budget. They are not EBT items.
      </p>
      <ul className="mt-4 space-y-4">
        {food.gear.map((item) => {
          const key = `gear:${item.key}`;
          const qty = have(key);
          const status = statusLabel(item.price_status, food.status_codes);
          return (
            <li key={item.key} className="paper-card p-4">
              <div className="flex items-start gap-3"><Thumb name={item.name} list="gear" /><h3 className="min-w-0 text-xl font-semibold">{item.name}</h3></div>
              <p className="mt-1 text-base leading-relaxed">{item.pack}</p>
              <p className="mt-2 text-lg font-semibold">
                {item.pack_price === null || item.pack_price === undefined
                  ? "Price not listed"
                  : money(item.pack_price)}{" "}
                · {money(item.est_cost)} for {item.qty} {item.unit}
              </p>
              <p className="text-base" title={status.detail}>
                {status.short} · {item.best_store}
              </p>
              <QtyStepper itemKey={key} label={item.name} unit={item.unit} target={item.qty} />
              <p className="mt-3 text-base leading-relaxed">{item.notes}</p>
              {item.url ? (
                <ExternalLink className="font-semibold text-[var(--campfire-deep)] underline" href={item.url}>
                  Product page
                </ExternalLink>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
