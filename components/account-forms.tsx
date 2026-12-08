"use client";

import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ScriptTitle, WaxSeal } from "@/components/r4";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type PublicUser = { householdId: string; onboardingComplete?: boolean; email?: string; tier?: string };

function Shell({ kicker, children }: { kicker: string; children: ReactNode }) {
  return (
    <div>
      <nav className="nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <a className="brand !block" href="/">
            Project Blue Ridge Readiness
          </a>
          <ul style={{ justifyContent: "flex-end" }}>
            <li>
              <a className="l" href="/">
                <small>←</small>Home
              </a>
            </li>
          </ul>
        </div>
      </nav>
      <main className="band cream from-green" style={{ minHeight: "calc(100vh - 56px)", paddingTop: "calc(var(--tear) + 150px)" }}>
        <WaxSeal />
        <div className="in" style={{ maxWidth: 560 }}>
          <p className="eyebrow text-center">{kicker}</p>
          <ScriptTitle className="small mx-auto text-center" />
          {children}
        </div>
      </main>
    </div>
  );
}

function afterAuth(user: PublicUser) {
  if (!user.onboardingComplete) window.location.href = "/onboarding";
  else if (!user.tier || user.tier === "none") window.location.href = "/upgrade";
  else window.location.href = `/h/${user.householdId}`;
}

export function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    fetch("/api/auth/providers")
      .then((r) => r.json())
      .then((body: { google?: boolean }) => setGoogle(Boolean(body.google)))
      .catch(() => setGoogle(false));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/api/auth/signup", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = (await response.json()) as { error?: string; user?: PublicUser };
    if (!response.ok || !body.user) {
      setError(body.error ?? "Could not create the account.");
      setPending(false);
      return;
    }
    afterAuth(body.user);
  }

  return (
    <Shell kicker="Create account">
      <p className="mt-4 text-center text-xl leading-relaxed">
        Email and a password. You get your own household. In this preview the confirmation link is printed in the server console.
      </p>
      <form onSubmit={submit} className="paper-card mt-6 p-5">
        <label className="block text-lg font-bold" htmlFor="email">
          Email
        </label>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-14 text-lg" />
        <label className="mt-3 block text-lg font-bold" htmlFor="password">
          Password
        </label>
        <Input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-14 text-lg" />
        {error ? <p className="mt-3 text-lg font-bold text-[var(--copper-d)]">{error}</p> : null}
        <Button type="submit" className="mt-5 h-14 w-full text-lg" disabled={pending}>
          {pending ? "One moment…" : "Create account"}
        </Button>
        {google ? (
          <a className="print-btn mt-3 block text-center" href="/api/auth/google">
            Continue with Google
          </a>
        ) : (
          <p className="mt-3 text-base">Google sign-in is off until GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set.</p>
        )}
        <p className="mt-4 text-base">
          Already have an account? <Link href="/login">Sign in</Link>
        </p>
      </form>
    </Shell>
  );
}

export function LoginForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(params.get("error") ?? "");
  const [pending, setPending] = useState(false);
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    fetch("/api/auth/providers")
      .then((r) => r.json())
      .then((body: { google?: boolean }) => setGoogle(Boolean(body.google)))
      .catch(() => setGoogle(false));
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const body = (await response.json()) as { error?: string; user?: PublicUser };
    if (!response.ok || !body.user) {
      setError(body.error ?? "Could not sign in.");
      setPending(false);
      return;
    }
    afterAuth(body.user);
  }

  return (
    <Shell kicker="Sign in">
      <p className="mt-4 text-center text-xl leading-relaxed">Use the email and password for your household.</p>
      <form onSubmit={submit} className="paper-card mt-6 p-5">
        <label className="block text-lg font-bold" htmlFor="email">
          Email
        </label>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-14 text-lg" />
        <label className="mt-3 block text-lg font-bold" htmlFor="password">
          Password
        </label>
        <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-14 text-lg" />
        {error ? <p className="mt-3 text-lg font-bold text-[var(--copper-d)]">{error}</p> : null}
        <Button type="submit" className="mt-5 h-14 w-full text-lg" disabled={pending}>
          {pending ? "One moment…" : "Sign in"}
        </Button>
        {google ? (
          <a className="print-btn mt-3 block text-center" href="/api/auth/google">
            Continue with Google
          </a>
        ) : null}
        <p className="mt-4 text-base">
          <Link href="/forgot">Forgot password</Link>
          {" · "}
          <Link href="/signup">Create an account</Link>
        </p>
      </form>
    </Shell>
  );
}

export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const response = await fetch("/api/auth/forgot", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const body = (await response.json()) as { message?: string };
    setMessage(body.message ?? "Check the server console for the reset link.");
    setPending(false);
  }

  return (
    <Shell kicker="Reset password">
      <p className="mt-4 text-center text-xl leading-relaxed">
        We do not say whether the email is on file. In this preview the reset link is printed in the server console.
      </p>
      <form onSubmit={submit} className="paper-card mt-6 p-5">
        <label className="block text-lg font-bold" htmlFor="email">
          Email
        </label>
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-14 text-lg" />
        {message ? <p className="mt-3 text-lg">{message}</p> : null}
        <Button type="submit" className="mt-5 h-14 w-full text-lg" disabled={pending}>
          {pending ? "One moment…" : "Send reset link"}
        </Button>
      </form>
    </Shell>
  );
}

export function ResetForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError("");
    const response = await fetch("/api/auth/reset", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    const body = (await response.json()) as { error?: string; user?: PublicUser };
    if (!response.ok || !body.user) {
      setError(body.error ?? "Could not reset the password.");
      setPending(false);
      return;
    }
    afterAuth(body.user);
  }

  return (
    <Shell kicker="Choose a new password">
      <form onSubmit={submit} className="paper-card mt-6 p-5">
        <label className="block text-lg font-bold" htmlFor="password">
          New password
        </label>
        <Input id="password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 h-14 text-lg" />
        {error ? <p className="mt-3 text-lg font-bold text-[var(--copper-d)]">{error}</p> : null}
        <Button type="submit" className="mt-5 h-14 w-full text-lg" disabled={pending || !token}>
          {pending ? "One moment…" : "Save password"}
        </Button>
        {!token ? <p className="mt-3 text-base">This page needs the token from the reset link.</p> : null}
      </form>
    </Shell>
  );
}

export function VerifyForm() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [message, setMessage] = useState(token ? "Confirming…" : "This page needs the token from the confirmation link.");
  const router = useRouter();
  useEffect(() => {
    if (!token) return;
    let alive = true;
    fetch("/api/auth/verify", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const body = (await response.json()) as { error?: string; user?: PublicUser };
        if (!alive) return;
        if (!response.ok || !body.user) {
          setMessage(body.error ?? "That link did not work.");
          return;
        }
        setMessage("Email confirmed.");
        router.replace(body.user.onboardingComplete ? `/h/${body.user.householdId}` : "/onboarding");
      })
      .catch(() => {
        if (alive) setMessage("Could not reach the server.");
      });
    return () => {
      alive = false;
    };
  }, [token, router]);
  return (
    <Shell kicker="Confirm email">
      <p className="paper-card mt-6 p-5 text-lg">{message}</p>
    </Shell>
  );
}
