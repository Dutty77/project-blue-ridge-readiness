"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { useProgress } from "@/components/progress-provider";
import { money, statusLabel } from "@/lib/format";
import { SnapButton } from "@/components/snap-button";
import { QtyStepper } from "@/components/qty-stepper";
import { HideButton, baseKey, useHidden } from "@/components/hidden";
import { NotForUsButton } from "@/components/not-for-us";
import { Thumb } from "@/components/thumb";
import { listFromKey } from "@/lib/thumbs";
import { JarButton } from "@/components/jar-kit";
import { ExternalLink } from "@/components/external-link";

export type WeekLine = {
  key: string;
  item: string;
  packs: number;
  pack?: string;
  quantity?: number;
  unit?: string;
  cost: number;
  store: string;
  url: string | null;
  status: string;
  ebt_eligible?: boolean;
  rotate?: boolean;
  note?: string;
};

export function ShopRow({
  checkKey,
  line,
  codes,
}: {
  checkKey: string;
  line: WeekLine;
  codes: Record<string, string>;
}) {
  const { isChecked, toggle, checkedBy } = useProgress();
  const { isHidden } = useHidden();
  const on = isChecked(checkKey);
  if (isHidden(baseKey(checkKey))) return null;
  const by = checkedBy(checkKey);
  const status = statusLabel(line.status, codes);
  return (
    <li
      className={`sign-panel p-4 ${on ? "bg-[#f8efc8]" : ""}`}
    >
      <div className="row-actions">
        <span className="item-actions no-print">
          <HideButton itemKey={checkKey} name={line.item} />
          <NotForUsButton draft={{ productName: line.item, itemKey: checkKey, store: line.store || null, url: line.url, source: "list" }} />
        </span>
      </div>
      <label className="flex items-start gap-4">
        <Checkbox
          checked={on}
          onCheckedChange={() => toggle(checkKey)}
          className="mt-1 size-8 shrink-0"
          aria-label={`Bought: ${line.item}`}
        />
        <Thumb name={line.item} list={listFromKey(checkKey)} />
        <span className="min-w-0 flex-1">
          <span className="block text-xl leading-snug font-semibold">{line.item}</span>
          <span className="mt-1 block text-base leading-snug text-[var(--ink-soft)]">
            {line.pack ? `${line.packs} × ${line.pack}` : line.packs ? `${line.packs} packs` : ""}
            {line.quantity ? ` · ${line.quantity} ${line.unit ?? ""}` : ""}
          </span>
          {by ? <span className="mt-1 block text-base">Checked by {by}</span> : null}
        </span>
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2 pl-12 text-base">
        <span className="text-lg font-semibold">{line.status === "not_priced" ? "Not priced yet" : money(line.cost)}</span>
        {typeof line.ebt_eligible === "boolean" ? <Pill>{line.ebt_eligible ? "EBT" : "Not EBT"}</Pill> : null}
        <Pill title={status.detail}>{status.short}</Pill>
        {line.rotate ? <Pill>Rotate</Pill> : null}
        <span className="basis-full text-[var(--ink-soft)] sm:basis-auto">{line.store}</span>
        {line.note ? (
          <span className="basis-full text-[var(--ink-soft)]">{line.note}</span>
        ) : null}
        {line.url ? (
          <ExternalLink
            className="inline-flex min-h-11 items-center font-semibold text-[var(--campfire-deep)] underline"
            href={line.url}
          >
            Product page
          </ExternalLink>
        ) : null}
      </div>
      <div className="pl-12">
        <QtyStepper itemKey={baseKey(checkKey)} mode={/^(food|health|dogfood|doghealth):/.test(baseKey(checkKey)) ? "have" : "check"} label={line.item} unit="on the shelf" />
      </div>
      {/^food:/.test(baseKey(checkKey)) ? <div className="pl-12"><JarButton itemKey={baseKey(checkKey)} label="Count jars of this" /></div> : null}
      <SnapButton itemKey={line.key} />
    </li>
  );
}

function Pill({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className="rounded-full bg-[var(--secondary)] px-3 py-1 text-sm font-semibold">
      {children}
    </span>
  );
}
