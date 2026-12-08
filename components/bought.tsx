"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { Icon } from "@/components/r4";
import { itemHref } from "@/components/use-hash-target";
import { compressPhoto } from "@/lib/compress-photo";
import { PHOTO_MAX_BYTES } from "@/lib/photo-size";
import { ADD_CATEGORIES } from "@/lib/add-categories";
import { JarFields, draftToInput, newJarDraft, useTypedItem, type JarDraft } from "@/components/jar-kit";
import { MeatForm } from "@/components/meat-kit";

export type BoughtMode = "receipt" | "snap" | "type" | "meat";
type Ctx = { open: (mode?: BoughtMode | null) => void };
const BoughtContext = createContext<Ctx>({ open: () => undefined });

/** Tell every "Just added" panel and count on the page to reload. */
export function announceLogged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event("drp:logged"));
}

export function useBought() {
  return useContext(BoughtContext);
}

export function BoughtProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ open: boolean; mode: BoughtMode | null }>({ open: false, mode: null });
  const open = useCallback((mode: BoughtMode | null = null) => setState({ open: true, mode }), []);
  const close = useCallback(() => setState({ open: false, mode: null }), []);
  return (
    <BoughtContext.Provider value={{ open }}>
      {children}
      {state.open ? <BoughtSheet initial={state.mode} onClose={close} /> : null}
    </BoughtContext.Provider>
  );
}

export function BoughtButton({ className = "", label = "I bought stuff" }: { className?: string; label?: string }) {
  const { open } = useBought();
  return (
    <button type="button" className={`print-btn bought-btn ${className}`} onClick={() => open()}>
      <Icon name="receipt" className="h-7 w-7" /> {label}
    </button>
  );
}

