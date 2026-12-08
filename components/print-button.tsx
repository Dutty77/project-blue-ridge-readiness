"use client";

import Link from "next/link";
import { useLists } from "@/components/bundle";
import { TierNote } from "@/components/premium-lock";
import { useProgress } from "@/components/progress-provider";
import { featureUnlocked } from "@/lib/pricing";

export function PrintButton({ label, addedLink = true }: { label: string; addedLink?: boolean }) {
  const { meta } = useLists();
  const { user } = useProgress();
  if (meta.id !== "demo" && !featureUnlocked(user?.tier, "printing")) {
    return <TierNote feature="printing" title="Printing and PDF lists" />;
  }
  return (
    <span className="no-print inline-flex flex-wrap items-center gap-2">
      <button type="button" className="print-btn" onClick={() => window.print()}>
        {label}
      </button>
      {addedLink ? (
        <Link href={`/h/${meta.id}/binder`} className="inline-flex min-h-12 items-center px-1 text-base font-semibold text-[var(--rust-deep)] underline">
          Print everything (binder)
        </Link>
      ) : null}
      {addedLink ? (
        <Link href={`/h/${meta.id}/added-print`} className="inline-flex min-h-12 items-center px-1 text-base font-semibold text-[var(--rust-deep)] underline">
          Print “Added items” page
        </Link>
      ) : null}
    </span>
  );
}
