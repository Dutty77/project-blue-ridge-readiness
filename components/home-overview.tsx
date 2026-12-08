"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLists } from "@/components/bundle";
import { SHOW_LEADERBOARD, SHOW_PLANNER } from "@/lib/flags";
import { useProgress } from "@/components/progress-provider";
import { useHidden } from "@/components/hidden";
import { stillNeeded } from "@/components/deals-view";
import { Icon, Photo, ScriptTitle, WaxSeal } from "@/components/r4";
import { SpreadsheetButton } from "@/components/spreadsheet-button";
import { Notices, useHelpUnread } from "@/components/site-chrome";
import { Countdown } from "@/components/countdown";
import { BoughtButton } from "@/components/bought";
import { JustAdded } from "@/components/just-added";
import { HomeView } from "@/components/home-view";
import { SpaceSection } from "@/components/space-section";
import { nyToday, prettyDate, weekForDate } from "@/lib/dates";
import { money } from "@/lib/format";
import type { DealView } from "@/lib/deals";

const lineIcon = (name: string, health = false) => {
  if (health) return "aidtin";
  if (/water|drink|juice/i.test(name)) return "drop";
  if (/can|tuna|soup|bean|veg|meat|chicken|salmon/i.test(name)) return "can";
  if (/fruit|apple|pouch|jam|honey/i.test(name)) return "jar";
  return "sack";
};

