import { mapsDirectionsUrl, mapsQuery, mapsSearchUrl } from "@/lib/maps";

const linkClass =
  "inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline";

/** "Map" and "Directions" links for a store (or any address). No API key — public Google Maps URLs. */
export function MapsLinks({
  name,
  address,
  town,
  compact = false,
}: {
  name?: string | null;
  address?: string | null;
  town?: string | null;
  compact?: boolean;
}) {
  const query = mapsQuery(name, address, address ? undefined : town);
  if (!query) return null;
  const dest = mapsQuery(address || name, address ? undefined : town);
  return (
    <span className={compact ? "inline-flex flex-wrap items-center gap-x-3" : "mt-2 flex flex-wrap gap-3"}>
      <a className={linkClass} href={mapsSearchUrl(query)} target="_blank" rel="noopener noreferrer">
        Map
      </a>
      {dest ? (
        <a className={linkClass} href={mapsDirectionsUrl(dest)} target="_blank" rel="noopener noreferrer">
          Directions
        </a>
      ) : null}
    </span>
  );
}

/** Confirm the chosen town on Google Maps. */
export function ViewOnGoogleMaps({ query, label = "View on Google Maps" }: { query: string; label?: string }) {
  if (!query.trim()) return null;
  return (
    <a className={linkClass} href={mapsSearchUrl(query)} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}
