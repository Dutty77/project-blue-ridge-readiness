import type { AnchorHTMLAttributes, ReactNode } from "react";
import { EXTERNAL_REL } from "@/lib/external-href";

/** A link that leaves the site for a product, store, or other off-site page. Opens in a new tab. */
export function ExternalLink({
  href,
  children,
  className,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children?: ReactNode }) {
  return (
    <a href={href} className={className} {...rest} target="_blank" rel={EXTERNAL_REL}>
      {children}
    </a>
  );
}
