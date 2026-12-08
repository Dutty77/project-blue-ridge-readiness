"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Icon, SignTitle } from "@/components/r4";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { prettyDate } from "@/lib/dates";
import { SCORING } from "@/lib/leaderboard-config";

type Standing = {
  displayName: string;
  you: boolean;
  rank: number;
  tied: boolean;
  planPct: number;
  categories: Array<{ id: string; label: string; pct: number }>;
  streakWeeks: number;
  points: number;
  moved: number | null;
  movedPct: number | null;
  itemsLogged: number;
  color: string;
};

type RosterEntry = { displayName: string; role: string; you: boolean; onBoard: boolean; key?: string };

type Board = {
  group: { id: string; name: string; inviteCode: string; youAreCreator: boolean; yourDisplayName: string };
  standings: Standing[];
  roster: RosterEntry[];
  paceTodayPct: number;
  daysToFinish: number;
  finishDate: string;
  seasonName: string;
  historyStartedOn: string | null;
};

type GroupSummary = { id: string; name: string; displayName: string; role: string };

const MEDAL = ["🥇", "🥈", "🥉"];
const ordinal = (n: number, tied = false) => `${tied ? "T-" : ""}${n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`}`;

function Avatar({ house, size = 64 }: { house: Standing; size?: number }) {
  return (
    <span className="lb-avatar" style={{ width: size, height: size, fontSize: size * 0.42, background: house.color }} role="img" aria-label={house.displayName}>
      {house.displayName.slice(0, 1).toUpperCase()}
    </span>
  );
}

function Podium({ standings }: { standings: Standing[] }) {
  if (!standings.length) return null;
  if (standings.every((house) => house.points === standings[0].points)) {
    return (
      <section aria-label="Starting line" className="lb-start paper-card">
        <div className="lb-start-row">
          {standings.map((house) => (
            <Avatar key={`${house.rank}-${house.displayName}`} house={house} size={56} />
          ))}
        </div>
        <p className="lb-start-title">{standings[0].points === 0 ? "Everyone is at the starting line" : "Dead heat"}</p>
        <p className="lb-hint">Only a display name and progress are shown. Inventory, notes, location, and receipts stay in each household.</p>
      </section>
    );
  }
  const top = standings.slice(0, 3);
  const places = [top[1], top[0], top[2]].map((house, col) => (house ? { house, place: [2, 1, 3][col] } : null)).filter(Boolean) as Array<{ house: Standing; place: number }>;
  return (
    <section aria-label="Podium" className="lb-podium">
      {places.map(({ house, place }) => (
        <div key={`${house.rank}-${house.displayName}`} className={`lb-step lb-step-${place} ${house.you ? "lb-you" : ""}`}>
          <span className="lb-medal" aria-hidden="true">{MEDAL[house.rank - 1] ?? MEDAL[place - 1]}</span>
          <Avatar house={house} size={place === 1 ? 76 : 60} />
          <p className="lb-step-name">{house.displayName}</p>
          <p className="lb-step-pts">{house.points.toLocaleString("en-US")}<small> pts</small></p>
          <p className="lb-step-pct">{house.planPct}% of plan</p>
          <div className="lb-block"><span>{ordinal(house.rank, house.tied)}</span></div>
        </div>
      ))}
    </section>
  );
}

function HouseCard({ house }: { house: Standing }) {
  return (
    <li className={`lb-card paper-card ${house.you ? "lb-you" : ""}`}>
      <div className="lb-card-head">
        <span className="lb-rank">{house.tied ? `T${house.rank}` : house.rank}</span>
        <Avatar house={house} size={52} />
        <div className="lb-card-title">
          <h3>{house.displayName}{house.you ? <span className="lb-youtag">You</span> : null}</h3>
          <p>{house.streakWeeks}-week streak</p>
        </div>
        <div className="lb-card-score">
          <strong>{house.points.toLocaleString("en-US")}</strong>
          <small>points</small>
        </div>
      </div>
      <div className="lb-bar" role="progressbar" aria-valuenow={house.planPct} aria-valuemin={0} aria-valuemax={100} aria-label={`${house.displayName} plan done`}>
        <span style={{ width: `${Math.max(house.planPct, house.planPct > 0 ? 1.5 : 0)}%`, background: house.color }} />
      </div>
      <p className="lb-bar-cap"><b>{house.planPct}%</b> of their own plan done</p>
      <ul className="lb-cats">
        {house.categories.map((category) => (
          <li key={category.id}>
            <div><span>{category.label}</span><b>{category.pct}%</b></div>
            <div className="lb-bar sm"><span style={{ width: `${category.pct}%`, background: house.color }} /></div>
          </li>
        ))}
      </ul>
    </li>
  );
}

export function LeaderboardView({ householdId }: { householdId: string }) {
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const [name, setName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  const loadGroups = useCallback(async () => {
    const response = await fetch("/api/leaderboard/groups", { credentials: "include", cache: "no-store" });
    if (!response.ok) return;
    const body = (await response.json()) as { groups: GroupSummary[] };
    setGroups(body.groups);
  }, []);

  const openGroup = useCallback(async (id: string) => {
    const response = await fetch(`/api/leaderboard/groups/${id}`, { credentials: "include", cache: "no-store" });
    const body = (await response.json()) as Board & { error?: string };
    if (!response.ok) {
      setMessage(body.error ?? "That leaderboard could not be opened.");
      return;
    }
    setBoard(body);
    setDisplayName(body.group.yourDisplayName);
    setMessage("");
  }, []);

  useEffect(() => {
    void loadGroups();
  }, [loadGroups]);

  async function createGroup() {
    setPending(true);
    setMessage("");
    const response = await fetch("/api/leaderboard/groups", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, displayName }),
    });
    const body = (await response.json()) as { error?: string; group?: { id: string } };
    setPending(false);
    if (!response.ok || !body.group) {
      setMessage(body.error ?? "Could not create the leaderboard.");
      return;
    }
    setName("");
    await loadGroups();
    await openGroup(body.group.id);
  }

  async function saveName() {
    if (!board) return;
    const response = await fetch(`/api/leaderboard/groups/${board.group.id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName }),
    });
    const body = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage(body.error ?? "Could not save the display name.");
      return;
    }
    await openGroup(board.group.id);
  }

  async function sendInvite() {
    if (!board) return;
    setPending(true);
    const response = await fetch(`/api/leaderboard/groups/${board.group.id}/invite`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const body = (await response.json()) as { error?: string; message?: string };
    setPending(false);
    setMessage(body.error ?? body.message ?? "Invite saved.");
    if (response.ok) setEmail("");
  }

  async function leave() {
    if (!board) return;
    await fetch(`/api/leaderboard/groups/${board.group.id}`, { method: "DELETE", credentials: "include" });
    setBoard(null);
    await loadGroups();
  }

  async function remove(key: string) {
    if (!board) return;
    await fetch(`/api/leaderboard/groups/${board.group.id}/members?household=${encodeURIComponent(key)}`, { method: "DELETE", credentials: "include" });
    await openGroup(board.group.id);
  }

  const joinLink = board ? `${typeof window === "undefined" ? "" : window.location.origin}/leaderboard/join?code=${board.group.inviteCode}` : "";

  return (
    <div className="lb">
      <SignTitle kicker="Leaderboard" title="Your groups" sub="Opt in with other households. They see a display name and progress, nothing else." />
      {message ? <p className="sign-panel p-4 text-lg">{message}</p> : null}
      {!board ? (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="paper-card p-5">
            <h2 className="font-display text-4xl text-[var(--green)]">Create a group</h2>
            <label className="mt-3 block text-lg font-bold" htmlFor="board-name">Group name</label>
            <Input id="board-name" value={name} onChange={(event) => setName(event.target.value)} className="mt-1 h-12 text-lg" placeholder="Neighborhood" />
            <label className="mt-3 block text-lg font-bold" htmlFor="board-display">Your display name</label>
            <Input id="board-display" value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-1 h-12 text-lg" placeholder="A name that is not your real name" />
            <Button type="button" className="mt-4 h-12" disabled={pending} onClick={() => void createGroup()}>Create leaderboard</Button>
          </section>
          <section className="paper-card p-5">
            <h2 className="font-display text-4xl text-[var(--green)]">Your groups</h2>
            {groups.length ? (
              <ul className="mt-3 space-y-2 text-lg">
                {groups.map((group) => (
                  <li key={group.id}>
                    <button type="button" className="font-bold underline" onClick={() => void openGroup(group.id)}>{group.name}</button>
                    <span> · shown as {group.displayName}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-lg">No groups yet. Create one, or open an invite link from another household.</p>
            )}
            <p className="mt-4 text-base"><Link href="/leaderboard/join">Join with a code</Link></p>
          </section>
        </div>
      ) : (
        <>
          <p className="text-lg"><button type="button" className="underline" onClick={() => setBoard(null)}>All groups</button> · {board.group.name}</p>
          <section className="paper-card mt-4 p-5" aria-label="Invite households">
            <h2 className="font-display text-4xl text-[var(--green)]">Invite another household</h2>
            <p className="mt-2 text-lg">Share code <b>{board.group.inviteCode}</b>. Link: {joinLink}</p>
            <p className="text-base">They can join only on Plus or Premium. A Basic household is asked to upgrade, and a canceled plan is hidden until it comes back.</p>
            <form className="mt-3 flex flex-wrap gap-3" onSubmit={(event) => { event.preventDefault(); void sendInvite(); }}>
              <label className="min-w-64 flex-1 text-lg font-bold">
                Email
                <Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-12 text-lg" />
              </label>
              <Button type="submit" className="mt-7 h-12" disabled={pending}>Send invite</Button>
            </form>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <label className="text-lg font-bold">
                Display name on this board
                <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} className="mt-1 h-12 text-lg" />
              </label>
              <Button type="button" variant="outline" className="h-12" onClick={() => void saveName()}>Save name</Button>
              <Button type="button" variant="outline" className="h-12" onClick={() => void leave()}>Leave group</Button>
            </div>
            {board.group.youAreCreator && board.roster.some((entry) => !entry.you) ? (
              <ul className="mt-4 space-y-2 text-lg">
                {board.roster.filter((entry) => !entry.you).map((entry) => (
                  <li key={entry.key ?? entry.displayName}>
                    {entry.displayName}{entry.onBoard ? "" : " · hidden until they upgrade"}
                    {entry.key ? <button type="button" className="ml-3 underline" onClick={() => void remove(entry.key!)}>Remove</button> : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
          <p className="lb-prize-kicker mt-6">{board.seasonName}</p>
          <Podium standings={board.standings} />
          <section className="lb-section" aria-label="Standings">
            <h2 className="lb-h2">Every household</h2>
            <ul className="lb-cards">
              {board.standings.map((house) => (
                <HouseCard key={`${house.rank}-${house.displayName}`} house={house} />
              ))}
            </ul>
          </section>
          <section className="lb-section" aria-label="Recent progress">
            <h2 className="lb-h2">Recent progress</h2>
            <ul className="lb-movers">
              {board.standings.map((house) => (
                <li key={`${house.rank}-${house.displayName}`} className="paper-card">
                  <Avatar house={house} size={44} />
                  <div>
                    <p className="lb-mover-name">{house.displayName}</p>
                    <p className="lb-mover-sub">{house.itemsLogged} item{house.itemsLogged === 1 ? "" : "s"} logged in 7 days · {house.streakWeeks}-week streak</p>
                  </div>
                  <b className={`lb-move ${(house.moved ?? 0) > 0 ? "up" : ""}`}>
                    {house.moved === null ? house.planPct : house.moved > 0 ? `▲ +${house.moved}` : house.moved}
                    <small>{house.moved === null ? "% ready" : "pts / 7 days"}</small>
                  </b>
                </li>
              ))}
            </ul>
            {board.historyStartedOn ? <p className="lb-hint">Point changes use history since {prettyDate(board.historyStartedOn)}.</p> : null}
          </section>
          <section className="lb-section" aria-label="How scoring works">
            <details className="lb-how paper-card">
              <summary>How scoring works</summary>
              <ol>
                <li><b>Each household is scored on its own list.</b> Every 1% is {SCORING.pointsPerPercent} points.</li>
                <li>Food, Health, Gear, and Water are separate percents. A section counts when it has at least {SCORING.minCategoryItems} lines.</li>
                <li>Streaks and recent logging add a small bonus. Nobody sees another household&apos;s items, notes, location, people, or receipts.</li>
                <li>Finish line: {prettyDate(board.finishDate)}, {board.daysToFinish.toLocaleString("en-US")} days away. On pace today is {board.paceTodayPct}%.</li>
              </ol>
            </details>
          </section>
        </>
      )}
      <p className="mt-6 text-base"><Link href={`/h/${householdId}`}>Back to the household</Link></p>
    </div>
  );
}
