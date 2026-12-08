"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useLists } from "@/components/bundle";

export type HiddenItem = { key: string; name: string | null; by: string | null; at: number };

type Ctx = {
  hidden: Map<string, HiddenItem>;
  isHidden: (key: string) => boolean;
  hide: (key: string, name: string) => void;
  unhide: (key: string) => void;
};

const HiddenContext = createContext<Ctx>({
  hidden: new Map(),
  isHidden: () => false,
  hide: () => undefined,
  unhide: () => undefined,
});

/** Map a marks key (weekly, dog-weekly, pre-start) to the base key used for hiding. */
export function baseKey(markKey: string): string {
  let m = markKey.match(/^(food|health):\d+:(.+)$/);
  if (m) return `${m[1]}:${m[2]}`;
  m = markKey.match(/^(food|health)-dog:\d+:(.+)$/);
  if (m) return `${m[1] === "food" ? "dogfood" : "doghealth"}:${m[2]}`;
  m = markKey.match(/^pre:(gear|health):(.+)$/);
  if (m) return `${m[1]}:${m[2]}`;
  return markKey;
}

export function HiddenProvider({ initial, children }: { initial: HiddenItem[]; children: React.ReactNode }) {
  const { meta } = useLists();
  const [hidden, setHidden] = useState(() => new Map(initial.map((h) => [h.key, h])));
  const [toast, setToast] = useState<{ key: string; name: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const api = `/api/households/${meta.id}/hidden`;

  useEffect(() => {
    // refresh after mount in case another family member changed it
    fetch(api, { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        if (body?.hidden) setHidden(new Map((body.hidden as HiddenItem[]).map((h) => [h.key, h])));
      })
      .catch(() => undefined);
  }, [api]);

  const hide = useCallback(
    (key: string, name: string) => {
      setHidden((prev) => new Map(prev).set(key, { key, name, by: null, at: Date.now() }));
      setToast({ key, name });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToast(null), 8000);
      void fetch(api, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key, name }),
      }).catch(() => undefined);
    },
    [api],
  );
  const unhide = useCallback(
    (key: string) => {
      setHidden((prev) => {
        const next = new Map(prev);
        next.delete(key);
        return next;
      });
      setToast((t) => (t?.key === key ? null : t));
      void fetch(`${api}?key=${encodeURIComponent(key)}`, { method: "DELETE", credentials: "include" }).catch(() => undefined);
    },
    [api],
  );
  const value = useMemo<Ctx>(() => ({ hidden, isHidden: (k) => hidden.has(baseKey(k)), hide, unhide }), [hidden, hide, unhide]);
  return (
    <HiddenContext.Provider value={value}>
      {children}
      {toast ? (
        <div className="toast no-print flex items-center gap-3" role="status">
          <p className="flex-1 text-lg">
            <b>{toast.name}</b> is off the list for everyone in this house.
          </p>
          <button type="button" className="print-btn alt !min-h-11" onClick={() => unhide(toast.key)}>
            Undo
          </button>
        </div>
      ) : null}
    </HiddenContext.Provider>
  );
}

export function useHidden() {
  return useContext(HiddenContext);
}

/** Small "Don't need" button for a list item. */
export function HideButton({ itemKey, name, className = "" }: { itemKey: string; name: string; className?: string }) {
  const { hide } = useHidden();
  return (
    <button
      type="button"
      className={`hide-btn no-print ${className}`}
      onClick={() => hide(baseKey(itemKey), name)}
      aria-label={`Don't need ${name}. Take it off the list.`}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round">
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
      Don&apos;t need
    </button>
  );
}

/** Collapsible "Removed items (n)" at the bottom of a list; one tap puts an item back. */
export function RemovedSection({ prefixes, label = "Removed items" }: { prefixes: string[]; label?: string }) {
  const { hidden, unhide } = useHidden();
  const items = [...hidden.values()].filter((h) => prefixes.some((p) => h.key.startsWith(`${p}:`)));
  if (!items.length) return null;
  return (
    <details className="removed no-print mt-10">
      <summary>
        {label} ({items.length})
      </summary>
      <p className="mt-2 text-base text-[var(--ink-soft)]">
        These are off the list for everyone in this house. They are left out of totals, weekly lists, deals and the
        spreadsheet.
      </p>
      <ul className="mt-3 grid gap-2">
        {items.map((h) => (
          <li key={h.key} className="flex flex-wrap items-center gap-3 rounded-lg border-2 border-[var(--line)] bg-[var(--cream-hi)] p-3">
            <span className="min-w-0 flex-1 text-lg">
              {h.name || h.key}
              {h.by ? <span className="block text-sm text-[var(--ink-soft)]">Removed by {h.by}</span> : null}
            </span>
            <button type="button" className="print-btn sage !min-h-11" onClick={() => unhide(h.key)}>
              Put back
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
