"use client";

import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { baseItemKey, dealMatchesNotForUs, normalizeProductName } from "@/lib/not-for-us-match";

export type NotForUsEntry = {
  id: string;
  household: string;
  itemKey: string | null;
  productName: string;
  brand: string | null;
  store: string | null;
  url: string | null;
  reason: string | null;
  who: string | null;
  at: number;
  date: string;
  source: "deal" | "list" | "routine" | null;
};

export type NotForUsDraft = {
  itemKey?: string | null;
  productName: string;
  brand?: string | null;
  store?: string | null;
  url?: string | null;
  source: "deal" | "list";
};

type Ctx = {
  entries: NotForUsEntry[];
  /** The entry that covers this product, if any. */
  find: (draft: { itemKey?: string | null; productName: string }) => NotForUsEntry | undefined;
  /** A deal is covered by a same-name entry, or by a list-item entry with the same item key. */
  dealCovered: (deal: { itemKey?: string | null; itemName: string; matchKey?: string | null }) => NotForUsEntry | undefined;
  add: (draft: NotForUsDraft, reason: string) => Promise<NotForUsEntry | null>;
  remove: (id: string) => Promise<void>;
  error: string | null;
};

const NotForUsContext = createContext<Ctx>({
  entries: [],
  find: () => undefined,
  dealCovered: () => undefined,
  add: async () => null,
  remove: async () => undefined,
  error: null,
});

export function NotForUsProvider({ initial, children }: { initial: NotForUsEntry[]; children: React.ReactNode }) {
  const { meta } = useLists();
  const [entries, setEntries] = useState<NotForUsEntry[]>(initial);
  const [error, setError] = useState<string | null>(null);
  const api = `/api/households/${meta.id}/not-for-us`;

  useEffect(() => {
    // Refresh after mount in case another family member changed the list.
    fetch(api, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (Array.isArray(body?.notForUs)) setEntries(body.notForUs as NotForUsEntry[]);
      })
      .catch(() => undefined);
  }, [api]);

  const find = useCallback(
    (draft: { itemKey?: string | null; productName: string }) => {
      const name = normalizeProductName(draft.productName);
      const key = draft.itemKey ? baseItemKey(draft.itemKey) : null;
      return entries.find(
        (e) => normalizeProductName(e.productName) === name || (key && e.itemKey === key && e.source === "list"),
      );
    },
    [entries],
  );

  const dealCovered = useCallback(
    (deal: { itemKey?: string | null; itemName: string; matchKey?: string | null }) =>
      entries.find((e) => dealMatchesNotForUs(deal, [e])),
    [entries],
  );

  const add = useCallback(
    async (draft: NotForUsDraft, reason: string) => {
      setError(null);
      const tempId = `local-${Date.now()}`;
      const optimistic: NotForUsEntry = {
        id: tempId,
        household: meta.id,
        itemKey: draft.itemKey ? baseItemKey(draft.itemKey) : null,
        productName: draft.productName,
        brand: draft.brand ?? null,
        store: draft.store ?? null,
        url: draft.url ?? null,
        reason: reason.trim() || null,
        who: null,
        at: Date.now(),
        date: new Date().toLocaleDateString("en-CA"),
        source: draft.source,
      };
      setEntries((prev) => [optimistic, ...prev]);
      try {
        const response = await fetch(api, {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...draft, reason: reason.trim() || null }),
        });
        const body = (await response.json().catch(() => ({}))) as { entry?: NotForUsEntry; queued?: boolean; error?: string };
        if (!response.ok) throw new Error(body.error ?? "Could not save.");
        if (body.entry) {
          const saved = body.entry;
          setEntries((prev) => {
            const rest = prev.filter((e) => e.id !== tempId && e.id !== saved.id);
            return [saved, ...rest];
          });
          return saved;
        }
        // Queued offline: keep the local entry until the next refresh.
        return optimistic;
      } catch (err) {
        setEntries((prev) => prev.filter((e) => e.id !== tempId));
        setError(err instanceof Error ? err.message : "Could not save.");
        return null;
      }
    },
    [api, meta.id],
  );

  const remove = useCallback(
    async (id: string) => {
      setError(null);
      const before = entries;
      setEntries((prev) => prev.filter((e) => e.id !== id));
      if (id.startsWith("local-")) return;
      try {
        const response = await fetch(`${api}?id=${encodeURIComponent(id)}`, { method: "DELETE", credentials: "include" });
        if (!response.ok && response.status !== 404) throw new Error("Could not remove it.");
      } catch {
        setEntries(before);
        setError("Could not remove it. Check your connection and try again.");
      }
    },
    [api, entries],
  );

  const value = useMemo<Ctx>(() => ({ entries, find, dealCovered, add, remove, error }), [entries, find, dealCovered, add, remove, error]);
  return <NotForUsContext.Provider value={value}>{children}</NotForUsContext.Provider>;
}

export function useNotForUs() {
  return useContext(NotForUsContext);
}

const fmtDate = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

/**
 * Small "Not for us" button with a quick confirm and an optional one-line reason.
 * Once saved, it turns into "Not for us ✓" with an Undo, and the card or row it sits in is dimmed.
 */
