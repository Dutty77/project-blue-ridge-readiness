"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";

function AcceptInvite() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [message, setMessage] = useState(token ? "" : "This page needs the token from the invite link.");
  const [pending, setPending] = useState(false);

  async function accept() {
    setPending(true);
    setMessage("");
    const response = await fetch("/api/invites/accept", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const body = (await response.json()) as { error?: string; user?: { householdId: string } };
    if (!response.ok || !body.user) {
      setMessage(body.error ?? "Could not join.");
      setPending(false);
      return;
    }
    window.location.href = `/h/${body.user.householdId}`;
  }

  return (
    <main className="band cream from-green" style={{ minHeight: "70vh", paddingTop: "calc(var(--tear) + 140px)" }}>
      <div className="in" style={{ maxWidth: 560 }}>
        <p className="eyebrow">Premium</p>
        <h1 className="font-display text-5xl text-[var(--green)]">Join this household</h1>
        <p className="mt-3 text-lg">Sign in with the invited email, then accept. You will share that household's lists and nothing else.</p>
        {message ? <p className="mt-4 text-lg font-bold">{message}</p> : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <Button type="button" className="h-14" disabled={!token || pending} onClick={() => void accept()}>
            {pending ? "Joining…" : "Accept invite"}
          </Button>
          <Link className="print-btn" href={token ? `/login?next=/invite?token=${encodeURIComponent(token)}` : "/login"}>
            Sign in
          </Link>
          <Link className="print-btn sage" href={token ? `/signup?invite=${encodeURIComponent(token)}` : "/signup"}>
            Create account
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function InviteAcceptPage() {
  return (
    <Suspense fallback={<p className="p-8 text-lg">Opening the invite…</p>}>
      <AcceptInvite />
    </Suspense>
  );
}
