"use client";
import { QtyStepper } from "@/components/qty-stepper";

import { Progress } from "@/components/ui/progress";
import { useProgress } from "@/components/progress-provider";
import { money, percent, statusLabel } from "@/lib/format";
import Link from "next/link";
import { useLists } from "@/components/bundle";
import { useHashTarget } from "@/components/use-hash-target";
import { HideButton, RemovedSection, useHidden } from "@/components/hidden";
import { NotForUsButton } from "@/components/not-for-us";
import { Thumb } from "@/components/thumb";
import { listFromKey } from "@/lib/thumbs";
import { SignTitle } from "@/components/r4";
import { ExternalLink } from "@/components/external-link";

export function DogView() {
  useHashTarget(() => undefined);
  const { food, health, meta } = useLists();
  const { isHidden } = useHidden();
  const foodDog = food.categories.find((category) => /^(Dog|Pet)/i.test(category.category));
  const dogFoodItems = (foodDog?.items ?? []).filter((item) => !isHidden(`dogfood:${item.key}`));
  const dogHealthItems = (health.dog?.items ?? []).filter((item) => !isHidden(`doghealth:${item.key}`));
  if (!meta.hasDog && dogFoodItems.length === 0 && dogHealthItems.length === 0) {
    return (
      <div>
        <h1 className="font-display text-4xl">Pets</h1>
        <p className="mt-3 text-lg">
          <Link className="font-semibold underline" href={`/h/${meta.id}/profile`}>
            Add your pet in your profile.
          </Link>
        </p>
      </div>
    );
  }
  const anyHidden = dogFoodItems.length !== (foodDog?.items.length ?? 0) || dogHealthItems.length !== (health.dog?.items.length ?? 0);
  const foodTotal = anyHidden
    ? dogFoodItems.reduce((sum, item) => sum + Number(item.est_year_cost ?? 0), 0)
    : ((food.summary as { dog_food_total_separate?: number }).dog_food_total_separate ?? food.summary.dog_food_total);
  const healthTotal = anyHidden ? dogHealthItems.reduce((sum, item) => sum + Number(item.est_year_cost ?? 0), 0) : health.dog.total;
  return (
    <div>
      <SignTitle kicker={meta.pets} title="Pets" sub={`Known so far: ${String(meta.pets ?? "").replace(/\.+$/, "")}. ${String(meta.people ?? "").replace(/\.+$/, "")}.`} />
      <p className="mt-3 text-lg leading-relaxed">
        Pet food is {money(foodTotal)}. Pet health is {money(healthTotal)}, listed apart from the $50 people totals. EBT does not buy either.
      </p>
      {foodDog && "note" in foodDog && foodDog.note ? (
        <p className="mt-3 text-lg leading-relaxed">{foodDog.note}</p>
      ) : null}
      <h2 className="font-display mt-8 text-3xl">Food</h2>
      <ul className="mt-4 space-y-4">
        {dogFoodItems.map((item) => (
          <DogCard
            key={item.key}
            haveKey={`dogfood:${item.key}`}
            name={item.name}
            pack={item.pack}
            packs={item.packs_needed ?? 0}
            unit={item.unit}
            price={item.pack_price ?? null}
            year={item.est_year_cost ?? 0}
            status={item.price_status}
            codes={food.status_codes}
            store={item.best_store}
            url={item.url}
            shelf={item.shelf_life ?? ""}
            storage={item.storage ?? ""}
            notes={item.notes}
          />
        ))}
      </ul>
      <h2 className="font-display mt-8 text-3xl">Health · {money(healthTotal)}</h2>
      <p className="mt-2 text-lg leading-relaxed">{health.dog.note}</p>
      <ul className="mt-4 space-y-4">
        {dogHealthItems.map((item) => (
          <DogCard
            key={item.key}
            haveKey={`doghealth:${item.key}`}
            name={item.name}
            pack={item.pack}
            packs={item.packs_needed}
            unit={item.unit}
            price={item.pack_price}
            year={item.est_year_cost}
            status={item.price_status}
            codes={health.status_codes}
            store={item.best_store}
            url={item.url}
            shelf={item.shelf_life}
            storage={item.storage}
            notes={item.notes}
          />
        ))}
      </ul>
      <RemovedSection prefixes={["dogfood", "doghealth"]} />
    </div>
  );
}

function DogCard({
  haveKey,
  name,
  pack,
  packs,
  unit,
  price,
  year,
  status,
  codes,
  store,
  url,
  shelf,
  storage,
  notes,
}: {
  haveKey: string;
  name: string;
  pack: string;
  packs: number;
  unit: string;
  price: number | null;
  year: number;
  status: string;
  codes: Record<string, string>;
  store: string;
  url: string | null;
  shelf: string;
  storage: string;
  notes: string;
}) {
  const { have } = useProgress();
  const qty = have(haveKey);
  const label = statusLabel(status, codes);
  return (
    <li className="paper-card scroll-mt-28 p-4" id={`item-${haveKey.replace(":", "-")}`}>
      <div className="item-head">
        <span className="flex min-w-0 items-start gap-3"><Thumb name={name} list={listFromKey(haveKey)} /><h3 className="min-w-0 text-xl font-semibold">{name}</h3></span>
        <span className="item-actions no-print">
          <HideButton itemKey={haveKey} name={name} />
          <NotForUsButton draft={{ productName: name, itemKey: haveKey, store: store || null, url, source: "list" }} />
        </span>
      </div>
      <p className="mt-1 text-base leading-relaxed">{pack}</p>
      <p className="mt-2 text-lg font-semibold">
        {price === null ? "Price not listed" : money(price)} a pack · {money(year)} for the year
      </p>
      <p className="text-base" title={label.detail}>
        {label.short} · Not EBT · {store}
      </p>
      <div className="mt-3">
        <Progress value={percent(qty, packs)} />
        <p className="mt-1 text-base">
          {qty} of {packs} {unit}
        </p>
      </div>
      <QtyStepper itemKey={haveKey} label={name} unit={unit} target={packs} />
      <p className="mt-3 text-base leading-relaxed">{shelf}</p>
      <p className="mt-1 text-base leading-relaxed">{storage}</p>
      <p className="mt-1 text-base leading-relaxed">{notes}</p>
      {url ? (
        <ExternalLink
          className="mt-2 inline-flex min-h-11 items-center font-semibold text-[var(--campfire-deep)] underline"
          href={url}
        >
          Product page
        </ExternalLink>
      ) : null}
    </li>
  );
}
