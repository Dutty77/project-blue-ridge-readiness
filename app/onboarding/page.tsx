import type { Metadata } from "next";

export const instant = false;
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/onboarding-form";
import { memberFromRequest } from "@/lib/session";

export const metadata: Metadata = { title: "Your household · Project Blue Ridge Readiness" };

export default async function OnboardingPage() {
  const jar = await cookies();
  const session = jar.get("drp_session")?.value;
  const member = await memberFromRequest(
    new Request("http://localhost/onboarding", {
      headers: session ? { cookie: `drp_session=${session}` } : {},
    }),
  );
  if (!member) redirect("/login");
  if (member.onboardingComplete) redirect(`/h/${member.householdId}`);
  return <OnboardingForm />;
}
