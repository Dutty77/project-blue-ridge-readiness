import type { Metadata } from "next";
import { Suspense } from "react";
import { VerifyForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Confirm email · Project Blue Ridge Readiness" };

export default function VerifyPage() {
  return (
    <Suspense fallback={<p className="p-8 text-lg">Confirming…</p>}>
      <VerifyForm />
    </Suspense>
  );
}
