import type { Metadata } from "next";
import { SignupForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Create account · Project Blue Ridge Readiness" };

export default function SignupPage() {
  return <SignupForm />;
}
