"use client";

import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Invite = { id: string; email: string; createdAt: number; expiresAt: number; acceptedAt: number | null };

export function InvitePanel({ householdId }: { householdId: string }) {
  const [email, setEmail] = useState("");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function load() {
    const response = await fetch(`/api/households/${householdId}/invites`, { credentials: "include" });
    if (!response.ok) return;
    const body = (await response.json()) as { invites: Invite[] };
    setInvites(body.invites);
  }

  useEffect(() => {
    void load();
  }, [householdId]);

  async function send(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    const response = await fetch(`/api/households/${householdId}/invites`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const body = (await response.json()) as { error?: string; message?: string };
    setMessage(body.error ?? body.message ?? "Invite saved.");
    setPending(false);
    if (response.ok) {
      setEmail("");
      await load();
    }
  }

  return (
    <section className="paper-card p-6">
      <p className="eyebrow">Premium</p>
      <h1 className="font-display text-5xl text-[var(--green)]">Invite family</h1>
      <p className="mt-3 text-lg leading-relaxed">
        They sign in to this household. Their lists stay here and are not mixed with any other household. In this preview the invite link is printed in the server console.
      </p>
      <form onSubmit={send} className="mt-4 flex flex-wrap gap-3">
        <label className="min-w-64 flex-1 text-lg font-bold">
          Email
          <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-14 text-lg" />
        </label>
        <Button type="submit" className="mt-7 h-14" disabled={pending}>
          {pending ? "Sending…" : "Send invite"}
        </Button>
      </form>
      {message ? <p className="mt-3 text-lg">{message}</p> : null}
      {invites.length ? (
        <ul className="mt-6 space-y-2 text-lg">
          {invites.map((invite) => (
            <li key={invite.id}>
              {invite.email}
              {invite.acceptedAt ? " · joined" : " · waiting"}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 text-lg">No invites yet.</p>
      )}
    </section>
  );
}