export function NotForUsButton({ draft, className = "" }: { draft: NotForUsDraft; className?: string }) {
  const { find, add, remove } = useNotForUs();
  const { user } = useProgress();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const entry = find({ itemKey: draft.itemKey, productName: draft.productName });

  useEffect(() => {
    const card = ref.current?.closest("li, .paper-card, .sign-panel");
    if (!card) return;
    card.classList.toggle("nfu-dim", Boolean(entry));
    return () => card.classList.remove("nfu-dim");
  }, [entry]);

  const save = async () => {
    if (busy) return;
    setBusy(true);
    const saved = await add(draft, reason);
    setBusy(false);
    if (saved) {
      setOpen(false);
      setReason("");
    }
  };

  if (entry) {
    return (
      <span ref={ref} className={`nfu-state no-print ${className}`}>
        <span className="nfu-flag">Not for us ✓</span>
        <button type="button" className="nfu-undo" onClick={() => void remove(entry.id)}>
          Undo
        </button>
      </span>
    );
  }

  return (
    <span ref={ref} className={`nfu-wrap no-print ${className}`}>
      <button
        type="button"
        className="nfu-btn"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        aria-label={`Not for us: ${draft.productName}. Stop suggesting this product.`}
      >
        Not for us
      </button>
      {open ? (
        <NotForUsConfirm
          name={draft.productName}
          source={draft.source}
          busy={busy}
          canSave={Boolean(user)}
          reason={reason}
          setReason={setReason}
          onSave={() => void save()}
          onCancel={() => {
            setOpen(false);
            setReason("");
          }}
        />
      ) : null}
    </span>
  );
}

/** Quick confirm sheet (bottom sheet on phones), with an optional one-line reason. */
function NotForUsConfirm({
  name,
  source,
  busy,
  canSave,
  reason,
  setReason,
  onSave,
  onCancel,
}: {
  name: string;
  source: "deal" | "list";
  busy: boolean;
  canSave: boolean;
  reason: string;
  setReason: (v: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const inputId = useId();
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    panel.current?.focus();
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [onCancel]);
  return createPortal(
    <div className="sheet-backdrop no-print" onClick={onCancel}>
      <div
        ref={panel}
        className="sheet nfu-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sheet-grip" aria-hidden="true" />
        <button type="button" className="sheet-x" onClick={onCancel} aria-label="Close">
          ×
        </button>
        <p className="eyebrow !text-left">Not for us</p>
        <h2 id={titleId} className="nfu-title">
          Add <span className="nfu-name">{name}</span> to your Not for us list?
        </h2>
        <p className="mt-2 text-lg leading-snug">
          {source === "list"
            ? "Deals on this item will be hidden from your Deals page, and the daily deals check will skip it and anything just like it. It stays on your lists unless you also tap Don’t need."
            : "This deal will be hidden from your Deals page, and the daily deals check will skip this product and anything just like it."}
        </p>
        <label className="mt-4 block text-base font-semibold" htmlFor={inputId}>
          Reason (optional)
        </label>
        <input
          id={inputId}
          className="nfu-input mt-1"
          type="text"
          maxLength={200}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="For example: We don't eat this"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (canSave) onSave();
            }
          }}
        />
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" className="print-btn" disabled={busy || !canSave} onClick={onSave}>
            {busy ? "Saving…" : "Yes, not for us"}
          </button>
          <button type="button" className="print-btn alt" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The household's "Not for us" list, with a Remove button on each entry. */
export function NotForUsList({ alwaysShow = false }: { alwaysShow?: boolean }) {
  const { entries, remove, error } = useNotForUs();
  if (!entries.length && !alwaysShow) return null;
  return (
    <section className="nfu-list no-print mt-10" aria-labelledby="nfu-list-title">
      <h2 id="nfu-list-title" className="font-display text-3xl">
        Not for us ({entries.length})
      </h2>
      <p className="mt-1 text-base text-[var(--ink-soft)]">
        Products your household doesn&apos;t want suggested. Deals on these are hidden, and the daily deals check skips
        them and anything just like them. Tap Remove to allow a product again.
      </p>
      {error ? (
        <p className="mt-2 text-base text-[var(--rust-deep)]" role="alert">
          {error}
        </p>
      ) : null}
      {entries.length ? (
        <ul className="mt-3 grid gap-2">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-[var(--line)] bg-[var(--cream-hi)] p-3">
              <span className="min-w-0 flex-1 text-lg">
                <b>{e.productName}</b>
                {e.brand ? <span className="text-[var(--ink-soft)]"> · {e.brand}</span> : null}
                {e.reason ? <span className="block text-base">Reason: {e.reason}</span> : null}
                <span className="block text-sm text-[var(--ink-soft)]">
                  {[e.store, e.who ? `Added by ${e.who}` : null, fmtDate(e.date)].filter(Boolean).join(" · ")}
                </span>
              </span>
              <button type="button" className="print-btn sage !min-h-11" onClick={() => void remove(e.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-lg">Nothing is on this list yet. Tap <b>Not for us</b> on a deal or a list item to add it.</p>
      )}
    </section>
  );
}
