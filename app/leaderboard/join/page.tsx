import { LeaderboardJoin } from "@/components/leaderboard-join";

export const instant = false;

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string; token?: string }> }) {
  const params = await searchParams;
  return <LeaderboardJoin code={params.code ?? ""} token={params.token ?? ""} />;
}
