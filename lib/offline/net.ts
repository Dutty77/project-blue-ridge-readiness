"use client";
/**
 * Offline layer for page code.
 * - Wraps window.fetch once. GET /api/... responses are saved in IndexedDB and served from there when offline.
 * - Household edits (additions incl. jars and meat, profile, hidden, notes, deals, receipts, photos) made offline
 *   are queued in an IndexedDB outbox with an idempotency key, then replayed in order when the connection returns.
 *   The server stores the first answer per key, so a replay never doubles anything.
 * - Progress (check-offs and counts) keeps its own last-write-wins queue in the progress provider; it reports its
 *   pending count here so the banner shows one number.
 */
import { kvGet, kvSet, outboxAll, outboxDel, outboxPut, respGet, respSet, idbAvailable } from "@/lib/offline/idb";
import { computeMeat, type MeatInput } from "@/lib/meat";
import { jarWords } from "@/lib/jars";

export type FormPart = [string, string | { blob: Blob; filename: string }];
export type OutboxOp = {
  id: string; // idempotency key
  url: string;
  method: string;
  headers: Record<string, string>;
  bodyType: "none" | "text" | "form";
  text?: string;
  form?: FormPart[];
  createdAt: number;
  attempts: number;
  nextAt: number;
  lastError?: string;
  label: string;
  optimistic?: Record<string, unknown> | null;
};
export type Conflict = { key: string; by: string; at: number; kept: "theirs" | "mine"; seenAt: number };
export type Failure = { label: string; error: string; at: number };
export type NetState = {
  online: boolean;
  outbox: number;
  progressPending: number;
  lastSynced: number | null;
  syncing: boolean;
  needsSignIn: boolean;
  failures: Failure[];
  conflicts: Conflict[];
  persisted: boolean | null;
};

let state: NetState = {
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  outbox: 0, progressPending: 0, lastSynced: null, syncing: false, needsSignIn: false, failures: [], conflicts: [], persisted: null,
};
const subs = new Set<() => void>();
function set(patch: Partial<NetState>) {
  state = { ...state, ...patch };
  subs.forEach((fn) => fn());
}
export const netSubscribe = (fn: () => void) => { subs.add(fn); return () => { subs.delete(fn); }; };
export const netSnapshot = () => state;
const SERVER_STATE: NetState = { ...state, online: true };
export const netServerSnapshot = () => SERVER_STATE;

export function setProgressPending(n: number) { if (n !== state.progressPending) set({ progressPending: n }); }
export async function markSynced() {
  const now = Date.now();
  set({ lastSynced: now, needsSignIn: false });
  if (idbAvailable()) await kvSet("lastSynced", now).catch(() => undefined);
}
export async function addConflicts(list: Conflict[]) {
  if (!list.length) return;
  const next = [...list, ...state.conflicts].slice(0, 20);
  set({ conflicts: next });
  await kvSet("conflicts", next).catch(() => undefined);
}
export async function dismissNotes() {
  set({ conflicts: [], failures: [] });
  await kvSet("conflicts", []).catch(() => undefined);
  await kvSet("failures", []).catch(() => undefined);
}
export function setNeedsSignIn(v: boolean) { set({ needsSignIn: v }); }

const QUEUEABLE = /^\/api\/households\/[^/]+\/(additions|profile|hidden|not-for-us|notes|receipts|photos|deals\/[^/]+\/got)$/;
const CACHEABLE_GET = /^\/api\/(auth\/me|progress|leaderboard|purchases|help|households\/[^/]+\/(additions|profile|hidden|not-for-us|notes|receipts|photos|deals|data))$/;
let realFetch: typeof fetch | null = null;

