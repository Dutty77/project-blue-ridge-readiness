"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { OfflineBanner, OfflineWarmup, useNet } from "@/components/offline-status";
import { useLists } from "@/components/bundle";
import { SHOW_LEADERBOARD, SHOW_PLANNER } from "@/lib/flags";
import { LegalLinks } from "@/components/legal-links";
import { useProgress } from "@/components/progress-provider";
import { Icon, Photo, ScriptTitle } from "@/components/r4";
import { NavContext, type NavEntry } from "@/components/nav-context";
import { PurchaseToast } from "@/components/purchase-toast";
import { BoughtButton, BoughtProvider } from "@/components/bought";

type NavLink = { href: string; label: string; icon: string; badge?: number };

export function useHelpUnread(): number {
  const { user } = useProgress();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = () =>
      fetch("/api/help", { credentials: "include", cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((body) => {
          if (alive && body) setUnread(Number(body.unread) || 0);
        })
        .catch(() => undefined);
    void load();
    const onSeen = () => setUnread(0);
    window.addEventListener("drp:help-seen", onSeen);
    const timer = window.setInterval(load, 5 * 60 * 1000);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("drp:help-seen", onSeen);
    };
  }, [user]);
  return unread;
}

const NoticesContext = createContext<React.ReactNode>(null);
/** Where the "list updated" note and profile prompt sit on the home page. */
export function Notices() {
  return <>{useContext(NoticesContext)}</>;
}

