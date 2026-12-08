"use client";

import { useState } from "react";
import { Icon } from "@/components/r4";
import { thumbFor } from "@/lib/thumbs";

/** A small picture of the kind of item, or a category icon when there is no match. Decorative: the name is always written next to it. */
export function Thumb({
  name,
  list = "",
  seedId = "",
  size = "md",
  src: forced,
  fallbackName,
}: {
  name: string;
  list?: string;
  seedId?: string;
  size?: "sm" | "md";
  /** A specific picture, such as the retailer's product photo on a deal. If it fails to load, the item picture shows instead. */
  src?: string | null;
  fallbackName?: string;
}) {
  const ref = thumbFor(fallbackName ?? name, list, seedId);
  const [bad, setBad] = useState(false);
  const useForced = Boolean(forced) && !bad;
  const [badOwn, setBadOwn] = useState(false);
  const showOwn = !useForced && ref.src && !badOwn;
  return (
    <span className={`thumb thumb-${size}${useForced ? " thumb-shop" : ""}`} aria-hidden="true" data-thumb={ref.id ?? "icon"}>
      {useForced ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={forced as string} alt="" width={112} height={112} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBad(true)} />
      ) : showOwn ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ref.src as string} alt="" width={112} height={112} loading="lazy" decoding="async" onError={() => setBadOwn(true)} />
      ) : (
        <Icon name={ref.icon} className="thumb-ico" />
      )}
    </span>
  );
}
