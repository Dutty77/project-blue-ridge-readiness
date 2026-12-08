import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Sign in · Project Blue Ridge Readiness" };

export default function LoginPage() {
  return (
    <Suspense fallback={<p className="p-8 text-lg">Opening sign in…</p>}>
      <LoginForm />
    </Suspense>
  );
}
