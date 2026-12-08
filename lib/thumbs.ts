import data from "@/lib/thumb-rules.json";

/**
 * Picks a small picture for a list item by keyword. Many items share one picture.
 * The rules, file names and fallback icons are generated from data/shared/thumbnails.json
 * (built by scripts/thumbs/gen_final.py from scripts/thumbs/rules2.py). Anything without a match gets a category icon.
 */
type RuleData = {
  rules: Array<[string, string]>;
  files: Record<string, string>;
  icons: Record<string, string>;
  lists: Record<string, string>;
  seeds: Record<string, string>;
  strip: string;
};
const D = data as unknown as RuleData;

let compiled: Array<[string, RegExp]> | null = null;
let stripRx: RegExp | null = null;
const cache = new Map<string, ThumbRef>();

export type ThumbRef = { id: string | null; src: string | null; icon: string };

function rules() {
  if (!compiled) {
    compiled = D.rules.map(([id, rx]) => [id, new RegExp(rx, "i")] as [string, RegExp]);
    stripRx = new RegExp(D.strip, "i");
  }
  return compiled;
}

/** list: food, health, gear, power, defense, livestock, seedbank, dogfood, doghealth, jars, meat. seedId: seed bank id such as crop-tomato. */
export function thumbFor(name: string, list = "", seedId = ""): ThumbRef {
  const ck = `${list}|${seedId}|${name}`;
  const hit = cache.get(ck);
  if (hit) return hit;
  let id: string | null = null;
  if (seedId && D.seeds[seedId]) id = D.seeds[seedId];
  if (!id) {
    const rs = rules();
    const low = name.toLowerCase();
    // Match the item's own name, not the long notes after the first colon or bracket.
    const heads = [low.split(stripRx as RegExp)[0].trim() || low];
    const colon = low.indexOf(":");
    if (colon > 0) heads.push(low.slice(colon + 1).trim().split(stripRx as RegExp)[0].trim());
    outer: for (const head of heads) {
      if (!head) continue;
      for (const [rid, rx] of rs) {
        if (rx.test(head)) {
          id = rid;
          break outer;
        }
      }
    }
  }
  const file = id ? D.files[id] : undefined;
  const out: ThumbRef = {
    id: file ? id : null,
    src: file ? `/thumbs/${file}` : null,
    icon: (id && D.icons[id]) || D.lists[list] || D.lists.default,
  };
  if (cache.size > 4000) cache.clear();
  cache.set(ck, out);
  return out;
}

export function listFromKey(key: string): string {
  const m = /^([a-z]+):/.exec(key);
  return m ? m[1] : "";
}
