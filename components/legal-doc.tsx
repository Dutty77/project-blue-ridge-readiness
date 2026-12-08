import type { ReactNode } from "react";
import Link from "next/link";
import { ScriptTitle } from "@/components/r4";
import { LegalLinks } from "@/components/legal-links";

export function LegalDoc({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <nav className="nav" aria-label="Project Blue Ridge Readiness">
        <div className="in2">
          <Link className="brand !block" href="/">
            Project Blue Ridge Readiness
          </Link>
          <ul style={{ justifyContent: "flex-end" }}>
            <li>
              <Link className="l" href="/">
                <small>←</small>Home
              </Link>
            </li>
          </ul>
        </div>
      </nav>
      <main className="band cream from-green" style={{ minHeight: "70vh", paddingTop: "calc(var(--tear) + 120px)" }}>
        <div className="in" style={{ maxWidth: 760 }}>
          <ScriptTitle className="small" />
          <p className="ribbon mt-6 px-4 py-3 text-lg">
            PLACEHOLDER — for legal review before launch. This is not legal advice and is not a finished policy.
          </p>
          <h1 className="mt-6 font-display text-5xl text-[var(--green)]">{title}</h1>
          <div className="mt-4 space-y-4 text-lg leading-relaxed">{children}</div>
          <div className="mt-8">
            <LegalLinks />
          </div>
        </div>
      </main>
    </div>
  );
}
