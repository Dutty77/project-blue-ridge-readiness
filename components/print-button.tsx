"use client";

import Link from "next/link";
import { useLists } from "@/components/bundle";

export function PrintButton({ label, addedLink = true }: { label: string; addedLink?: boolean }) {
  const { meta } = useLists();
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