export function HomeOverview({ deals, dealsUpdatedAt }: { deals: DealView[]; dealsUpdatedAt: number | null }) {
  const { meta, gear, weeklyFood, weeklyHealth } = useLists();
  const { isChecked, have } = useProgress();
  const { isHidden } = useHidden();
  const unread = useHelpUnread();
  const base = `/h/${meta.id}`;
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(nyToday()), []);
  const { week, phase } = weekForDate(today ?? "2026-12-04");

  const matches = deals.filter((d) => stillNeeded(d, isChecked, have, isHidden));
  const best = [...(matches.length ? matches : deals)]
    .filter((d) => d.price !== null)
    .sort((a, b) => (Number(b.regularPrice ?? 0) - Number(b.price ?? 0)) - (Number(a.regularPrice ?? 0) - Number(a.price ?? 0)))
    .slice(0, 3);
  const hasLivestock = Boolean((gear as { livestock?: unknown } | null)?.livestock);
  const gearHasItems = Boolean(gear && Array.isArray((gear as { categories?: unknown[] }).categories) && (gear as { categories: unknown[] }).categories.length);
  const updated = dealsUpdatedAt
    ? new Date(dealsUpdatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" })
    : null;

  // this week's lines, minus anything marked "Don't need"
  const foodWeek = weeklyFood.weeks.find((w) => w.week === week) ?? weeklyFood.weeks[0];
  const healthWeek = weeklyHealth.weeks.find((w) => w.week === week) ?? weeklyHealth.weeks[0];
  const foodLines = foodWeek.items.filter((i) => !isHidden(`food:${i.key}`));
  const healthLines = healthWeek.items.filter((i) => !isHidden(`health:${i.key}`));
  const sum = (items: Array<{ cost: number }>) => Math.round(items.reduce((s, i) => s + Number(i.cost || 0), 0) * 100) / 100;
  const foodCost = foodLines.length === foodWeek.items.length ? foodWeek.est_cost : sum(foodLines);
  const healthCost = healthLines.length === healthWeek.items.length ? healthWeek.est_cost : sum(healthLines);
  const cards = [
    ...foodLines.slice(0, 6).map((i) => ({ ...i, health: false })),
    ...healthLines.slice(0, Math.max(0, 6 - foodLines.slice(0, 6).length)).map((i) => ({ ...i, health: true })),
  ];
  const budget = Number(meta.foodBudget) || 50;

  // the next few weeks as a timeline
  const maxWeek = weeklyFood.weeks.length || 52;
  const upcoming = weeklyFood.weeks.filter((w) => w.week >= week && w.week < week + 6);

  const tiles: Array<{ href: string; icon: string; title: string; cap: string; count?: number }> = [
    { href: `${base}/week`, icon: "cal", title: "This week", cap: "Food and health shopping lists" },
    { href: `${base}/inventory`, icon: "jar", title: "Inventory", cap: "What is on the shelf" },
    { href: `${base}#space`, icon: "sack", title: "Space you'll need", cap: "How much room the stockpile takes" },
    { href: `${base}/health`, icon: "aidtin", title: "Health & Medicine", cap: "First aid, medicine, hygiene" },
    ...(gearHasItems ? [{ href: `${base}/gear`, icon: "axe", title: "Gear", cap: "Tools, water, cooking, camp" }] : []),
    { href: `${base}/power`, icon: "plug", title: "Power", cap: "Light, batteries, generators" },
    ...(SHOW_PLANNER ? [{ href: `${base}/power-planner`, icon: "bolt", title: "Plan your blackout power", cap: "A few questions, then what to buy" }] : []),
    { href: `${base}/defense`, icon: "shield", title: "Hunting & Defense", cap: "Safe storage first, then field gear" },
    { href: `${base}/seeds`, icon: "seeds", title: "Seed Bank", cap: "Seeds, trees and bushes for your region" },
    ...(hasLivestock ? [{ href: `${base}/livestock`, icon: "chicken", title: "Livestock", cap: "Flock and hive supplies" }] : []),
    ...(meta.hasDog ? [{ href: `${base}/dog`, icon: "bone", title: "Pets", cap: String(meta.pets) }] : []),
    { href: `${base}/add`, icon: "receipt", title: "I bought stuff", cap: "Scan a receipt, snap or type it" },
    ...(SHOW_LEADERBOARD ? [{ href: `${base}/leaderboard`, icon: "trophy", title: "Leaderboard", cap: "Which house is furthest along?" }] : []),
    { href: `${base}/help`, icon: "help", title: "Ask for help", cap: unread ? `${unread} new answer${unread > 1 ? "s" : ""}` : "Questions answered nightly", count: unread || undefined },
    { href: `${base}/profile`, icon: "kit", title: "Profile", cap: "Tailor the lists to your home" },
    { href: `${base}/search`, icon: "search", title: "Search", cap: "Find anything on every list" },
  ];
  const fillers = [
    { href: `${base}/stores`, icon: "sack", title: "Stores", cap: "Where to shop near you" },
    { href: `${base}/meals`, icon: "skillet", title: "Meals", cap: "What the food makes" },
    { href: `${base}/photos`, icon: "camera", title: "Photos", cap: "Shelf photos for your household" },
  ];
  while (tiles.length % 4 !== 0 && fillers.length) tiles.push(fillers.shift()!);
  const people = [meta.people, meta.hasDog ? meta.pets : ""].filter(Boolean).map((t) => `${String(t).replace(/\.+$/, "")}.`).join(" ");
  const city = String(meta.place).split(",")[0];

  return (
    <div>
      {/* hero */}
      <header className="hero to-green" id="top">
        <div className="title-wrap">
          <ScriptTitle />
          <p className="names">{meta.name}</p>
          <p className="where">
            <Icon name="compass" />
            {meta.place}
          </p>
          <p className="people">{people}</p>
          <div className="hero-actions">
            <BoughtButton />
            <Link href={`${base}/week`} className="print-btn alt">This week&apos;s list</Link>
          </div>
        </div>
        <div className="hero-photo">
          {/* The extra CSS sun was removed on purpose; this photo already has a sky. */}
          <Photo name="hero-sunrise" variant="wide" priority alt="Sun rising over layered Blue Ridge ridgelines" />
        </div>
      </header>
      <div className="band green cap-band">
        <div className="in">
          <Icon name="mountain" className="peak" />
          <p>Our year of preparing</p>
          <small>{meta.relation ? `${meta.relation} · ` : ""}Week 1 starts Jan 1, 2027</small>
        </div>
      </div>

      {/* welcome with the wax seal */}
      <section className="band cream from-green welcome" id="welcome">
        <WaxSeal />
        <div className="in">
          <p className="eyebrow">01. Welcome</p>
          <h2>Welcome!</h2>
          <p className="note">
            This is our plan for building a one-year pantry, a little each week, so we are ready for whatever comes. Check things off as you go,
            add what you already have, and drop anything we don&apos;t need. Food is about ${meta.foodBudget} a week and health is another ${meta.healthBudget}.
          </p>
          <span className="sign">Happy prepping!</span>
          <div className="mt-8 text-left"><Notices /></div>
          <div className="paper-card mt-8 p-5">
            <JustAdded />
          </div>
        </div>
      </section>


      <div className="band strip strip-ridges from-cream to-green" role="img" aria-label="Layered Blue Ridge Mountain ridges fading to blue, with clouds in the valleys">
        <Photo name="banner-ridges" variant="wide" alt="" />
        <span className="badge"><Icon name="compass" />{city}</span>
      </div>

      {/* this week */}
      <section className="band green" id="week" style={{ paddingTop: 24 }}>
        <div className="in">
          <p className="eyebrow">02. This Week</p>
          <h2 className="band-title">
            {phase === "before" ? "Coming up" : "This week"}
          </h2>
          <p className="lead mt-4 text-center text-xl text-[#e6dcc6]">
            Week {week} · {prettyDate(foodWeek.date)}
            <br />
            {foodWeek.theme}
          </p>
          <div className="cards mt-8">
            {cards.map((c) => (
              <Link key={`${c.health ? "h" : "f"}-${c.key}`} href={`${base}/week`} className="paper-card wk-card no-underline">
                <span className="ico"><Icon name={lineIcon(c.item, c.health)} /></span>
                <span className="min-w-0">
                  <h3>{c.item}</h3>
                  <p className="qty">{c.pack ? `${c.packs} × ${c.pack}` : c.packs ? `${c.packs} packs` : ""}</p>
                  <span className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                    <span className="price">{c.status === "not_priced" ? "Not priced" : money(c.cost)}</span>
                    <span className="text-base font-bold text-[var(--ink-soft)]">{c.store}</span>
                  </span>
                </span>
              </Link>
            ))}
          </div>
          <div className="meter">
            <div className="top">
              <span>Food this week</span>
              <b>
                {money(foodCost)} <span style={{ fontSize: 17, fontFamily: "var(--font-body)", color: "#cfc4aa", letterSpacing: 0 }}>of ${budget}</span>
              </b>
            </div>
            <div className="bar" role="img" aria-label={`${money(foodCost)} of the ${budget} dollar food budget`}>
              <i style={{ width: `${Math.min(100, Math.round((foodCost / budget) * 100))}%` }} />
            </div>
            <small>Plus health and gear this week: {money(healthCost)}.</small>
          </div>
          <div className="mt-8 flex justify-center">
            <Link href={`${base}/week`} className="print-btn alt">Open this week&apos;s lists</Link>
          </div>
        </div>
      </section>

      {/* timeline */}
      <section className="band cream from-green" id="plan">
        <div className="in">
          <p className="eyebrow">03. Buying Plan</p>
          <h2 className="band-title">The next weeks</h2>
          <p className="lead mt-4 text-center text-xl">A little every week, {maxWeek} weeks in all. Here is what is coming up.</p>
          <ol className="timeline mt-8">
            {upcoming.map((w, i) => (
              <li key={w.week} className={i === 0 ? "start" : ""}>
                <span className="dot" aria-hidden="true" />
                <span>
                  <span className="when block">Week {w.week} · {prettyDate(w.date)}</span>
                  <span className="what block">{w.theme}</span>
                  <span className="sub block">{money(w.est_cost)} for food</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <SpaceSection />

      {/* everything else */}
      <section className="band green from-cream" id="everything">
        <div className="in">
          <p className="eyebrow">04. Everything</p>
          <h2 className="band-title">Where to next?</h2>
          <nav className="tiles mt-8" aria-label="Overview">
            {tiles.map((t) => (
              <Link key={t.href} href={t.href} className="tile">
                {t.count ? <span className="count">{t.count}</span> : null}
                <span className="ico-wrap"><Icon name={t.icon} /></span>
                <b>{t.title}</b>
                <span className="cap">{t.cap}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-8 flex justify-center">
            <SpreadsheetButton />
          </div>
        </div>
      </section>

      {/* deals + countdown */}
      <section className="band cream from-green" id="deals">
        <div className="in">
          <p className="eyebrow">05. Deals</p>
          <h2 className="band-title">Deals near you</h2>
          <p className="lead mt-4 text-center text-xl">
            {updated ? `Checked ${updated}.` : "Checked every morning."} Sales on things you still need.
            {matches.length ? ` ${matches.length} on your list.` : ""}
          </p>
          {best.length ? (
            <ul className="mt-8 grid gap-4 md:grid-cols-3">
              {best.map((d) => (
                <li key={d.id} className="paper-card p-5">
                  <h3 className="text-xl font-bold !tracking-normal" style={{ fontFamily: "var(--font-body)", color: "var(--green)" }}>{d.itemName}</h3>
                  <p className="mt-1 text-lg text-[var(--ink-soft)]">{d.store}</p>
                  <p className="mt-2 flex items-baseline gap-3">
                    <span className="deal-price">{money(d.price)}</span>
                    {d.regularPrice && d.price !== null && d.regularPrice > d.price ? <span className="deal-was">{money(d.regularPrice)}</span> : null}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 text-center text-xl">Sales at the stores near you, in store and online.</p>
          )}
          <div className="mt-8 flex justify-center">
            <Link href={`${base}/deals`} className="print-btn">See all {deals.length || ""} deals</Link>
          </div>
          <div className="mt-16">
            <p className="eyebrow text-center">06. Countdown</p>
            <h2 className="band-title mb-8">Until week 1</h2>
            <Countdown />
          </div>
        </div>
      </section>

      <HomeView />
    </div>
  );
}
