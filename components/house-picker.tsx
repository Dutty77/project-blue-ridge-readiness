import Link from "next/link";
import { HOUSEHOLDS } from "@/lib/households";
import { Icon, Photo, ScriptTitle, WaxSeal } from "@/components/r4";

const PHOTOS: Record<string, "card-cabin" | "card-autumn" | "card-meadow" | "card-creek" | "card-lake" | "card-elk"> = {
  demo: "card-creek",
};

export function HousePicker() {
  return (
    <div>
      <nav className="nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <Link className="brand !block" href="/">Project Blue Ridge Readiness</Link>
          <ul style={{ justifyContent: "flex-end" }}>
            <li><Link className="l" href="/install"><small>01</small>Install</Link></li>
            <li><Link className="l" href="/credits"><small>02</small>Credits</Link></li>
          </ul>
        </div>
      </nav>
      <header className="hero to-green">
        <div className="title-wrap">
          <ScriptTitle />
          <p className="names">Pick your household</p>
          <p className="people">Each household has its own lists, its own family code and its own checklist.</p>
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
          <p className="note">Choose your house below. Sign in to open your household.</p>
          <ul className="mt-10 grid gap-6 text-left md:grid-cols-2">
            {HOUSEHOLDS.map((house) => (
              <li key={house.id}>
                <Link href={`/h/${house.id}`} className="paper-card block overflow-hidden no-underline transition-transform hover:-translate-y-0.5">
                  <Photo name={PHOTOS[house.id] ?? "card-cabin"} variant="card" />
                  <div className="p-5">
                    <p className="eyebrow !mb-0">{house.relation || "Home base"}</p>
                    <h3 className="mt-1 text-4xl text-[var(--green)]">{house.name}</h3>
                    <p className="text-lg">{house.place}</p>
                    <p className="text-base text-[var(--ink-soft)]">
                      {[house.people, house.pets].filter(Boolean).map((t) => `${String(t).replace(/[.\s]+$/, "")}.`).join(" ")}
                    </p>
                    <span className="print-btn mt-4">Open this household</span>
                  </div>
                </Link>
              </li>
            ))}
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
          <p>A stockpile plan for your household</p>
          <small>Photo credits are on the Credits page.</small>
        </div>
      </footer>
    </div>
  );
}
