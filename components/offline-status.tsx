"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLists } from "@/components/bundle";
import { useProgress } from "@/components/progress-provider";
import { dismissNotes, flushOutbox, netServerSnapshot, netSnapshot, netSubscribe, requestPersist } from "@/lib/offline/net";
import { kvSet, idbAvailable } from "@/lib/offline/idb";

export function useNet() {
  return useSyncExternalStore(netSubscribe, netSnapshot, netServerSnapshot);
}

const clock = (ms: number) => {
  const d = new Date(ms);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return sameDay ? `today ${time}` : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${time}`;
};

/** Item names for keys like food:rice, food:3:rice, gear:p024:n */
function useNames() {
  const { food, health, gear, weeklyFood, weeklyHealth } = useLists();
  return useMemo(() => {
    const map = new Map<string, string>();
    const add = (prefix: string, file: unknown) => {
      for (const c of (file as { categories?: Array<{ items?: Array<{ key?: string; name?: string }> }> } | null)?.categories ?? []) {
        for (const it of c.items ?? []) if (it.key && it.name) map.set(`${prefix}:${it.key}`, it.name);
      }
    };
    add("food", food); add("dogfood", food); add("health", health); add("gear", gear);
    const live = (gear as { livestock?: Record<string, unknown> } | null)?.livestock;
    if (live) for (const part of Object.values(live)) add("livestock", part);
    for (const [kind, file] of [["food", weeklyFood], ["health", weeklyHealth]] as const) {
      for (const w of (file as unknown as { weeks?: Array<{ items?: Array<{ key?: string; item?: string }> }> }).weeks ?? []) {
        for (const it of w.items ?? []) if (it.key && it.item) map.set(`${kind}:${it.key}`, it.item);
      }
    }
    return (key: string) => {
      const k = key.replace(/:n$/, "");
      const parts = k.split(":");
      const name = map.get(k) ?? (parts.length === 3 ? map.get(`${parts[0]}:${parts[2]}`) : undefined);
      return (name ?? k).split(" (")[0].split(",")[0];
    };
  }, [food, health, gear, weeklyFood, weeklyHealth]);
}

export function OfflineBanner() {
  const net = useNet();
  const nameOf = useNames();
  const pending = net.outbox + net.progressPending;
  const notes = [...net.conflicts.slice(0, 3)];
  const showNotes = notes.length > 0 || net.failures.length > 0;
  if (net.online && !pending && !showNotes && !net.needsSignIn) return null;
  return (
    <div className="offline-banner no-print" role="status" aria-live="polite">
      {!net.online ? (
        <p className="offline-main"><b>Offline:</b>{" your changes are saved on this phone and will sync when you're back online"}</p>
      ) : pending ? (
        <p className="offline-main">{net.syncing ? "Syncing your changes…" : "Back online. Sending your saved changes…"}</p>
      ) : null}
      {!net.online || pending ? (
        <p className="offline-meta">
          <span>{pending ? `${pending} change${pending === 1 ? "" : "s"} waiting to sync` : "Nothing waiting to sync"}</span>
          <span className="offline-last">Last synced {net.lastSynced ? clock(net.lastSynced) : "not yet on this phone"}</span>
          {net.online && pending ? <button type="button" className="offline-btn" onClick={() => void flushOutbox()}>Sync now</button> : null}
        </p>
      ) : null}
      {net.needsSignIn ? <p className="offline-note">Sign in again to send your saved changes. They stay on this phone until you do.</p> : null}
      {notes.map((c) => (
        <p key={`${c.key}-${c.at}`} className="offline-note">
          {c.kept === "theirs"
            ? `${c.by} changed ${nameOf(c.key)} after you did, so their change was kept.`
            : `${c.by} also changed ${nameOf(c.key)} while you were offline. Your later change was kept.`}
        </p>
      ))}
      {net.failures.slice(0, 3).map((f) => (
        <p key={`${f.label}-${f.at}`} className="offline-note">Couldn&apos;t save “{f.label}”: {f.error}</p>
      ))}
      {showNotes ? <button type="button" className="offline-btn" onClick={() => void dismissNotes()}>Got it</button> : null}
    </div>
  );
}

const WARM_KEY = "drp-warm-v1";

/** After sign-in, while online: save every household page and its data on the phone for offline use. */
export function OfflineWarmup({ pages }: { pages: string[] }) {
  const { user, ready } = useProgress();
  const bundle = useLists();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!ready || !user || user.householdId !== bundle.meta.id) return;
    if (typeof navigator === "undefined" || !navigator.onLine) return;
    void requestPersist();
    if (idbAvailable()) kvSet(`bundle:${bundle.meta.id}`, { at: Date.now(), bundle }).catch(() => undefined);
    const stamp = `${bundle.meta.id}:${document.documentElement.dataset.build ?? ""}:${new Date().toDateString()}`;
    if (localStorage.getItem(WARM_KEY) === stamp) return;
    const id = bundle.meta.id;
    const timer = setTimeout(async () => {
      const api = [
        "/api/auth/me", "/api/progress", "/api/leaderboard", "/api/help",
        `/api/households/${id}/additions`, `/api/households/${id}/profile`, `/api/households/${id}/hidden`,
        `/api/households/${id}/notes`, `/api/households/${id}/receipts`, `/api/households/${id}/photos`,
      ];
      for (const url of api) await fetch(url, { credentials: "include", cache: "no-store" }).catch(() => undefined);
      const reg = await navigator.serviceWorker?.ready.catch(() => null);
      const sw = reg?.active;
      if (sw) {
        sw.postMessage({ type: "warm", urls: pages });
        localStorage.setItem(WARM_KEY, stamp);
        setTick((t) => t + 1);
      }
    }, 2500);
    return () => clearTimeout(timer);
  }, [ready, user, bundle, pages]);
  return null;
}
