/** True when a href leaves this site for another page (store, product, maps, and so on). */
export function isOffsiteHref(href?: string | null): boolean {
  if (!href) return false;
  const trimmed = href.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("mailto:") || lower.startsWith("tel:") || lower.startsWith("sms:")) return false;
  if (trimmed.startsWith("#") || trimmed.startsWith("/")) return false;
  if (trimmed.startsWith("//")) return true;
  if (lower.startsWith("http://") || lower.startsWith("https://")) {
    try {
      const url = new URL(trimmed);
      if (typeof window !== "undefined" && url.origin === window.location.origin) return false;
      const host = url.hostname.toLowerCase();
      if (host === "blue-ridge-readiness.vercel.app" || host === "www.blue-ridge-readiness.vercel.app") return false;
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export const EXTERNAL_REL = "noopener noreferrer";
