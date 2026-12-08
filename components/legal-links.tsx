import Link from "next/link";

export function LegalLinks({ className = "links" }: { className?: string }) {
  return (
    <nav className={className} aria-label="Legal and contact">
      <Link href="/legal/terms">Terms</Link>
      <Link href="/legal/privacy">Privacy</Link>
      <Link href="/legal/refunds">Refunds</Link>
      <Link href="/contact">Contact</Link>
      <Link href="/upgrade">Upgrade</Link>
    </nav>
  );
}
