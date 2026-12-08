"use client";

import Link from "next/link";
import { useLists } from "@/components/bundle";

/** Footer on the Health page: mention CPAP only when this household has a CPAP user. */
export function HealthProfileNote() {
  const { meta, spaceProfile } = useLists();
  const id = meta.id;
  if (spaceProfile.hasCpap === true) {
    return (
      <p className="no-print mt-8 text-lg">
        Prescriptions, refrigerated medicine and CPAP machines are set on the{" "}
        <Link className="font-semibold underline" href={`/h/${id}/profile`}>
          household profile
        </Link>
        . CPAP power is on{" "}
        <Link className="font-semibold underline" href={`/h/${id}/power`}>
          Power
        </Link>
        .
      </p>
    );
  }
  return (
    <p className="no-print mt-8 text-lg">
      Prescriptions and refrigerated medicine are set on the{" "}
      <Link className="font-semibold underline" href={`/h/${id}/profile`}>
        household profile
      </Link>
      .
    </p>
  );
}
