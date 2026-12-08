"use client";

import { ScriptTitle, WaxSeal } from "@/components/r4";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EMPTY_PROGRESS, mergeProgress, type ProgressState } from "@/lib/progress";
import { idbAvailable, kvGet, kvSet } from "@/lib/offline/idb";
import { addConflicts, markSynced, setNeedsSignIn, setProgressPending, type Conflict } from "@/lib/offline/net";

const STORAGE_KEY = "blue-ridge-readiness-progress-v2";
const QUEUE_KEY = "blue-ridge-readiness-outbox-v2";
const USER_KEY = "blue-ridge-readiness-user";

type SyncState = "shared" | "saving" | "queued" | "error" | "local";
type Member = { username: string; householdId: string };

type ProgressApi = {
  ready: boolean;
  sync: SyncState;
  user: Member | null;
  isChecked: (key: string) => boolean;
  checkedBy: (key: string) => string | undefined;
  toggle: (key: string) => void;
  have: (key: string) => number;
  haveBy: (key: string) => string | undefined;
  setHave: (key: string, value: number) => void;
  /** Set several checks and counts in one change (avoids one update overwriting the other). */
  setMany: (change: { checks?: Record<string, boolean>; have?: Record<string, number> }) => void;
  exportProgress: () => void;
  importProgress: (file: File) => Promise<void>;
  resetProgress: () => void;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const ProgressContext = createContext<ProgressApi | null>(null);

export function useProgress(): ProgressApi {
  const value = useContext(ProgressContext);
  if (!value) throw new Error("Progress is only available inside the site.");
  return value;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

/* Progress lives in IndexedDB (falls back to localStorage where IndexedDB is missing). It is loaded into memory
   once at start so reads stay synchronous. `base` remembers, per queued key, the time of the value the change was
   made on top of, so a sync can tell when someone else changed the same item in the meantime. */
const BASE_KEY = "blue-ridge-readiness-base-v1";
const norm = (p: ProgressState | null | undefined): ProgressState => ({ checks: p?.checks ?? {}, have: p?.have ?? {} });
const mem: { local: ProgressState; queue: ProgressState; base: Record<string, number> } = { local: EMPTY_PROGRESS, queue: EMPTY_PROGRESS, base: {} };

function save(key: string, value: unknown) {
  if (idbAvailable()) {
    kvSet(key, value).catch(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full */ } });
  } else {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* full */ }
  }
}

async function loadStored<T>(key: string, fallback: T): Promise<T> {
  if (!idbAvailable()) return readJson<T>(key, fallback);
  try {
    const v = await kvGet<T>(key);
    if (v !== undefined) return v;
    const legacy = readJson<T | null>(key, null);
    if (legacy !== null) {
      await kvSet(key, legacy);
      localStorage.removeItem(key);
      return legacy;
    }
    return fallback;
  } catch {
    return readJson<T>(key, fallback);
  }
}

const queueSize = (q: ProgressState) => Object.keys(q.checks).length + Object.keys(q.have).length;

function readLocal(): ProgressState {
  return mem.local;
}

function readQueue(): ProgressState {
  return mem.queue;
}

function writeQueue(next: ProgressState) {
  mem.queue = norm(next);
  const keys = new Set([...Object.keys(mem.queue.checks).map((k) => `c:${k}`), ...Object.keys(mem.queue.have).map((k) => `h:${k}`)]);
  for (const k of Object.keys(mem.base)) if (!keys.has(k)) delete mem.base[k];
  save(QUEUE_KEY, mem.queue);
  save(BASE_KEY, mem.base);
  setProgressPending(queueSize(mem.queue));
}

