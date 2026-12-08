import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "New password · Project Blue Ridge Readiness" };

export default function ResetPage() {
  return (
    <Suspense fallback={<p className="p-8 text-lg">Opening the reset link…</p>}>
      <ResetForm />
    </Suspense>
  );
}
