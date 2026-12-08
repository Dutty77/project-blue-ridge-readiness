import { TierLock } from "@/components/premium-lock";
import { InvitePanel } from "@/components/invite-panel";
import { hasFeature } from "@/lib/entitlements";
import { householdExists } from "@/lib/tenant";
import { notFound } from "next/navigation";

export default async function InvitePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "invites"))) {
    return <TierLock title="Invite family" householdId={id} feature="invites" detail="Premium lets other people sign in to this same household." />;
  }
  return <InvitePanel householdId={id} />;
}