function rememberUser(user: Member | null) {
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(USER_KEY);
  if (idbAvailable()) kvSet("user", user).catch(() => undefined);
}

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [booted, setBooted] = useState(false);
  const [user, setUser] = useState<Member | null>(null);
  const [state, setState] = useState<ProgressState>(EMPTY_PROGRESS);
  const [ready, setReady] = useState(false);
  const [sync, setSync] = useState<SyncState>("local");
  const stateRef = useRef(state);
  const userRef = useRef(user);
  stateRef.current = state;
  userRef.current = user;
  const flushing = useRef(false);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushRef = useRef<(() => Promise<void>) | null>(null);

  const remember = useCallback((next: ProgressState) => {
    mem.local = norm(next);
    setState(next);
    save(STORAGE_KEY, mem.local);
  }, []);

  const flush = useCallback(async () => {
    if (!userRef.current || flushing.current) return;
    const queued = readQueue();
    if (!Object.keys(queued.checks).length && !Object.keys(queued.have).length) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setSync("queued");
      return;
    }
    flushing.current = true;
    setSync("saving");
    try {
      // Changes that waited (offline or slow): look at what the server has first, so we can tell the user
      // when someone else changed the same item meanwhile. Last write per item still wins.
      const oldest = Math.min(...[...Object.values(queued.checks), ...Object.values(queued.have)].map((s) => s.at));
      if (oldest < Date.now() - 4000) {
        try {
          const before = await fetch("/api/progress", { credentials: "include", cache: "no-store" });
          // the connection is not really back yet: keep the queue and try again shortly
          if (before.headers.get("x-drp-offline")) throw new Error("still offline");
          if (before.ok) {
            const remote = norm((await before.json()) as ProgressState);
            const me = userRef.current?.username;
            const notes: Conflict[] = [];
            const check = (kind: "c" | "h", key: string, mine: { at: number }, theirs?: { at: number; by?: string }) => {
              if (!theirs?.by || theirs.by === me) return;
              const base = mem.base[`${kind}:${key}`] ?? 0;
              if (theirs.at > base) notes.push({ key, by: theirs.by, at: theirs.at, kept: theirs.at > mine.at ? "theirs" : "mine", seenAt: Date.now() });
            };
            for (const [key, stamp] of Object.entries(queued.checks)) check("c", key, stamp, remote.checks[key]);
            for (const [key, stamp] of Object.entries(queued.have)) check("h", key, stamp, remote.have[key]);
            void addConflicts(notes);
          }
        } catch (e) {
          if (e instanceof Error && e.message === "still offline") throw e;
        }
      }
      const response = await fetch("/api/progress", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(queued),
      });
      if (response.status === 401) {
        // Keep the queue; it goes up after the next sign-in.
        setNeedsSignIn(true);
        setSync("queued");
        return;
      }
      if (!response.ok) throw new Error("sync");
      const remote = (await response.json()) as ProgressState;
      const pending = readQueue();
      const sent = queued;
      const leftover: ProgressState = { checks: {}, have: {} };
      for (const [key, stamp] of Object.entries(pending.checks)) {
        if (sent.checks[key]?.at !== stamp.at) leftover.checks[key] = stamp;
      }
      for (const [key, stamp] of Object.entries(pending.have)) {
        if (sent.have[key]?.at !== stamp.at) leftover.have[key] = stamp;
      }
      writeQueue(leftover);
      void markSynced();
      const merged = mergeProgress(
        { checks: remote.checks ?? {}, have: remote.have ?? {} },
        leftover,
      );
      remember(mergeProgress(readLocal(), merged));
      setSync(Object.keys(leftover.checks).length || Object.keys(leftover.have).length ? "queued" : "shared");
    } catch {
      setSync(typeof navigator !== "undefined" && !navigator.onLine ? "queued" : "error");
      if (!retryTimer.current) retryTimer.current = setTimeout(() => { retryTimer.current = null; void flushRef.current?.(); }, 5000);
    } finally {
      flushing.current = false;
    }
  }, [remember]);

  useEffect(() => { flushRef.current = flush; }, [flush]);

  const pull = useCallback(async () => {
    const response = await fetch("/api/progress", { credentials: "include", cache: "no-store" });
    if (response.status === 401) throw new Error("auth");
    if (!response.ok) throw new Error("sync");
    const offline = Boolean(response.headers.get("x-drp-offline"));
    const remote = (await response.json()) as ProgressState;
    if (!offline) void markSynced();
    const merged = mergeProgress(readLocal(), {
      checks: remote.checks ?? {},
      have: remote.have ?? {},
    });
    remember(mergeProgress(merged, readQueue()));
    setSync(queueSize(readQueue()) ? "queued" : offline ? "local" : "shared");
  }, [remember]);

  useEffect(() => {
    let cached: Member | null = readJson<Member | null>(USER_KEY, null);
    (async () => {
      const [local, queue, base, idbUser] = await Promise.all([
        loadStored<ProgressState>(STORAGE_KEY, EMPTY_PROGRESS),
        loadStored<ProgressState>(QUEUE_KEY, EMPTY_PROGRESS),
        loadStored<Record<string, number>>(BASE_KEY, {}),
        idbAvailable() ? kvGet<Member | null>("user").catch(() => null) : Promise.resolve(null),
      ]);
      mem.local = norm(local);
      mem.queue = norm(queue);
      mem.base = base ?? {};
      cached = cached ?? idbUser ?? null;
      setProgressPending(queueSize(mem.queue));
      setState(mergeProgress(mem.local, mem.queue));
      setReady(true);
      return fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
    })()
      .then(async (response) => {
        if (response.status === 401) {
          setUser(null);
          rememberUser(null);
          return;
        }
        if (!response.ok) throw new Error("me");
        const body = (await response.json()) as { user: Member | null };
        if (!body.user) {
          setUser(null);
          return;
        }
        setUser(body.user);
        rememberUser(body.user);
        setNeedsSignIn(false);
        await pull();
        await flush();
      })
      .catch(() => {
        if (cached) {
          setUser(cached);
          setSync("queued");
        }
      })
      .finally(() => setBooted(true));

    const onOnline = () => {
      void flush();
      void pull().catch(() => undefined);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [flush, pull]);

  const queueChange = useCallback(
    (next: ProgressState, delta: ProgressState) => {
      const before = stateRef.current;
      for (const key of Object.keys(delta.checks)) if (mem.base[`c:${key}`] === undefined) mem.base[`c:${key}`] = before.checks[key]?.at ?? 0;
      for (const key of Object.keys(delta.have)) if (mem.base[`h:${key}`] === undefined) mem.base[`h:${key}`] = before.have[key]?.at ?? 0;
      remember(next);
      const queued = mergeProgress(readQueue(), delta);
      writeQueue(queued);
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setSync("queued");
        return;
      }
      void flush();
    },
    [flush, remember],
  );

  const api = useMemo<ProgressApi>(
    () => ({
      ready,
      sync,
      user,
      isChecked: (key) => Boolean(state.checks[key]?.v),
      checkedBy: (key) => (state.checks[key]?.v ? state.checks[key]?.by : undefined),
      toggle: (key) => {
        const current = Boolean(state.checks[key]?.v);
        const stamp = { v: !current, at: Date.now(), by: user?.username };
        queueChange(
          { ...state, checks: { ...state.checks, [key]: stamp } },
          { checks: { [key]: stamp }, have: {} },
        );
        if (!current && typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("drp:checked", { detail: { key } }));
        }
      },
      have: (key) => state.have[key]?.v ?? 0,
      haveBy: (key) => state.have[key]?.by,
      setHave: (key, value) => {
        const n = Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
        const stamp = { v: n, at: Date.now(), by: user?.username };
        queueChange(
          { ...state, have: { ...state.have, [key]: stamp } },
          { checks: {}, have: { [key]: stamp } },
        );
      },
      setMany: (change) => {
        const at = Date.now();
        const delta: ProgressState = { checks: {}, have: {} };
        for (const [key, on] of Object.entries(change.checks ?? {})) delta.checks[key] = { v: on, at, by: user?.username };
        for (const [key, value] of Object.entries(change.have ?? {})) {
          const n = Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : 0;
          delta.have[key] = { v: n, at, by: user?.username };
        }
        queueChange(
          { ...state, checks: { ...state.checks, ...delta.checks }, have: { ...state.have, ...delta.have } },
          delta,
        );
        for (const [key, on] of Object.entries(change.checks ?? {})) {
          if (on && !state.checks[key]?.v && typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("drp:checked", { detail: { key } }));
          }
        }
      },
      exportProgress: () => {
        const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "blue-ridge-readiness-progress.json";
        link.click();
        URL.revokeObjectURL(link.href);
      },
      importProgress: async (file) => {
        const parsed = JSON.parse(await file.text()) as ProgressState;
        const incoming = { checks: parsed.checks ?? {}, have: parsed.have ?? {} };
        queueChange(mergeProgress(state, incoming), incoming);
      },
      resetProgress: () => {
        const now = Date.now();
        const delta: ProgressState = { checks: {}, have: {} };
        for (const key of Object.keys(state.checks)) {
          delta.checks[key] = { v: false, at: now, by: user?.username };
        }
        for (const key of Object.keys(state.have)) {
          delta.have[key] = { v: 0, at: now, by: user?.username };
        }
        queueChange(delta, delta);
      },
      logout: async () => {
        await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
        setUser(null);
        rememberUser(null);
      },
      refresh: async () => {
        await flush();
        await pull().catch(() => undefined);
      },
    }),
    [flush, pull, queueChange, ready, state, sync, user],
  );

  return <ProgressContext.Provider value={api}>{children}</ProgressContext.Provider>;
}

