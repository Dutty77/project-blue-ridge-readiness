import { notFound } from "next/navigation";
import { LeaderboardRedirect } from "@/components/leaderboard-redirect";
import { SHOW_LEADERBOARD } from "@/lib/flags";

export default function Page() {
  if (!SHOW_LEADERBOARD) notFound();
  return <LeaderboardRedirect />;
}
