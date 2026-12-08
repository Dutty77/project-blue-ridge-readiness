import type { Metadata } from "next";
import { ForgotForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Reset password · Project Blue Ridge Readiness" };

export default function ForgotPage() {
  return <ForgotForm />;
}
