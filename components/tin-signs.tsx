"use client";

import type { ReactNode } from "react";
import { Icon } from "@/components/r4";

type Tone = "forest" | "mustard" | "rust" | "teal" | "cream";

/** Flat solid color block (v5). The old distressed tin plate is retired. */
export function TinPlate({
  tone = "cream",
  className = "",
  children,
  decorative = false,
}: {
  tone?: Tone;
  className?: string;
  children?: ReactNode;
  uid?: string;
  decorative?: boolean;
}) {
  return (
    <div className={`tin-sign tin-sign--${tone} ${className}`.trim()} data-tone={tone}>
      <div className="tin-sign__content" aria-hidden={decorative || undefined}>
        {children}
      </div>
    </div>
  );
}

const KIND_ICON: Record<string, string> = {
  wheat: "wheat",
  canteen: "canteen",
  bowl: "bowl",
  jar: "jar",
  axe: "axe",
  lantern: "lantern",
  campfire: "campfire",
  tent: "tent",
  aid: "aidtin",
};

export function iconKindFor(name: string): string {
  const n = name.toLowerCase();
  if (n.includes("grain") || n.includes("starch") || n.includes("baking")) return "wheat";
  if (n.includes("water") || n.includes("dairy") || n.includes("drink")) return "canteen";
  if (n.includes("pet") || n.includes("dog")) return "bowl";
  if (n.includes("preserv") || n.includes("fruit") || n.includes("vegetable") || n.includes("canning")) return "jar";
  if (n.includes("skill")) return "axe";
  if (n.includes("health") || n.includes("hygiene") || n.includes("prescription") || n.includes("first aid") || n.includes("hearing") || n.includes("medic")) return "aid";
  if (n.includes("gear") || n.includes("tool") || n.includes("power") || n.includes("household") || n.includes("packing")) return "lantern";
  if (n.includes("snack") || n.includes("comfort") || n.includes("meal")) return "campfire";
  if (n.includes("toddler") || n.includes("library") || n.includes("kid")) return "tent";
  return "lantern";
}

export function TinSectionHeader({ title, extra, tone }: { title: string; extra?: ReactNode; tone?: Tone }) {
  const kind = iconKindFor(title);
  const chosen: Tone = tone ?? (kind === "canteen" ? "teal" : kind === "jar" ? "mustard" : kind === "axe" || kind === "campfire" ? "rust" : "forest");
  return (
    <TinPlate tone={chosen} className="tin-sign--header">
      <div className="flex items-center gap-3 text-inherit">
        <span className="tin-sign__icon shrink-0">
          <Icon name={KIND_ICON[kind] ?? "lantern"} className="h-8 w-8" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-3xl uppercase leading-none tracking-wide">{title}</h2>
          {extra}
        </div>
      </div>
    </TinPlate>
  );
}

export function EmptyExploreSign() {
  return (
    <div className="paper-card mt-4 flex max-w-md items-center gap-3 p-4">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[var(--mustard)] text-[var(--char)]">
        <Icon name="binoculars" className="h-7 w-7" />
      </span>
      <div>
        <p className="font-display text-2xl uppercase leading-none">Go explore!</p>
        <p className="mt-1 text-base">Nothing checked yet. The trail starts at Week 1.</p>
      </div>
    </div>
  );
}

export function MeritBadge({ label }: { label: string }) {
  return (
    <div className="merit-badge" role="status">
      <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--mustard)] text-[var(--char)]">
        <Icon name="check" className="h-6 w-6" />
      </span>
      <span className="font-display text-lg uppercase">{label} — stocked!</span>
    </div>
  );
}

/** Kept for compatibility; v5 draws ridges once in the header. */
export function IconMountains(_props: { className?: string }) {
  void _props;
  return null;
}

export function trailPhrase(done: number, total: number): string {
  if (total <= 0) return "The trail is being marked.";
  if (done <= 0) return "Go explore! Nothing checked yet";
  if (done >= total) return `${done} of ${total} sections stocked — you made the summit!`;
  if (done / total >= 0.7) return `${done} of ${total} sections stocked — summit ahead!`;
  if (done / total >= 0.35) return `${done} of ${total} sections stocked — this way!`;
  return `${done} of ${total} sections stocked — just ahead!`;
}
