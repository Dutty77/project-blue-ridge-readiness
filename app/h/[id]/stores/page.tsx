import { Guide } from "@/components/guide";
import { LocationControl } from "@/components/location-control";
import { MapsLinks } from "@/components/maps-links";
import { loadHouseholdBundle } from "@/lib/households";
import { householdLocation } from "@/lib/location-server";
import { storesFor } from "@/lib/stores-file";
import { notFound } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bundle = await loadHouseholdBundle(id);
  if (!bundle) notFound();
  const loc = await householdLocation(id);
  const area = storesFor(id, loc);
  const stores = area?.stores ?? [];
  return (
    <>
      <h1 className="font-display text-5xl">Stores and deals</h1>
      <p className="mt-2 text-lg">{bundle.meta.place}</p>
      <div className="mt-4">
        <LocationControl />
      </div>
      {area?.pendingNote ? <p className="mt-4 text-lg">{area.pendingNote}</p> : null}
      {stores.length ? (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {stores.map((s) => {
            const mins = s.drive_min ?? s.drive_minutes;
            return (
              <li key={`${s.name}-${s.address ?? s.town}`} className="paper-card p-4">
                <p className="text-xl font-semibold">{s.name}{s.store_number ? ` #${s.store_number}` : ""}</p>
                <p className="newsprint">
                  {s.kind} · {s.town}
                  {mins ? ` · about ${mins} min` : ""}
                  {s.miles ? ` · ${s.miles} mi` : ""}
                </p>
                {s.address ? <p className="mt-1 text-base">{s.address}</p> : null}
                {s.note ? <p className="mt-1 text-base text-[var(--ink-soft)]">{s.note}</p> : null}
                <p className="mt-2 flex flex-wrap gap-3">
                  {s.weekly_ad_url ? (
                    <a className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={s.weekly_ad_url} target="_blank" rel="noopener noreferrer">
                      Weekly ad{s.ad_day ? ` (new ${s.ad_day})` : ""}
                    </a>
                  ) : null}
                  {s.site_url && s.site_url !== s.weekly_ad_url ? (
                    <a className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={s.site_url} target="_blank" rel="noopener noreferrer">
                      Store page
                    </a>
                  ) : null}
                  <MapsLinks name={s.name} address={s.address} town={s.town} />
                </p>
              </li>
            );
          })}
        </ul>
      ) : null}
      {area?.online?.length ? (
        <p className="mt-4 flex flex-wrap gap-3 text-base">
          <span className="font-semibold">Shop online:</span>
          {area.online.map((o) => (
            <a key={o.name} className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" href={o.url} target="_blank" rel="noopener noreferrer">{o.name}</a>
          ))}
        </p>
      ) : null}
      <div className="mt-8">
        <Guide source={bundle.stores} />
      </div>
    </>
  );
}
