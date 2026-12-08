"use client";

import { AuthGate, useProgress } from "@/components/progress-provider";

export function HouseholdGate({
  id,
  name,
  children,
}: {
  id: string;
  name: string;
  children: React.ReactNode;
}) {
  const { user, ready, logout } = useProgress();
  if (!ready) return <p className="px-5 py-16 text-lg">Opening the household…</p>;
  if (!user) return <AuthGate onSignedIn={() => undefined} householdId={id} householdName={name} />;
  if (user.householdId !== id) {
    return (
      <main className="mx-auto max-w-lg px-5 py-16">
        <h1 className="font-display text-4xl">Different household</h1>
        <p className="mt-3 text-lg">
          You are signed in as {user.username}. That account belongs to another household.
        </p>
        <button type="button" className="print-btn mt-4" onClick={() => void logout().then(() => window.location.reload())}>
          Sign out
        </button>
      </main>
    );
  }
  return children;
}