export function SiteChrome({ children, notices }: { children: React.ReactNode; notices?: React.ReactNode }) {
  const { meta, food, gear, library } = useLists();
  const base = `/h/${meta.id}`;
  const hasLivestock = Boolean((gear as { livestock?: unknown } | null)?.livestock);
  const gearHasItems = Boolean(gear && Array.isArray((gear as { categories?: unknown[] }).categories) && (gear as { categories: unknown[] }).categories.length);
  const unread = useHelpUnread();
  const links: Array<NavLink & { short?: string }> = [
    { href: base, label: "Home", icon: "home" },
    { href: `${base}/week`, label: "This week", icon: "cal" },
    { href: `${base}/inventory`, label: "Inventory", icon: "list" },
    { href: `${base}/deals`, label: "Deals", icon: "tag" },
    { href: `${base}/add`, label: "I bought", icon: "receipt" },
    { href: `${base}/health`, label: "Health", icon: "aidtin" },
    ...(gearHasItems ? [{ href: `${base}/gear`, label: "Gear", icon: "axe" }] : []),
    { href: `${base}/power`, label: "Power", icon: "plug" },
    ...(SHOW_PLANNER ? [{ href: `${base}/power-planner`, label: "Power planner", icon: "plug" }] : []),
    { href: `${base}/defense`, label: "Hunting & Defense", icon: "shield" },
    { href: `${base}/seeds`, label: "Seed Bank", icon: "seeds" },
    ...(hasLivestock ? [{ href: `${base}/livestock`, label: "Livestock", icon: "chicken" }] : []),
    ...(meta.hasDog ? [{ href: `${base}/dog`, label: "Pets", icon: "bone" }] : []),
    ...(SHOW_LEADERBOARD ? [{ href: `${base}/leaderboard`, label: "Leaderboard", icon: "trophy" }] : []),
    { href: `${base}/help`, label: "Help", icon: "help", badge: unread },
  ];
  const entries: NavEntry[] = links.map((link, index) => ({ href: link.href, label: link.label, num: String(index + 1).padStart(2, "0") }));
  const extra: NavLink[] = [
    { href: `${base}/search`, label: "Search", icon: "search" },
    { href: `${base}/stores`, label: "Stores", icon: "sack" },
    { href: `${base}/meals`, label: "Meals", icon: "skillet" },
    ...(library ? [{ href: `${base}/library`, label: "Library", icon: "book" }] : []),
    { href: `${base}/profile`, label: "Profile", icon: "kit" },
    { href: `${base}/invite`, label: "Invite family", icon: "kit" },
    { href: `${base}/photos`, label: "Photos", icon: "camera" },
    { href: `${base}/binder`, label: "Print binder", icon: "type" },
    { href: `${base}/added-print`, label: "Added items (print)", icon: "type" },
    { href: "/upgrade", label: "Upgrade", icon: "tag" },
    { href: "/credits", label: "Credits", icon: "book" },
    { href: "/install", label: "Install", icon: "tent" },
    { href: "/", label: "All houses", icon: "compass" },
  ];
  const pathname = usePathname();
  const router = useRouter();
  const { sync, user, logout } = useProgress();
  const net = useNet();
  const bannerUp = !net.online || net.outbox + net.progressPending > 0;
  const [showTop, setShowTop] = useState(false);
  const strip = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 900);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  // keep the current page's link in view on the phone swipe strip
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("a.on");
    if (el && strip.current && strip.current.scrollWidth > strip.current.clientWidth + 4) strip.current.scrollTo({ left: Math.max(0, el.offsetLeft - 24) });
  }, [pathname]);
  const syncText =
    sync === "shared"
      ? "Saved for the household"
      : sync === "saving"
        ? "Saving…"
        : sync === "queued"
          ? "Saved on this phone. It will sync when you are back online."
          : sync === "error"
            ? "Saved on this phone. The shared list could not be reached."
            : "Saved on this phone";
  const warmPages = useMemo(
    () => Array.from(new Set(["/", "/install", ...links.map((l) => l.href), ...extra.map((l) => l.href).filter((h) => h.startsWith("/h/") || h === "/credits"), `${base}/power-planner`, `${base}/binder`])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, links.length, extra.length],
  );
  const onPlanner = SHOW_PLANNER && pathname === `${base}/power-planner`;
  const active = (href: string) => (href === base ? pathname === base : pathname === href || pathname.startsWith(`${href}/`) || (onPlanner && href === `${base}/power`));
  const isHome = pathname === base;
  void router;

  return (
    <NavContext.Provider value={entries}>
      <NoticesContext.Provider value={notices}>
      <BoughtProvider>
        <div className="flex min-h-full flex-col">
          <nav className="nav no-print" aria-label="Sections">
            <div className="in2">
              <Link className="brand" href={base}>Project Blue Ridge Readiness</Link>
              <ul ref={strip}>
                {links.map((link, index) => (
                  <li key={link.href}>
                    <Link href={link.href} className={`l ${active(link.href) ? "on" : ""}`} aria-current={active(link.href) ? "page" : undefined}>
                      <small>{String(index + 1).padStart(2, "0")}</small>
                      {link.label}
                      {link.badge ? <span className="badge-dot">{link.badge}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={`${base}/search`} className="search-link" aria-label="Search every list">
                <Icon name="search" className="h-6 w-6" />
              </Link>
            </div>
          </nav>
          <OfflineBanner />
          <OfflineWarmup pages={warmPages} />
          {bannerUp ? null : (
          <p className="sync-note no-print">
            <span className="hidden sm:inline">
              Lists updated {String(food.priced).split(" (")[0]}
              <span className="mx-2">·</span>
            </span>
            {syncText}
          </p>
          )}
          {isHome ? (
            <main className="flex-1">{children}</main>
          ) : (
            <main className="band cream from-green page-band flex-1">
              <div className="in">
                <div className="board">
                  {pathname !== `${base}/add` ? (
                    <div className="bought-bar no-print">
                      <BoughtButton />
                    </div>
                  ) : null}
                  {notices}
                  {children}
                </div>
              </div>
            </main>
          )}
          <footer className="band foot from-cream no-print" style={{ padding: 0 }}>
            <div className="ph">
              <Photo name="hero-sunrise" variant="wide" alt="" />
              <div className="pines" aria-hidden="true" />
            </div>
            <div className="in words">
              <ScriptTitle as="div" className="foot-title" />
              <p>
                {meta.name}
                <br />
                {meta.place}
              </p>
              <nav className="links" aria-label="More pages">
                {extra.map((link) => (
                  <Link key={link.href} href={link.href}>{link.label}</Link>
                ))}
                {user ? (
                  <button type="button" onClick={() => void logout()}>
                    Sign out ({user.username})
                  </button>
                ) : null}
              </nav>
              <small>Project Blue Ridge Readiness · a stockpile plan for your household</small>
              {user && user.emailVerified === false ? (
                <p className="mt-2 text-base">Confirm your email. In this preview the link is printed in the server console.</p>
              ) : null}
              <LegalLinks />
            </div>
          </footer>
          {showTop && !onPlanner ? (
            <button type="button" className="to-top no-print" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
              ↑ Top
            </button>
          ) : null}
          {pathname !== `${base}/help` && !onPlanner ? (
            <Link href={`${base}/help#ask`} className="fab no-print">
              <Icon name="help" className="h-6 w-6" /> Ask for help
              {unread ? <span className="badge-dot !bg-[var(--cream-hi)] !text-[var(--copper-d)]">{unread}</span> : null}
            </Link>
          ) : null}
          <PurchaseToast />
        </div>
      </BoughtProvider>
      </NoticesContext.Provider>
    </NavContext.Provider>
  );
}
