"use client";

import { createContext, useContext } from "react";
import { usePathname } from "next/navigation";

export type NavEntry = { href: string; num: string; label: string };

export const NavContext = createContext<NavEntry[]>([]);

/** The numbered nav entry for the page you are on, used for the "04. Deals" style eyebrow. */
export function useNavEntry(): NavEntry | null {
  const links = useContext(NavContext);
  // the power planner sits under the Power section
  const pathname = usePathname().replace(/\/power-planner$/, "/power");
  let best: NavEntry | null = null;
  for (const link of links) {
    const hit = pathname === link.href || (link.href.split("/").length > 3 && pathname.startsWith(`${link.href}/`));
    if (hit && (!best || link.href.length > best.href.length)) best = link;
  }
  return best;
}
