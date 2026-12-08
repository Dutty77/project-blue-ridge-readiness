import { notFound } from "next/navigation";
import { LeaderboardView } from "@/components/leaderboard-view";
import { SHOW_LEADERBOARD } from "@/lib/flags";

export default function Page() {
  if (!SHOW_LEADERBOARD) notFound();
  return <LeaderboardView />;
}
