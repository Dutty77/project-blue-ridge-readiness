import Image from "next/image";
import Link from "next/link";
import { LegalLinks } from "@/components/legal-links";
import { TourBubble } from "@/components/tour-bubble";
import { WelcomeSplash } from "@/components/welcome-splash";

export function PublicHome() {
  return (
    <div className="home-landing">
      <WelcomeSplash />
      <TourBubble />
      <nav className="nav home-nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <Link className="brand home-brand" href="/">
            <Image src="/brand/pbr-shield-128.webp" alt="" width={42} height={42} />
            Project Blue Ridge Readiness
          </Link>
          <ul style={{ justifyContent: "flex-end" }}>
            <li>
              <Link className="l" href="/h/demo">
                <small>01</small>Look around
              </Link>
            </li>
            <li>
              <Link className="l" href="/login">
                <small>02</small>Sign in
              </Link>
            </li>
            <li>
              <Link className="l" href="/signup">
                <small>03</small>Create account
              </Link>
            </li>
          </ul>
        </div>
      </nav>
      <header className="home-hero">
        <div className="home-hero-copy">
          <Image
            className="home-hero-logo"
            src="/brand/pbr-shield-128.webp"
            alt="Project Blue Ridge Readiness shield"
            width={128}
            height={128}
            priority
          />
          <p className="eyebrow">Prepared, not scared</p>
          <h1>See the whole household plan before you buy</h1>
          <p className="home-lead">
            Blackouts and empty shelves do not wait for a free weekend. This app does the planning,
            the math, and the lists, so your household can get ready a little each week, stay on
            budget, and walk into the next hard week calm.
          </p>
          <p className="home-lead">
            Watch the Premium tour, then look around the sample household with no account. When you
            are ready, pick a plan. The families who start now have time on their side.
          </p>
          <div className="home-cta">
            <Link className="print-btn" href="/h/demo">
              Look around with no account
            </Link>
            <a className="print-btn sage" href="#plans">
              Pick a plan
            </a>
          </div>
        </div>
      </header>
      <main className="home-main">
        <section className="home-sell" aria-labelledby="why-h">
          <h2 id="why-h">Why households start now</h2>
          <ul className="home-cards">
            <li className="paper-card">
              <h3>Save time</h3>
              <p>
                The hard part is already done. Each week you get a short list, check it off, and log
                what you bought. A few minutes is the habit.
              </p>
            </li>
            <li className="paper-card">
              <h3>Save money</h3>
              <p>
                Shop with a plan instead of a panic run. Weekly budgets, food swaps, and deal tools
                help you buy what your household actually needs.
              </p>
            </li>
            <li className="paper-card">
              <h3>Do not wait</h3>
              <p>
                Week 1 starts January 1, 2027. Households that begin now will already be ahead when
                the next outage or shortage hits.
              </p>
            </li>
          </ul>
        </section>
        <section className="home-browse paper-card" aria-labelledby="browse-h">
          <h2 id="browse-h">Try the app first</h2>
          <p>
            Open the read-only sample household and click through the lists, planners, and Premium
            tools. Nothing you tap is saved, and we do not ask for your name, address, or payment.
          </p>
          <Link className="print-btn" href="/h/demo">
            Browse the sample household
          </Link>
        </section>
        <section className="home-plans" id="plans" aria-labelledby="plans-h">
          <h2 id="plans-h">Pick a plan</h2>
          <p className="home-plans-note">
            One plan per household. Look around first if you want. Create an account when you are
            ready to keep your own lists.
          </p>
          <ul className="home-plan-grid">
            <li className="paper-card">
              <p className="eyebrow">Basic</p>
              <h3>$2.99 / month</h3>
              <p>Browse the lists and keep your own inventory. Monthly only.</p>
            </li>
            <li className="paper-card">
              <p className="eyebrow">Plus</p>
              <h3>$5.99 / month</h3>
              <p>Or $59.99 a year. Filters, deals, maps, printing, the planners, and private leaderboards.</p>
            </li>
            <li className="paper-card">
              <p className="eyebrow">Premium</p>
              <h3>$9.99 / month</h3>
              <p>Or $99.99 a year. Macros, scanning, receipts, and family invites.</p>
              <Link className="print-btn" href="/upgrade">
                Compare plans
              </Link>
            </li>
          </ul>
          <div className="home-cta">
            <Link className="print-btn" href="/signup">
              Create an account
            </Link>
            <Link className="print-btn sage" href="/login">
              Sign in
            </Link>
          </div>
        </section>
      </main>
      <footer className="home-foot">
        <Image src="/brand/pbr-shield-128.webp" alt="" width={56} height={56} />
        <p>Project Blue Ridge Readiness</p>
        <p>A stockpile plan for your household</p>
        <LegalLinks />
        <small>Photo credits are on the Credits page. This is a local preview.</small>
      </footer>
    </div>
  );
}
