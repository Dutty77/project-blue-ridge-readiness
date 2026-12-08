"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useLists } from "@/components/bundle";
import { TierNote } from "@/components/premium-lock";
import { useProgress } from "@/components/progress-provider";
import { featureUnlocked } from "@/lib/pricing";
import { ViewOnGoogleMaps } from "@/components/maps-links";
import {
  formatPlace,
  locationsEqual,
  normalizeCity,
  normalizeState,
  normalizeZip,
  previewLocationChange,
  resolveLocation,
  toSavedLocation,
  type LocationInput,
  type SavedLocation,
} from "@/lib/location";
import { STATE_NAMES } from "@/lib/location-data";

type Mode = "idle" | "edit" | "confirm";

const STATES = Object.entries(STATE_NAMES).sort((a, b) => a[1].localeCompare(b[1]));

export function LocationControl({ compact = false }: { compact?: boolean }) {
  const { meta } = useLists();
  const { user } = useProgress();
  const router = useRouter();
  const [saved, setSaved] = useState<SavedLocation | null>(null);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [lookupNote, setLookupNote] = useState("");

  const current = useMemo(
    () => resolveLocation(meta.id, { ...answers, location: saved ?? answers.location }, meta.place),
    [meta.id, meta.place, answers, saved],
  );

  useEffect(() => {
    let cancel = false;
    fetch(`/api/households/${meta.id}/profile`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (cancel || !body) {
          if (!cancel) setReady(true);
          return;
        }
        const next = (body.answers ?? {}) as Record<string, unknown>;
        setAnswers(next);
        const loc = next.location && typeof next.location === "object" ? (next.location as SavedLocation) : null;
        setSaved(loc);
        setReady(true);
      })
      .catch(() => { if (!cancel) setReady(true); });
    return () => { cancel = true; };
  }, [meta.id]);

  function startEdit() {
    setCity(current.city);
    setState(current.state);
    setZip(current.zip);
    setMessage("");
    setLookupNote("");
    setMode("edit");
  }

  async function maybeLookup(next: LocationInput) {
    const z = normalizeZip(next.zip);
    const qs = z
      ? `zip=${encodeURIComponent(z)}`
      : `city=${encodeURIComponent(normalizeCity(next.city))}&state=${encodeURIComponent(normalizeState(next.state))}`;
    if (!z && !(next.city && next.state)) return;
    setLookupNote("Looking up…");
    try {
      const res = await fetch(`/api/location/lookup?${qs}`, { credentials: "include" });
      if (!res.ok) { setLookupNote(""); return; }
      const body = (await res.json()) as { found?: boolean; city?: string; state?: string; zip?: string };
      if (!body.found) {
        setLookupNote(z ? "We could not match that ZIP. You can still save it." : "");
        return;
      }
      if (body.city) setCity(body.city);
      if (body.state) setState(body.state);
      if (body.zip) setZip(body.zip);
      setLookupNote(`Matched ${formatPlace(body.city ?? "", body.state ?? "", body.zip)}.`);
    } catch {
      setLookupNote("");
    }
  }

  const draft: LocationInput = { city, state, zip };
  const preview = previewLocationChange(meta.id, { ...answers, location: saved ?? answers.location }, draft, meta.place);

  async function saveLocation(next: SavedLocation, okMessage: string) {
    setBusy(true);
    setMessage("Saving…");
    try {
      const res = await fetch(`/api/households/${meta.id}/profile`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ answers: { location: next }, merge: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage(body.error ?? "Could not save. Sign in to this household first.");
        return;
      }
      setSaved(next);
      setAnswers((cur) => ({ ...cur, location: next }));
      setMode("idle");
      if (body.queued) {
        setMessage("Saved on this phone. Your new location will be sent when you're back online.");
      } else {
        setMessage(okMessage);
        router.refresh();
      }
    } catch {
      setMessage("Could not save.");
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    if (!normalizeCity(city) && !normalizeZip(zip)) {
      setMessage("Enter a city and state, or a 5-digit ZIP.");
      return;
    }
    if (preview.samePlace) {
      setMessage("That's already your current location.");
      setMode("idle");
      return;
    }
    setMode("confirm");
    setMessage("");
  }

  function applyConfirm() {
    const previous: LocationInput = { city: current.city, state: current.state, zip: current.zip };
    void saveLocation(toSavedLocation(preview.to, previous), preview.to.knownArea
      ? `Location updated to ${preview.to.place}. Nearby stores now follow that area.`
      : `Location updated to ${preview.to.place}. Local stores for this town are being gathered.`);
  }

  function undo() {
    const prev = current.previous;
    if (!prev || !(prev.city || prev.state || prev.zip)) return;
    const back = previewLocationChange(meta.id, { location: prev }, prev, meta.place).to;
    const fromHere: LocationInput = { city: current.city, state: current.state, zip: current.zip };
    void saveLocation(toSavedLocation(back, fromHere), `Changed back to ${back.place}.`);
  }

  const mapsQuery = current.mapsQuery;
  const canUndo = Boolean(current.previous && !locationsEqual(current, current.previous));
  if (meta.id !== "demo" && !featureUnlocked(user?.tier, "household-filter")) {
    return <TierNote feature="household-filter" title="Location filters and Maps links" />;
  }

  return (
    <div className={`no-print ${compact ? "mt-3" : "mb-5"} paper-card p-4`} data-location-control={compact ? "compact" : "full"}>
      <p className={compact ? "text-base" : "text-lg"}>
        <span className="font-semibold">{compact ? "Location" : "Your location"}</span>
        {ready ? ` · ${current.place || meta.place}` : ""}
      </p>
      {current.storesPendingNote ? <p className="mt-1 text-base text-[var(--ink-soft)]">{current.storesPendingNote}</p> : null}
      <p className="mt-2 flex flex-wrap gap-3">
        <ViewOnGoogleMaps query={mapsQuery} />
        {mode === "idle" ? (
          <button type="button" className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" onClick={startEdit}>
            Change location
          </button>
        ) : (
          <button type="button" className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" onClick={() => { setMode("idle"); setMessage(""); }}>
            Cancel
          </button>
        )}
        {mode === "idle" && canUndo ? (
          <button type="button" className="inline-flex min-h-11 items-center font-semibold text-[var(--rust-deep)] underline" onClick={undo} disabled={busy}>
            Undo last change
          </button>
        ) : null}
      </p>

      {mode === "edit" || mode === "confirm" ? (
        <div className="mt-3 space-y-3">
          <p className="text-base">Enter a city and state, or a 5-digit ZIP. If we already have a list for your area (for example High Point, Wytheville, The Woodlands, or Lancaster), it will switch right away.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-base font-semibold">
              City or town
              <input className="field mt-1 w-full" value={city} onChange={(e) => { setCity(e.target.value); if (zip && zip === current.zip) setZip(""); }} autoComplete="address-level2" />
            </label>
            <label className="block text-base font-semibold">
              State
              <select className="field mt-1 w-full" value={state} onChange={(e) => { setState(e.target.value); if (zip && zip === current.zip) setZip(""); }}>
                <option value="">Select</option>
                {STATES.map(([code, name]) => (
                  <option key={code} value={code}>{name}</option>
                ))}
              </select>
            </label>
            <label className="block text-base font-semibold">
              ZIP
              <input
                className="field mt-1 w-full"
                inputMode="numeric"
                maxLength={5}
                value={zip}
                onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
                onBlur={() => void maybeLookup({ city, state, zip })}
                autoComplete="postal-code"
              />
            </label>
          </div>
          {lookupNote ? <p className="text-base text-[var(--ink-soft)]">{lookupNote}</p> : null}
          {mode === "edit" ? (
            <button type="button" className="print-btn" onClick={confirm} disabled={busy}>
              Preview changes
            </button>
          ) : null}
        </div>
      ) : null}

      {mode === "confirm" ? (
        <div className="mt-4 border-t-2 border-[var(--ink)] pt-3" data-location-confirm>
          <p className="text-lg font-semibold">Confirm this change?</p>
          <p className="mt-1 text-base">
            {preview.to.place || "The new town"}
            {preview.to.knownArea ? " — we already have a store list for this area." : " — a new area; local stores are being gathered."}
          </p>
          {preview.to.mapsQuery ? (
            <p className="mt-2">
              <ViewOnGoogleMaps query={preview.to.mapsQuery} label="View on Google Maps" />
              <span className="ml-2 text-base text-[var(--ink-soft)]">Check that this is the right place before you confirm.</span>
            </p>
          ) : null}
          <ul className="mt-2 list-disc pl-6 text-base">
            {preview.lines.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <div className="mt-3 flex flex-wrap gap-3">
            <button type="button" className="print-btn" onClick={applyConfirm} disabled={busy}>Confirm new location</button>
            <button type="button" className="inline-flex min-h-11 items-center font-semibold underline" onClick={() => setMode("edit")}>Go back</button>
          </div>
        </div>
      ) : null}

      {message ? <p className="mt-2 text-base" role="status">{message}</p> : null}
    </div>
  );
}
