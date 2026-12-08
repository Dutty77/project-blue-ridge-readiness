"use client";

import { useCallback, useEffect, useState } from "react";
import { Icon, SignTitle } from "@/components/r4";
import { useLists } from "@/components/bundle";
import { prettyDate } from "@/lib/dates";
import type { HouseStanding, LeaderboardData } from "@/lib/leaderboard";
import { SCORING } from "@/lib/leaderboard-config";

type Payload = LeaderboardData & { you: string };

const MEDAL = ["🥇", "🥈", "🥉"];
const ordinal = (n: number, tied = false) => `${tied ? "T-" : ""}${n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`}`;
const pts = (n: number) => n.toLocaleString("en-US");

function Avatar({ house, size = 64 }: { house: HouseStanding; size?: number }) {
  return (
    <span
      className="lb-avatar"
      style={{ width: size, height: size, fontSize: house.dogs.length > 1 ? size * 0.36 : size * 0.5, background: house.color, letterSpacing: house.dogs.length > 1 ? 0 : undefined, paddingRight: 0 }}
      role="img"
      aria-label={`${house.mascot} dogs: ${house.dogs.map((d) => d.name).join(" and ")}`}
    >
      {house.dogs.map((d) => d.emoji).join("")}
    </span>
  );
}

function PrizeBanner({ data, byId }: { data: Payload; byId: Map<string, HouseStanding> }) {
  const { settings, phase } = data;
  const winner = data.winnerId ? byId.get(data.winnerId) : null;
  const end = prettyDate(settings.seasonEnd);
  const start = prettyDate(settings.seasonStart);
  const daysLeft = Math.max(0, Math.round((Date.parse(`${settings.seasonEnd}T00:00:00Z`) - Date.parse(`${data.today}T00:00:00Z`)) / 86_400_000));
  return (
    <section className="lb-prize" aria-label="Prize">
      <Icon name="trophy" className="lb-prize-ico" />
      <div className="lb-prize-body">
        <p className="lb-prize-kicker">{settings.seasonName}</p>
        <p className="lb-prize-text">{settings.prize}</p>
        <p className="lb-prize-note">
          {phase === "warmup"
            ? `Warm-up round. Points start counting ${start}. Until then these standings are practice.`
            : phase === "live"
              ? `Season ends ${end}. ${daysLeft} day${daysLeft === 1 ? "" : "s"} left. Highest points wins.`
              : winner
                ? `Season over. Winner: ${winner.name} ${winner.dogs.map((d) => d.emoji).join("")}`
                : "Season over."}
        </p>
      </div>
    </section>
  );
}

function Podium({ standings, you }: { standings: HouseStanding[]; you: string }) {
  if (standings.length && standings.every((s) => s.points.total === standings[0].points.total)) {
    return (
      <section aria-label="Starting line" className="lb-start paper-card">
        <div className="lb-start-row">
          {standings.map((house) => (
            <Avatar key={house.id} house={house} size={56} />
          ))}
        </div>
        <p className="lb-start-title">{standings[0].points.total === 0 ? "Everyone is at the starting line" : "Dead heat"}</p>
        <p className="lb-hint">{standings[0].points.total === 0 ? "Nobody has scored yet. Check a box on the weekly list, type a shelf count, or log a purchase to take the lead." : "Every house has the same points. The next box checked breaks the tie."}</p>
      </section>
    );
  }
  const top = standings.slice(0, 3);
  // 2nd, 1st, 3rd left to right, like a real podium
  const places = [top[1], top[0], top[2]].map((house, col) => (house ? { house, place: [2, 1, 3][col] } : null)).filter(Boolean) as Array<{ house: HouseStanding; place: number }>;
  return (
    <section aria-label="Podium" className="lb-podium">
      {places.map(({ house, place }) => (
        <div key={house.id} className={`lb-step lb-step-${place} ${house.id === you ? "lb-you" : ""}`}>
          <span className="lb-medal" aria-hidden="true">{MEDAL[house.rank - 1] ?? MEDAL[place - 1]}</span>
          <Avatar house={house} size={place === 1 ? 76 : 60} />
          <p className="lb-step-name">{house.name}</p>
          <p className="lb-step-pts">{pts(house.points.total)}<small> pts</small></p>
          <p className="lb-step-pct">{house.planPct}% of plan</p>
          <div className="lb-block"><span>{ordinal(house.rank, house.tied)}</span></div>
        </div>
      ))}
    </section>
  );
}

function HouseCard({ house, you }: { house: HouseStanding; you: string }) {
  const isYou = house.id === you;
  const { points } = house;
  const bonus = points.logging + points.streak + points.first;
  return (
    <li className={`lb-card paper-card ${isYou ? "lb-you" : ""}`}>
      <div className="lb-card-head">
        <span className="lb-rank">{house.tied ? `T${house.rank}` : house.rank}</span>
        <Avatar house={house} size={52} />
        <div className="lb-card-title">
          <h3>{house.name}{isYou ? <span className="lb-youtag">You</span> : null}</h3>
          <p>{house.mascot}</p>
        </div>
        <div className="lb-card-score">
          <strong>{pts(points.total)}</strong>
          <small>points</small>
        </div>
      </div>
      <div className="lb-bar" role="progressbar" aria-valuenow={house.planPct} aria-valuemin={0} aria-valuemax={100} aria-label={`${house.name} plan done`}>
        <span style={{ width: `${Math.max(house.planPct, house.planPct > 0 ? 1.5 : 0)}%`, background: house.color }} />
      </div>
      <p className="lb-bar-cap"><b>{house.planPct}%</b> of their own plan done · {pts(points.plan)} plan points{bonus ? ` + ${bonus} bonus` : ""}</p>
      <ul className="lb-cats">
        {house.categories.map((c) => (
          <li key={c.id}>
            <div><span>{c.label}</span><b>{c.pct}%</b></div>
            <div className="lb-bar sm"><span style={{ width: `${c.pct}%`, background: c.finished ? "var(--green-l)" : house.color }} /></div>
          </li>
        ))}
      </ul>
      {house.badges.length ? (
        <ul className="lb-badges" aria-label="Badges">
          {house.badges.map((b) => (
            <li key={b.id}><Icon name={b.icon} className="lb-badge-ico" />{b.label}</li>
          ))}
        </ul>
      ) : (
        <p className="lb-nobadge">No badges yet. Check a box or log a purchase to earn the first one.</p>
      )}
    </li>
  );
}

function Movers({ data }: { data: Payload }) {
  const rows = [...data.standings].sort((a, b) => (b.moved ?? -1) - (a.moved ?? -1) || b.itemsLogged - a.itemsLogged || a.rank - b.rank);
  const haveHistory = data.standings.some((s) => s.moved !== null);
  return (
    <section className="lb-section" aria-label="This week's movers">
      <h2 className="lb-h2">This week&apos;s movers</h2>
      <ul className="lb-movers">
        {rows.map((s) => (
          <li key={s.id} className="paper-card">
            <Avatar house={s} size={44} />
            <div>
              <p className="lb-mover-name">{s.name}</p>
              <p className="lb-mover-sub">
                {s.itemsLogged} item{s.itemsLogged === 1 ? "" : "s"} logged · {s.receiptsLogged} receipt{s.receiptsLogged === 1 ? "" : "s"} · {s.streakWeeks}-week streak
              </p>
            </div>
            {s.moved === null ? (
              <b className="lb-move up">
                {s.itemsLogged}
                <small>logged / 7 days</small>
              </b>
            ) : (
              <b className={`lb-move ${s.moved > 0 ? "up" : ""}`}>
                {s.moved > 0 ? "▲ +" : s.moved < 0 ? "▼ " : ""}{s.moved}
                <small>pts / 7 days</small>
              </b>
            )}
          </li>
        ))}
      </ul>
      {!haveHistory ? (
        <p className="lb-hint">
          Point changes show up once the board has a week of history{data.historyStartedOn ? ` (tracking began ${prettyDate(data.historyStartedOn)})` : ""}. Until then you see what each house logged in the last 7 days.
        </p>
      ) : null}
    </section>
  );
}

function Race({ data, you }: { data: Payload; you: string }) {
  const finish = prettyDate(data.settings.finishDate);
  return (
    <section className="lb-section" aria-label="Race to the finish line">
      <h2 className="lb-h2">Race to the {data.settings.finishDate.slice(0, 4)} finish line</h2>
      <div className="lb-race paper-card">
        <ul>
          {[...data.standings].map((s) => (
            <li key={s.id} className={s.id === you ? "lb-you" : ""}>
              <p className="lb-lane-name">{s.name} <b>{s.planPct}%</b></p>
              <div className="lb-lane">
                <span className="lb-pace" style={{ left: `${data.paceTodayPct}%` }} aria-hidden="true" />
                <span className="lb-runner" style={{ left: `${Math.min(s.planPct, 100)}%`, background: s.color }} aria-hidden="true">{s.dogs[0]?.emoji}</span>
                <span className="lb-flag" aria-hidden="true">🏁</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="lb-hint">
          The dashed line is where a house would be if it were exactly on schedule today ({data.paceTodayPct}%). Finish line: {finish}, {data.daysToFinish.toLocaleString("en-US")} days away.
        </p>
      </div>
    </section>
  );
}

function HowScoring() {
  return (
    <section className="lb-section" aria-label="How scoring works">
      <details className="lb-how paper-card" open>
        <summary>How scoring works</summary>
        <ol>
          <li><b>Main score: how much of your own plan is done.</b> Houses have different sizes, so everyone is measured against their own list. That is fair to a house of two and a house of three.</li>
          <li>Food, Health, Gear and Water each get a percent. A line counts by its price, so a $150 line matters more than a $3 line. A half-stocked line counts half. Items you mark &quot;Don&apos;t need&quot; are left out. A section only counts when your list has at least {SCORING.minCategoryItems} priced lines in it.</li>
          <li>Plan percent is the average of your sections. Every 1% is {SCORING.pointsPerPercent} points, so a finished plan is {pts(100 * SCORING.pointsPerPercent)} points.</li>
          <li><b>Bonus points:</b> +{SCORING.perItemLogged} for each different item logged in the last 7 days (up to {SCORING.maxItemsLogged}), +{SCORING.perReceipt} for each receipt sent in the last 7 days (up to {SCORING.maxReceipts}), +{SCORING.perStreakWeek} for each week in a row you check off something on the weekly list (up to {SCORING.maxStreakWeeks} weeks), and +{SCORING.firstToFinish} for being the first house to finish a whole section.</li>
          <li>Only percentages and points are shown here. Nobody sees what another house owns or needs.</li>
        </ol>
      </details>
    </section>
  );
}

export function LeaderboardView() {
  const { meta } = useLists();
  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    fetch("/api/leaderboard", { credentials: "include", cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Sign in to see the board." : "The board did not answer. Try again in a minute.");
        return (await r.json()) as Payload;
      })
      .then((body) => {
        setData(body);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
    const timer = window.setInterval(load, 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  const you = data?.you ?? meta.id;
  const byId = new Map((data?.standings ?? []).map((s) => [s.id, s] as const));
  return (
    <div className="lb">
      <SignTitle kicker="Leaderboard" title="The Race" sub="Six houses, one plan each. See who is furthest along." />
      {error && !data ? <p className="sign-panel p-4 text-lg">{error}</p> : null}
      {!data && !error ? <p className="text-lg">Counting the points…</p> : null}
      {data ? (
        <>
          <PrizeBanner data={data} byId={byId} />
          <Podium standings={data.standings} you={you} />
          <section className="lb-section" aria-label="All houses">
            <h2 className="lb-h2">Every house</h2>
            <ul className="lb-cards">
              {data.standings.map((s) => (
                <HouseCard key={s.id} house={s} you={you} />
              ))}
            </ul>
          </section>
          <Movers data={data} />
          <Race data={data} you={you} />
          <HowScoring />
        </>
      ) : null}
    </div>
  );
}
