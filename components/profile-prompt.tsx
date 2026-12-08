"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLists } from "@/components/bundle";

export function ProfilePrompt() {
  const { meta } = useLists();
  const [filled, setFilled] = useState(true);
  useEffect(() => {
    fetch(`/api/households/${meta.id}/profile`, { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body) => {
        if (body) setFilled(Boolean(body.filled));
      })
      .catch(() => undefined);
  }, [meta.id]);
  if (filled) return null;
  return (
    <p className="sign-panel mb-4 p-4 text-lg no-print">
      Finish your profile so we can tailor your list.{" "}
      <Link className="font-semibold underline" href={`/h/${meta.id}/profile`}>
        Tell us about your household
      </Link>
    </p>
  );
}
