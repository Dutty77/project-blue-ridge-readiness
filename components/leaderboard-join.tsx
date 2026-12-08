"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LeaderboardJoin({ code: initialCode, token }: { code: string; token: string }) {
  const [code, setCode] = useState(initialCode);
  const [displayName, setDisplayName] = useState("");
  const [message, setMessage] = useState("");
  const [groupId, setGroupId] = useState("");
  const [pending, setPending] = useState(false);

  async function join() {
    setPending(true);
    setMessage("");
    const response = await fetch("/api/leaderboard/join", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code: token ? undefined : code, token: token || undefined, displayName }),
    });
    const body = (await response.json()) as { error?: string; group?: { id: string; name: string } };
    setPending(false);
    if (!response.ok || !body.group) {
      setMessage(body.error ?? "Could not join.");
      return;
    }
    setGroupId(body.group.id);
    setMessage(`You joined ${body.group.name}.`);
  }

  return (
    <main className="band cream from-green" style={{ minHeight: "80vh", paddingTop: "calc(var(--tear) + 120px)" }}>
      <div className="in" style={{ maxWidth: 640 }}>
        <p className="eyebrow">Leaderboard</p>
        <h1 className="font-display text-6xl text-[var(--green)]">Join a group</h1>
        <p className="mt-3 text-xl">Plus or Premium is required. A Basic household is sent to the plans page. The board shows a display name and progress only.</p>
        <form className="paper-card mt-6 p-5" onSubmit={(event) => { event.preventDefault(); void join(); }}>
          {token ? <p className="text-lg">This invite link is for the signed-in email.</p> : (
            <>
              <label className="block text-lg font-bold" htmlFor="join-code">Invite code</label>
              <Input id="join-code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} className="mt-1 h-14 text-lg" />
            </>
          )}
          <label className="mt-3 block text-lg font-bold" htmlFor="join-name">Display name</label>
          <Input id="join-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-1 h-14 text-lg" placeholder="Not your real name" />
          <Button type="submit" className="mt-4 h-14" disabled={pending}>{pending ? "Joining…" : "Join"}</Button>
          {message ? <p className="mt-3 text-lg font-bold">{message}</p> : null}
          {message.includes("Plus") ? <p className="mt-2 text-lg"><Link href="/upgrade">See plans</Link></p> : null}
        </form>
        {groupId ? <p className="mt-4 text-lg"><Link href="/leaderboard">Open the leaderboard</Link></p> : null}
      </div>
    </main>
  );
}
