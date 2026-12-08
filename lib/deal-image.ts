/** Looks up a retailer product picture (the og:image on the deal's product page) without any schema change. */

/** Weekly-ad and store-front links show a store banner, not a product. Only product pages are tried. */
export function looksLikeProductPage(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return false;
    return /\/(products?|ip|dp|p|pd|item|itm|product-page)\/[^/]+/i.test(u.pathname);
  } catch {
    return false;
  }
}

const BLOCKED_HOST = /^(localhost|.*\.local|.*\.internal)$/i;

function isPublicHttpUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (!/^https?:$/.test(u.protocol)) return false;
    if (BLOCKED_HOST.test(u.hostname)) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) || u.hostname.includes(":") || u.hostname.startsWith("[")) return false;
    return true;
  } catch {
    return false;
  }
}

function attr(tag: string, name: string): string {
  const m = new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return (m?.[1] ?? m?.[2] ?? m?.[3] ?? "").trim();
}

/** Returns an absolute https image URL, or null. Reads only the first 400 KB of the page, 4 second limit. */
export async function productImageFor(pageUrl: string): Promise<string | null> {
  if (!looksLikeProductPage(pageUrl) || !isPublicHttpUrl(pageUrl)) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const res = await fetch(pageUrl, {
      signal: ctl.signal,
      redirect: "follow",
      headers: { "user-agent": "Mozilla/5.0 (compatible; BlueRidgePrepBot/1.0; family stockpile list)", accept: "text/html" },
    });
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let html = "";
    while (html.length < 400_000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    reader.cancel().catch(() => undefined);
    const metas = html.match(/<meta\b[^>]*>/gi) ?? [];
    let og = "";
    let secure = "";
    let tw = "";
    for (const tag of metas) {
      const key = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
      const val = attr(tag, "content");
      if (!val) continue;
      if (key === "og:image:secure_url" && !secure) secure = val;
      else if (key === "og:image" && !og) og = val;
      else if (key === "twitter:image" && !tw) tw = val;
    }
    const raw = (secure || og || tw).replace(/&amp;/g, "&");
    if (!raw) return null;
    const abs = new URL(raw, res.url || pageUrl);
    if (abs.protocol === "http:") abs.protocol = "https:";
    if (!isPublicHttpUrl(abs.toString())) return null;
    return abs.toString();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
