import { notFound } from "next/navigation";
import { LeaderboardView } from "@/components/leaderboard-view";
import { TierLock } from "@/components/premium-lock";
import { hasFeature } from "@/lib/entitlements";
import { SHOW_LEADERBOARD } from "@/lib/flags";
import { householdExists } from "@/lib/tenant";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  if (!SHOW_LEADERBOARD) notFound();
  const { id } = await params;
  if (!(await householdExists(id))) notFound();
  if (!(await hasFeature(id, "leaderboard"))) {
    return (
      <TierLock
        title="Leaderboard"
        householdId={id}
        feature="leaderboard"
        detail="Plus lets this household create a private leaderboard and invite other households. They see a display name and progress only."
      />
    );
  }
  return <LeaderboardView householdId={id} />;
}
