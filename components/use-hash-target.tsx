"use client";

import { useEffect } from "react";

/** Calls onHash with location.hash on load and on hash change, then scrolls the target into view and flashes it. */
export function useHashTarget(onHash: (hash: string) => void) {
  useEffect(() => {
    const run = () => {
      const hash = window.location.hash;
      if (!hash) return;
      onHash(hash);
      let tries = 0;
      const seek = () => {
        const el = document.getElementById(decodeURIComponent(hash.slice(1)));
        if (el) {
          el.scrollIntoView({ block: "start" });
          el.classList.add("flash-target");
          window.setTimeout(() => el.classList.remove("flash-target"), 2400);
        } else if (tries++ < 20) window.setTimeout(seek, 100);
      };
      window.setTimeout(seek, 50);
    };
    run();
    window.addEventListener("hashchange", run);
    return () => window.removeEventListener("hashchange", run);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function itemHref(householdId: string, key: string): string {
  const base = `/h/${householdId}`;
  const [list, ...rest] = key.split(":");
  const k = rest.join(":");
  switch (list) {
    case "food":
      return `${base}/inventory#item-food-${k}`;
    case "health":
      return `${base}/inventory#item-health-${k}`;
    case "dogfood":
    case "doghealth":
      return `${base}/dog#item-${list}-${k}`;
    case "gear":
      return `${base}/gear#item-gear-${k}`;
    case "power":
      return `${base}/power#item-power-${k}`;
    case "defense":
      return `${base}/defense#item-defense-${k}`;
    case "livestock":
      return `${base}/livestock#item-livestock-${k}`;
    case "seedbank":
      return `${base}/seeds#item-seedbank-${k}`;
    default:
      return `${base}/add`;
  }
}
