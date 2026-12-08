"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  useEffect(() => {
    if (!ready || !user || user.householdId !== id) return;
    if (user.onboardingComplete === false) router.replace("/onboarding");
    else if (!user.tier || user.tier === "none") router.replace("/upgrade");
  }, [ready, user, id, router]);
  if (!ready) return <p className="px-5 py-16 text-lg">Opening the household…</p>;
  if (id === "demo") {
    return (
      <>
        <p className="ribbon mx-5 mt-4 px-4 py-3 text-lg">
          Read-only sample household. Nothing you change here is saved. Create an account for your own lists.
        </p>
        {children}
      </>
    );
  }
  if (!user) return <AuthGate onSignedIn={() => undefined} householdId={id} householdName={name} />;
  if (user.householdId !== id) {
    return (
      <main className="mx-auto max-w-lg px-5 py-16">
        <h1 className="font-display text-4xl">Different household</h1>
        <p className="mt-3 text-lg">
          You are signed in as {user.email || user.username}. That account belongs to another household.
        </p>
        <p className="mt-3 text-lg">
          <a href={`/h/${user.householdId}`}>Open your household</a>
        </p>
        <button type="button" className="print-btn mt-4" onClick={() => void logout().then(() => window.location.reload())}>
          Sign out
        </button>
      </main>
    );
  }
  if (user.onboardingComplete === false) return <p className="px-5 py-16 text-lg">Setting up your household…</p>;
  if (!user.tier || user.tier === "none") return <p className="px-5 py-16 text-lg">Choose a plan to open this household.</p>;
  return children;
}
