"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** /leaderboard sends a signed-in family to its own Leaderboard tab. Anyone else is pointed at their house. */
export function LeaderboardRedirect() {
  const [state, setState] = useState<"loading" | "out">("loading");
  useEffect(() => {
    fetch("/api/auth/me", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        const id = body?.user?.householdId;
        if (id) window.location.replace(`/h/${id}/leaderboard`);
        else setState("out");
      })
      .catch(() => setState("out"));
  }, []);
  return (
    <main className="mx-auto max-w-lg px-5 py-16">
      <h1 className="font-display text-4xl">Leaderboard</h1>
      {state === "loading" ? (
        <p className="mt-3 text-lg">Finding your house…</p>
      ) : (
        <p className="mt-3 text-lg">
          Sign in to your house first, then open the Leaderboard tab. <Link className="font-semibold underline" href="/">Pick your house</Link>.
        </p>
      )}
    </main>
  );
}
