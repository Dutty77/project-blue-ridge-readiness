import Link from "next/link";
import { Icon, Photo, ScriptTitle, WaxSeal } from "@/components/r4";
import { LegalLinks } from "@/components/legal-links";

export function PublicHome() {
  return (
    <div>
      <nav className="nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <Link className="brand !block" href="/">
            Project Blue Ridge Readiness
          </Link>
          <ul style={{ justifyContent: "flex-end" }}>
            <li>
              <Link className="l" href="/login">
                <small>01</small>Sign in
              </Link>
            </li>
            <li>
              <Link className="l" href="/signup">
                <small>02</small>Create account
              </Link>
            </li>
          </ul>
        </div>
      </nav>
      <header className="hero to-green">
        <div className="title-wrap">
          <ScriptTitle />
          <p className="names">A year of food, health, and gear for your household</p>
          <p className="people">Free checklists for one household. Premium adds the planners and barcode scanning.</p>
        </div>
        <div className="hero-photo">
          <Photo name="hero-sunrise" variant="wide" priority alt="Sunrise over the Blue Ridge" />
        </div>
      </header>
      <div className="band green cap-band">
        <div className="in">
          <Icon name="mountain" className="peak" />
          <p>Our year of preparing</p>
          <small>Week 1 starts Jan 1, 2027</small>
        </div>
      </div>
      <main className="band cream from-green welcome" style={{ paddingTop: "calc(var(--tear) + 214px)" }}>
        <WaxSeal />
        <div className="in">
          <p className="eyebrow">01. Welcome</p>
          <h2>Come on in</h2>
          <p className="note">
            Create an account with your email. You get your own household. The demo house is a read-only sample.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link className="print-btn" href="/signup">
              Create an account
            </Link>
            <Link className="print-btn sage" href="/login">
              Sign in
            </Link>
            <Link className="print-btn" href="/h/demo">
              Browse the sample
            </Link>
          </div>
          <ul className="mt-10 grid gap-6 text-left md:grid-cols-3">
            <li className="paper-card p-5">
              <p className="eyebrow !mb-0">Basic</p>
              <h3 className="mt-1 text-4xl text-[var(--green)]">$2.99 / month</h3>
              <p className="text-lg">Browse the lists and keep your own inventory. Monthly only.</p>
            </li>
            <li className="paper-card p-5">
              <p className="eyebrow !mb-0">Plus</p>
              <h3 className="mt-1 text-4xl text-[var(--green)]">$5.99 / month</h3>
              <p className="text-lg">Or $59.99 a year. Filters, deals, maps, printing, the planners, and private leaderboards.</p>
            </li>
            <li className="paper-card p-5">
              <p className="eyebrow !mb-0">Premium</p>
              <h3 className="mt-1 text-4xl text-[var(--green)]">$9.99 / month</h3>
              <p className="text-lg">Or $99.99 a year. Macros, scanning, receipts, and family invites.</p>
              <Link className="print-btn mt-4 inline-block" href="/upgrade">
                Compare plans
              </Link>
            </li>
          </ul>
        </div>
      </main>
      <footer className="band foot from-cream" style={{ padding: 0 }}>
        <div className="ph">
          <Photo name="hero-sunrise" variant="wide" alt="" />
          <div className="pines" aria-hidden="true" />
        </div>
        <div className="in words">
          <ScriptTitle as="div" className="foot-title" />
          <p>Project Blue Ridge Readiness</p>
          <p>A stockpile plan for your household</p>
          <LegalLinks />
          <small>Photo credits are on the Credits page. This is a local preview.</small>
        </div>
      </footer>
    </div>
  );
}
