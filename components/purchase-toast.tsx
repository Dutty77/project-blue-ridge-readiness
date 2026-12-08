"use client";

import { useEffect, useRef, useState } from "react";
import { useProgress } from "@/components/progress-provider";

const LOGGED = new Set(["food", "health", "gear", "power", "defense", "livestock", "seedbank"]);

/** After a checklist check-off: optional "what did you pay, where?" with a one-tap Skip. */
export function PurchaseToast() {
  const { user } = useProgress();
  const [key, setKey] = useState<string | null>(null);
  const [price, setPrice] = useState("");
  const [store, setStore] = useState("");
  const [saved, setSaved] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    const onChecked = (event: Event) => {
      const k = (event as CustomEvent<{ key: string }>).detail?.key;
      if (!k || !LOGGED.has(k.split(":")[0])) return;
      if ((window as unknown as { drpQuietCheck?: string }).drpQuietCheck === k) return;
      setKey(k);
      setPrice("");
      setSaved(false);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setKey(null), 15000);
    };
    window.addEventListener("drp:checked", onChecked);
    return () => window.removeEventListener("drp:checked", onChecked);
  }, []);
  if (!key || !user) return null;
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    window.clearTimeout(timer.current);
    await fetch("/api/purchases", {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mark_key: key, price, store }),
    }).catch(() => undefined);
    setSaved(true);
    timer.current = window.setTimeout(() => setKey(null), 1500);
  };
  return (
    <div className="toast no-print" role="status">
      {saved ? (
        <p className="text-lg font-semibold">Saved to your purchase log.</p>
      ) : (
        <form onSubmit={save} className="grid gap-2">
          <p className="text-lg font-semibold">Got it! Want to note what you paid? (optional)</p>
          <div className="flex flex-wrap gap-2">
            <input className="field !w-28" inputMode="decimal" placeholder="$ price" aria-label="Price paid" value={price} onFocus={() => window.clearTimeout(timer.current)} onChange={(e) => setPrice(e.target.value)} />
            <input className="field !w-auto flex-1" placeholder="Store" aria-label="Store" value={store} onFocus={() => window.clearTimeout(timer.current)} onChange={(e) => setStore(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="print-btn sage">Save</button>
            <button type="button" className="print-btn alt" onClick={() => setKey(null)}>Skip</button>
          </div>
        </form>
      )}
    </div>
  );
}