function BoughtSheet({ initial, onClose }: { initial: BoughtMode | null; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
  return (
    <div className="sheet-backdrop no-print" onClick={onClose}>
      <div
        ref={panel}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bought-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <button type="button" className="sheet-x" onClick={onClose} aria-label="Close">
          ×
        </button>
        <BoughtChoices initial={initial} onDone={onClose} />
      </div>
    </div>
  );
}

/** The three ways to log a purchase. Used in the sheet and inline on the I bought page. */
export function BoughtChoices({ initial = null, onDone, inline = false }: { initial?: BoughtMode | null; onDone?: () => void; inline?: boolean }) {
  const [mode, setMode] = useState<BoughtMode | null>(initial);
  return (
    <div className={inline ? "bought-inline" : ""}>
      <p className="eyebrow !text-left">Log a purchase</p>
      <h2 id="bought-title" className="sheet-title">
        {mode === "receipt" ? "Scan a receipt" : mode === "snap" ? "Snap an item" : mode === "type" ? "Type it in" : mode === "meat" ? "Meat & game" : "I bought stuff"}
      </h2>
      {mode ? (
        <button type="button" className="sheet-back" onClick={() => setMode(null)}>
          ← All choices
        </button>
      ) : (
        <div className="choice-list">
          <button type="button" className="choice primary" onClick={() => setMode("receipt")}>
            <Icon name="receipt" className="h-9 w-9" />
            <span>
              <b>Scan receipt</b>
              <small>The best way: take photos of the whole receipt, and your assistant adds every item.</small>
            </span>
          </button>
          <button type="button" className="choice" onClick={() => setMode("snap")}>
            <Icon name="camera" className="h-9 w-9" />
            <span>
              <b>Snap item</b>
              <small>No receipt? Take a photo of the thing itself.</small>
            </span>
          </button>
          <button type="button" className="choice" onClick={() => setMode("type")}>
            <Icon name="type" className="h-9 w-9" />
            <span>
              <b>Type it</b>
              <small>Type the name and how many. Jars work too.</small>
            </span>
          </button>
          <button type="button" className="choice" onClick={() => setMode("meat")}>
            <Icon name="type" className="h-9 w-9" />
            <span>
              <b>Meat &amp; game</b>
              <small>Bought meat in bulk, or shot a deer or hog? Log it here.</small>
            </span>
          </button>
        </div>
      )}
      {mode === "receipt" ? <ReceiptForm onDone={onDone} /> : null}
      {mode === "snap" ? <ItemForm key="snap" mode="snap" onDone={onDone} /> : null}
      {mode === "type" ? <ItemForm key="type" mode="type" onDone={onDone} /> : null}
      {mode === "meat" ? <MeatForm key="meat" onDone={onDone} /> : null}
    </div>
  );
}

type Shot = { blob: Blob; url: string };

function ReceiptForm({ onDone }: { onDone?: () => void }) {
  const { meta } = useLists();
  const [shots, setShots] = useState<Shot[]>([]);
  const [storeName, setStoreName] = useState("");
  const [date, setDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setError("");
    setBusy(true);
    const next: Shot[] = [];
    try {
      for (const file of Array.from(files)) {
        if (shots.length + next.length >= 12) {
          setError("Up to 12 photos per receipt.");
          break;
        }
        const blob = await compressPhoto(file, { edge: 1900, gray: true });
        next.push({ blob, url: URL.createObjectURL(blob) });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "That photo did not work.");
    } finally {
      setShots((list) => [...list, ...next]);
      setBusy(false);
      if (camera.current) camera.current.value = "";
      if (gallery.current) gallery.current.value = "";
    }
  };

  const send = async () => {
    if (!shots.length) {
      setError("Add at least one photo of the receipt.");
      return;
    }
    setBusy(true);
    setError("");
    const form = new FormData();
    shots.forEach((shot, i) => form.append("photos", shot.blob, `receipt-${i + 1}.jpg`));
    form.set("store", storeName);
    form.set("date", date);
    try {
      const response = await fetch(`/api/households/${meta.id}/receipts`, { method: "POST", credentials: "include", body: form });
      const body = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!response.ok) throw new Error(body.error ?? "The receipt did not save. Try again.");
      setDone(body.message ?? "Got it! Your assistant will add these items within a couple of hours.");
      setShots([]);
      setStoreName("");
      setDate("");
      announceLogged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The receipt did not save.");
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="sheet-done" role="status">
        <Icon name="check" className="h-10 w-10" />
        <p className="text-xl font-semibold">{done}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className="print-btn alt" onClick={() => setDone("")}>
            Scan another
          </button>
          {onDone ? (
            <button type="button" className="print-btn" onClick={onDone}>
              Done
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4">
      <p className="text-lg">Long receipt? Take it in parts, top to bottom. Flat, in good light, every line in the frame.</p>
      <div className="flex flex-wrap gap-3">
        <label className="print-btn cursor-pointer">
          <Icon name="camera" className="h-6 w-6" /> {shots.length ? "Take next part" : "Take photo"}
          <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void add(e.target.files)} />
        </label>
        <label className="print-btn alt cursor-pointer">
          From gallery
          <input ref={gallery} type="file" accept="image/*" multiple className="sr-only" onChange={(e) => void add(e.target.files)} />
        </label>
      </div>
      {shots.length ? (
        <ul className="receipt-shots" aria-label="Receipt photos">
          {shots.map((shot, i) => (
            <li key={shot.url}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot.url} alt={`Receipt part ${i + 1}`} />
              <span className="n">{i + 1}</span>
              <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => setShots((list) => list.filter((s) => s !== shot))}>
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-lg font-semibold">
          Store <span className="text-base font-normal">(optional)</span>
          <input className="field" value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="e.g. Walmart" autoComplete="off" />
        </label>
        <label className="grid gap-1 text-lg font-semibold">
          Date <span className="text-base font-normal">(optional)</span>
          <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      </div>
      {error ? <p className="text-lg font-semibold text-[var(--copper-d)]" role="alert">{error}</p> : null}
      <div>
        <button type="button" className="print-btn big" disabled={busy || !shots.length} onClick={() => void send()}>
          {busy ? "Working…" : shots.length ? `Send ${shots.length} photo${shots.length === 1 ? "" : "s"}` : "Send receipt"}
        </button>
      </div>
    </div>
  );
}

function ItemForm({ mode, onDone }: { mode: "snap" | "type"; onDone?: () => void }) {
  const { meta } = useLists();
  const { refresh } = useProgress();
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  const [unit, setUnit] = useState("");
  const [category, setCategory] = useState("unsure");
  const [price, setPrice] = useState("");
  const [storeName, setStoreName] = useState("");
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; link?: string; ok?: boolean } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [byJars, setByJars] = useState(false);
  const [jar, setJar] = useState<JarDraft>(newJarDraft());
  const typedItem = useTypedItem(name);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    try {
      const blob = await compressPhoto(file);
      if (blob.size > PHOTO_MAX_BYTES) throw new Error("That photo is still too big. Try again a little closer.");
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
      setMessage(null);
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "That photo did not work." });
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === "snap" && !photo) {
      setMessage({ text: "Take a photo of it first." });
      return;
    }
    if (mode === "type" && !name.trim()) {
      setMessage({ text: "Type what you got." });
      return;
    }
    setBusy(true);
    setMessage(null);
    const form = new FormData();
    form.set("name", name);
    if (byJars && mode === "type") {
      const input = draftToInput(jar);
      if (!input.count) { setBusy(false); setMessage({ text: "Enter how many jars." }); return; }
      form.set("qty", String(input.count));
      form.set("category", "food");
      form.set("jar", JSON.stringify({ ...input, foodId: input.foodId }));
    } else {
    form.set("qty", qty || "1");
    form.set("unit", unit);
    form.set("category", category);
    }
    form.set("price", price);
    form.set("store", storeName);
    form.set("note", note);
    if (photo) form.set("file", photo, "photo.jpg");
    try {
      const response = await fetch(`/api/households/${meta.id}/additions`, { method: "POST", credentials: "include", body: form });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save.");
      const added = body.addition as { matchedKey?: string | null } | null;
      setMessage({ text: body.message, ok: true, link: added?.matchedKey ? itemHref(meta.id, added.matchedKey) : undefined });
      setName("");
      setQty("1");
      setUnit("");
      setJar(newJarDraft());
      setPrice("");
      setNote("");
      setPhoto(null);
      setPreview(null);
      if (fileRef.current) fileRef.current.value = "";
      announceLogged();
      await refresh();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4" aria-label={mode === "snap" ? "Snap an item" : "Type an item"}>
      {mode === "snap" ? (
        <div className="flex flex-wrap items-center gap-3">
          <label className="print-btn cursor-pointer">
            <Icon name="camera" className="h-6 w-6" /> {photo ? "Retake photo" : "Take photo"}
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          <label className="print-btn alt cursor-pointer">
            From gallery
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pick(e.target.files?.[0])} />
          </label>
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Your photo" className="h-20 w-20 rounded-[3px] border-2 border-[var(--taupe)] object-cover" />
          ) : null}
        </div>
      ) : null}
      <label className="grid gap-1 text-lg font-semibold">
        {mode === "snap" ? <>What is it? <span className="text-base font-normal">(optional, we can tell from the photo)</span></> : "What is it?"}
        <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. White rice, 20 lb bag" autoComplete="off" />
      </label>
      {mode === "type" ? (
        <div className="jar-chips" role="group" aria-label="Count by">
          <button type="button" className="jar-chip" aria-pressed={!byJars} onClick={() => setByJars(false)}><b>Count by item</b><small>bags, cans, packs</small></button>
          <button type="button" className="jar-chip" aria-pressed={byJars} onClick={() => setByJars(true)}><b>Count by jars</b><small>mason jars</small></button>
        </div>
      ) : null}
      {byJars && mode === "type" ? (
        <JarFields draft={jar} onChange={setJar} item={typedItem} typedName={name} />
      ) : null}
      <div className={`grid grid-cols-2 gap-3 sm:grid-cols-4 ${byJars && mode === "type" ? "hidden" : ""}`}>
        <label className="grid gap-1 text-lg font-semibold">
          How many
          <input className="field" inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} />
        </label>
        <label className="grid gap-1 text-lg font-semibold">
          Unit
          <input className="field" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="bags, cans" />
        </label>
        <label className="col-span-2 grid gap-1 text-lg font-semibold">
          Kind of thing
          <select className="field" value={category} onChange={(e) => setCategory(e.target.value)}>
            {ADD_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details className="text-lg">
        <summary className="min-h-11 cursor-pointer font-semibold">Price, store and a note (optional)</summary>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <input className="field" inputMode="decimal" placeholder="$ price paid" aria-label="Price paid" value={price} onChange={(e) => setPrice(e.target.value)} />
          <input className="field" placeholder="Store" aria-label="Store" value={storeName} onChange={(e) => setStoreName(e.target.value)} />
          <input className="field" placeholder="Note" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </details>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="print-btn big" disabled={busy}>
          {busy ? "Saving…" : "Save it"}
        </button>
        {message?.ok && onDone ? (
          <button type="button" className="print-btn alt" onClick={onDone}>
            Done
          </button>
        ) : null}
      </div>
      {message ? (
        <p className="text-lg font-semibold" role="status">
          {message.text}{" "}
          {message.link ? (
            <Link className="text-[var(--copper-d)] underline" href={message.link} onClick={onDone}>
              See it on the list
            </Link>
          ) : null}
        </p>
      ) : null}
    </form>
  );
}
