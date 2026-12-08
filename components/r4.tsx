"use client";

import type { CSSProperties } from "react";
import photos from "@/lib/photos.json";
import { LINE_ICONS } from "@/lib/line-icons";
import { SEAL_INNER } from "@/lib/seal-svg";
import { useNavEntry } from "@/components/nav-context";

export type IconName = string;

/** Flat line icon from one consistent set. Unknown names fall back to the compass. */
export function Icon({ name, className = "ico", title }: { name: IconName; className?: string; title?: string }) {
  const inner = LINE_ICONS[name] ?? LINE_ICONS.compass;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      dangerouslySetInnerHTML={{ __html: (title ? `<title>${title}</title>` : "") + inner }}
    />
  );
}

type PhotoKey = keyof typeof photos;

/** Cover-cropped photo with a blur placeholder; never stretched. */
export function Photo({
  name,
  variant,
  alt = "",
  className = "",
  style,
  priority = false,
}: {
  name: PhotoKey;
  variant: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  priority?: boolean;
}) {
  const meta = (photos[name] as Record<string, { w: number; h: number; blur: string }>)[variant];
  const src = `/photos/${name}-${variant}.webp`;
  return (
    <div
      className={`photo ${className}`}
      style={{ aspectRatio: meta ? `${meta.w} / ${meta.h}` : undefined, backgroundImage: meta ? `url(${meta.blur})` : undefined, backgroundSize: "cover", ...style }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={meta?.w} height={meta?.h} loading={priority ? "eager" : "lazy"} decoding="async" />
    </div>
  );
}

/** Retired in v5 (no tape graphics). Kept so existing call sites compile. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function Tape(_props: { at?: "tl" | "tr" | "top"; tone?: "cream" | "rust" | "sage" }) {
  return null;
}

/** Retired in v5 (no torn-paper edges). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function Torn(_props: { v?: "t0" | "t1" | "t2" | "t3" | "c0" | "c1"; className?: string }) {
  return null;
}

/** v5: no overlapping seals. A "static" badge renders as a small flat inline label. */
export function Badge({
  big,
  small,
  className = "",
}: {
  kind?: "seal" | "shield" | "banner";
  big: string;
  small?: string;
  tail?: string;
  color?: "rust" | "sage" | "brick" | "teal";
  className?: string;
}) {
  if (!/\bstatic\b/.test(className)) return null;
  return (
    <span className="cb static">
      {small ? <span>{small}</span> : null}
      <span>{big}</span>
    </span>
  );
}

/** Page header: numbered eyebrow ("04. Deals") over a Bebas title. */
export function SignTitle({
  kicker,
  title,
  sub,
  slab = false,
  as = "h1",
  children,
}: {
  kicker?: string;
  title: string;
  sub?: React.ReactNode;
  slab?: boolean;
  as?: "h1" | "h2";
  children?: React.ReactNode;
}) {
  const H = as;
  const entry = useNavEntry();
  const eyebrow = [entry?.num ? `${entry.num}.` : "", kicker ?? entry?.label ?? ""].filter(Boolean).join(" ");
  return (
    <div className="sign-title">
      {eyebrow ? <p className="kick">{eyebrow}</p> : null}
      <H className={`sign-head ${slab ? "slab" : ""}`}>{title}</H>
      {sub ? <div className="sub">{sub}</div> : null}
      {children}
    </div>
  );
}

/** The Damion "Project Blue Ridge Readiness" title with the B and R kerned in. */
export function ScriptTitle({ as = "h1", className = "" }: { as?: "h1" | "div"; className?: string }) {
  const inner = (
    <span aria-hidden="true">
      <span className="script-top">Project</span>
      <span className="script-main"><span className="kd">B</span>lue Ridge <span className="kp">R</span>eadiness</span>
    </span>
  );
  return as === "h1" ? (
    <h1 aria-label="Project Blue Ridge Readiness" className={`script-title ${className}`}>{inner}</h1>
  ) : (
    <div role="img" aria-label="Project Blue Ridge Readiness" className={`script-title ${className}`}>{inner}</div>
  );
}

/** Copper wax seal on a green ribbon. */
export function WaxSeal({ className = "ribbon-seal" }: { className?: string }) {
  return <svg className={className} viewBox="0 0 180 262" aria-hidden="true" dangerouslySetInnerHTML={{ __html: SEAL_INNER }} />;
}