const uuid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now()}${Math.random().toString(36).slice(2)}`);
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...extra } });

function describe(method: string, path: string, form?: FormPart[], text?: string): string {
  const get = (k: string) => form?.find((p) => p[0] === k)?.[1];
  if (/\/additions$/.test(path)) {
    if (method === "DELETE") return "Remove a logged item";
    if (method === "PATCH") return "Fix a logged item";
    const name = typeof get("name") === "string" ? String(get("name")) : "";
    if (get("meat")) return "Meat & game entry";
    if (get("jar")) return `Jars of ${name || "food"}`;
    return name ? `Logged “${name}”` : "Logged item";
  }
  if (/\/profile$/.test(path)) return "Profile answers";
  if (/\/hidden$/.test(path)) return method === "DELETE" ? "Put an item back" : "Mark “Don't need”";
  if (/\/not-for-us$/.test(path)) return method === "DELETE" ? "Remove from Not for us" : "Add to Not for us";
  if (/\/notes$/.test(path)) return "Item notes";
  if (/\/receipts$/.test(path)) return "Receipt photos";
  if (/\/photos$/.test(path)) return "Shelf photo";
  if (/\/got$/.test(path)) return "Deal marked got";
  void text;
  return "Change";
}

async function serialize(body: BodyInit | null | undefined): Promise<Pick<OutboxOp, "bodyType" | "text" | "form">> {
  if (body == null) return { bodyType: "none" };
  if (typeof body === "string") return { bodyType: "text", text: body };
  if (body instanceof FormData) {
    const parts: FormPart[] = [];
    body.forEach((value, name) => {
      if (typeof value === "string") parts.push([name, value]);
      else parts.push([name, { blob: value, filename: (value as File).name || "file" }]);
    });
    return { bodyType: "form", form: parts };
  }
  if (body instanceof URLSearchParams) return { bodyType: "text", text: body.toString() };
  if (body instanceof Blob) return { bodyType: "text", text: await body.text() };
  return { bodyType: "text", text: String(body) };
}

function rebuild(op: OutboxOp): RequestInit {
  const headers = { ...op.headers, "x-idempotency-key": op.id };
  if (op.bodyType === "form" && op.form) {
    const fd = new FormData();
    for (const [name, v] of op.form) {
      if (typeof v === "string") fd.append(name, v);
      else fd.append(name, v.blob, v.filename);
    }
    delete (headers as Record<string, string>)["content-type"];
    return { method: op.method, headers, body: fd, credentials: "include" };
  }
  return { method: op.method, headers, body: op.bodyType === "text" ? op.text : undefined, credentials: "include" };
}

function optimisticAddition(op: Pick<OutboxOp, "id" | "form" | "createdAt">, user: string): Record<string, unknown> {
  const get = (k: string) => { const v = op.form?.find((p) => p[0] === k)?.[1]; return typeof v === "string" ? v : ""; };
  const jarRaw = get("jar");
  const meatRaw = get("meat");
  let jar: unknown = null;
  let meat: unknown = null;
  let name = get("name");
  if (jarRaw) {
    try {
      const j = JSON.parse(jarRaw);
      const text = jarWords(Number(j.count) || 0, Number(j.sizeFlOz) || 32, Number(j.fill) || 1);
      jar = { input: j, counted: false, result: { display: `${text} (waiting to sync)`, jarText: text, ok: false, needs: null, note: "Waiting to sync", packs: null } };
    } catch { /* ignore */ }
  }
  if (meatRaw) {
    try {
      const m = JSON.parse(meatRaw) as MeatInput;
      const r = computeMeat(m);
      name = r.ok ? r.label : "Meat & game";
      meat = { input: m, counted: false, alloc: [], result: { lb: r.lb, creditLb: 0, creditNote: "Counts toward the plan after it syncs.", label: r.label, storageLabel: r.storageLabel, typeLabel: r.typeLabel, atRisk: r.atRisk } };
    } catch { /* ignore */ }
  }
  return {
    id: `local-${op.id}`, householdId: "", by: user, name, qty: Number(get("qty")) || 1, unit: get("unit") || (meat ? "lb" : ""),
    category: meat ? "meat" : get("category") || "unsure", note: get("note"), status: "added", matchedKey: null, matchedName: null, matchedList: null,
    sortNote: "Waiting to sync", hasPhoto: false, at: op.createdAt, updatedAt: op.createdAt, receiptId: null, price: null, store: get("store"),
    flagged: false, source: "queued", jar, meat, queued: true,
  };
}

async function refreshCount() {
  if (!idbAvailable()) return;
  const all = await outboxAll<OutboxOp>().catch(() => []);
  set({ outbox: all.length });
}

async function enqueue(url: URL, init: RequestInit, key: string): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = {};
  new Headers(init.headers).forEach((v, k) => { if (k !== "x-idempotency-key") headers[k] = v; });
  const body = await serialize(init.body);
  const path = url.pathname;
  // Removing or fixing an item that is itself still waiting in the outbox
  const localId = url.searchParams.get("id") ?? "";
  if (/\/additions$/.test(path) && method === "DELETE" && localId.startsWith("local-")) {
    await outboxDel(localId.slice(6)).catch(() => undefined);
    await refreshCount();
    return json({ ok: true, local: true });
  }
  if (/\/additions$/.test(path) && method === "PATCH" && body.text && /"id":"local-/.test(body.text)) {
    return json({ error: "This item is still waiting to sync. Remove it and add it again, or fix it after it syncs." }, 409);
  }
  const user = (await kvGet<{ username: string } | null>("user").catch(() => null))?.username ?? "";
  const op: OutboxOp = {
    id: key, url: url.pathname + url.search, method, headers, ...body, createdAt: Date.now(), attempts: 0, nextAt: 0,
    label: describe(method, path, body.form, body.text), optimistic: null,
  };
  if (/\/additions$/.test(path) && method === "POST") op.optimistic = optimisticAddition(op, user);
  await outboxPut(op);
  await refreshCount();
  const message = "Saved on this phone. It will sync when you're back online.";
  if (op.optimistic) return json({ addition: op.optimistic, message, queued: true }, 202);
  return json({ ok: true, queued: true, message, saved: 0, errors: [] }, 202);
}

async function withQueued(path: string, res: Response): Promise<Response> {
  if (!/^\/api\/households\/[^/]+\/additions$/.test(path)) return res;
  const ops = await outboxAll<OutboxOp>().catch(() => []);
  const mine = ops.filter((o) => o.url.split("?")[0] === path);
  if (!mine.length) return res;
  const body = (await res.clone().json().catch(() => null)) as { additions?: Array<Record<string, unknown>> } | null;
  if (!body?.additions) return res;
  const deletes = new Set(mine.filter((o) => o.method === "DELETE").map((o) => new URL(o.url, location.origin).searchParams.get("id")));
  const adds = mine.filter((o) => o.method === "POST" && o.optimistic).map((o) => o.optimistic as Record<string, unknown>);
  const additions = [...adds.reverse(), ...body.additions.filter((a) => !deletes.has(String(a.id)))];
  const headers: Record<string, string> = {};
  res.headers.forEach((v, k) => { headers[k] = v; });
  return json({ ...body, additions }, res.status, headers);
}

async function wrapped(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const f = realFetch!;
  let url: URL;
  try {
    url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
  } catch {
    return f(input, init);
  }
  if (url.origin !== location.origin || !url.pathname.startsWith("/api/") || !idbAvailable()) return f(input, init);
  const method = (init.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const path = url.pathname;

  if (method === "GET") {
    const cacheKey = path + url.search;
    if (!CACHEABLE_GET.test(path)) return f(input, init);
    try {
      const res = await f(input, init);
      if (res.ok && (res.headers.get("content-type") ?? "").includes("json")) {
        const text = await res.clone().text();
        respSet(cacheKey, { text, at: Date.now(), status: res.status }).catch(() => undefined);
        if (state.online === false) set({ online: true });
      }
      return withQueued(path, res);
    } catch (err) {
      const hit = await respGet<{ text: string; at: number; status: number }>(cacheKey).catch(() => undefined);
      if (state.online) set({ online: false });
      if (hit) return withQueued(path, new Response(hit.text, { status: 200, headers: { "content-type": "application/json", "x-drp-offline": "1", "x-drp-cached-at": String(hit.at) } }));
      void err;
      return json({ error: "You're offline, and this wasn't saved on the phone yet." }, 503, { "x-drp-offline": "1" });
    }
  }

  if (!QUEUEABLE.test(path) || input instanceof Request) return f(input, init);
  const headers = new Headers(init.headers);
  const key = headers.get("x-idempotency-key") ?? uuid();
  headers.set("x-idempotency-key", key);
  if (typeof navigator !== "undefined" && navigator.onLine === false) return enqueue(url, { ...init, headers }, key);
  // Read the body now so it can still be queued if the network drops mid-request
  let res: Response;
  try {
    res = await f(input, { ...init, headers });
  } catch {
    set({ online: false });
    return enqueue(url, { ...init, headers }, key);
  }
  if (res.status === 502 || res.status === 503 || res.status === 504) return enqueue(url, { ...init, headers }, key);
  return res;
}

let flushing = false;
export async function flushOutbox(): Promise<void> {
  if (flushing || !realFetch || !idbAvailable()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  flushing = true;
  set({ syncing: true });
  let sent = 0;
  try {
    const ops = (await outboxAll<OutboxOp>()).sort((a, b) => a.createdAt - b.createdAt);
    const failures: Failure[] = [];
    for (const op of ops) {
      if (op.nextAt > Date.now()) break; // keep order: wait for the earlier one
      let res: Response;
      try {
        res = await realFetch(op.url, rebuild(op));
      } catch {
        op.attempts += 1;
        op.nextAt = Date.now() + Math.min(300000, 2000 * 2 ** op.attempts);
        op.lastError = "No connection";
        await outboxPut(op);
        set({ online: false });
        break;
      }
      if (res.ok) {
        await outboxDel(op.id);
        sent += 1;
        continue;
      }
      if (res.status === 401) {
        set({ needsSignIn: true });
        break;
      }
      if (res.status >= 500) {
        op.attempts += 1;
        op.nextAt = Date.now() + Math.min(300000, 2000 * 2 ** op.attempts);
        op.lastError = `Server error ${res.status}`;
        await outboxPut(op);
        break;
      }
      // 4xx: the server refused it. Drop it and tell the user why.
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      failures.push({ label: op.label, error: body.error ?? `Refused (${res.status})`, at: Date.now() });
      await outboxDel(op.id);
    }
    if (failures.length) {
      const next = [...failures, ...state.failures].slice(0, 20);
      set({ failures: next });
      await kvSet("failures", next).catch(() => undefined);
    }
  } finally {
    flushing = false;
    await refreshCount();
    set({ syncing: false });
    if (sent) {
      await markSynced();
      window.dispatchEvent(new Event("drp:logged"));
      window.dispatchEvent(new Event("drp:synced"));
    }
  }
}

export async function outboxList(): Promise<OutboxOp[]> {
  return idbAvailable() ? outboxAll<OutboxOp>().catch(() => []) : [];
}

export function installOffline() {
  if (typeof window === "undefined" || realFetch) return;
  realFetch = window.fetch.bind(window);
  window.fetch = wrapped as typeof fetch;
  const online = () => { set({ online: true }); void flushOutbox(); };
  window.addEventListener("online", online);
  window.addEventListener("offline", () => set({ online: false }));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void flushOutbox(); });
  setInterval(() => { if (state.outbox > 0) void flushOutbox(); }, 20000);
  if (idbAvailable()) {
    Promise.all([kvGet<number>("lastSynced"), kvGet<Conflict[]>("conflicts"), kvGet<Failure[]>("failures")])
      .then(([last, conflicts, failures]) => set({ lastSynced: last ?? null, conflicts: conflicts ?? [], failures: failures ?? [] }))
      .catch(() => undefined);
    void refreshCount().then(() => flushOutbox());
  }
  if (navigator.storage?.persisted) navigator.storage.persisted().then((p) => set({ persisted: p })).catch(() => undefined);
}

/** Ask the browser not to clear this site's storage (Chrome/Android grants it for installed apps; Safari may ignore it). */
export async function requestPersist(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    const already = await navigator.storage.persisted();
    const ok = already || (await navigator.storage.persist());
    set({ persisted: ok });
    return ok;
  } catch {
    return false;
  }
}

if (typeof window !== "undefined") installOffline();