export function AuthGate({
  onSignedIn,
  householdId,
  householdName,
}: {
  onSignedIn: (user: Member) => void;
  householdId: string;
  householdName: string;
}) {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [familyCode, setFamilyCode] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const response = await fetch(mode === "in" ? "/api/auth/login" : "/api/auth/signup", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          mode === "in"
            ? { username, password }
            : { username, password, familyCode, householdId },
        ),
      });
      const body = (await response.json()) as { error?: string; user?: Member };
      if (!response.ok || !body.user) {
        setError(body.error ?? "Could not sign in.");
        setPending(false);
        return;
      }
      rememberUser(body.user);
      setNeedsSignIn(false);
      onSignedIn(body.user);
      window.location.href = `/h/${body.user.householdId}`;
    } catch {
      setError("The list did not open. Check the connection and try again.");
      setPending(false);
    }
  }

  return (
    <div>
      <nav className="nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <a className="brand !block" href="/">Project Blue Ridge Readiness</a>
          <ul style={{ justifyContent: "flex-end" }}>
            <li><a className="l" href="/"><small>←</small>All houses</a></li>
          </ul>
        </div>
      </nav>
      <main className="band cream from-green" style={{ minHeight: "calc(100vh - 56px)", paddingTop: "calc(var(--tear) + 150px)" }}>
        <WaxSeal />
        <div className="in" style={{ maxWidth: 560 }}>
          <p className="eyebrow text-center">{householdName}</p>
          <ScriptTitle className="small mx-auto text-center" />
          <p className="mt-4 text-center text-xl leading-relaxed">
            Sign in for this household. The checklist is shared with the other people in the house. No email.
          </p>
          <form onSubmit={submit} className="paper-card mt-6 p-5">
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" className="h-14" variant={mode === "in" ? "default" : "outline"} onClick={() => setMode("in")}>
                Sign in
              </Button>
              <Button type="button" className="h-14" variant={mode === "up" ? "default" : "outline"} onClick={() => setMode("up")}>
                Create account
              </Button>
            </div>
            <label className="mt-4 block text-lg font-bold" htmlFor="username">
              Username
            </label>
            <Input id="username" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="mt-1 h-14 text-lg" />
            <label className="mt-3 block text-lg font-bold" htmlFor="password">
              Password
            </label>
            <Input id="password" type="password" autoComplete={mode === "in" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-14 text-lg" />
            {mode === "up" ? (
              <>
                <label className="mt-3 block text-lg font-bold" htmlFor="family-code">
                  Family code
                </label>
                <Input id="family-code" autoComplete="off" value={familyCode} onChange={(event) => setFamilyCode(event.target.value)} className="mt-1 h-14 text-lg" />
                <p className="mt-1 text-base">Enter the household code you were given.</p>
              </>
            ) : null}
            {error ? <p className="mt-3 text-lg font-bold text-[var(--copper-d)]">{error}</p> : null}
            <Button type="submit" className="mt-5 h-14 w-full text-lg" disabled={pending}>
              {pending ? "One moment…" : mode === "in" ? "Sign in" : "Create account"}
            </Button>
          </form>
        </div>
      </main>
    </div>
  );
}
