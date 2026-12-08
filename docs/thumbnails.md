# Item thumbnails

- **Pictures**: `public/thumbs/<concept>.webp`, 112×112, about 2–6 KB each, `loading="lazy"`. `public/thumbs/index.json` lists them; the service worker (v14) saves all of them when the app warms the offline cache.
- **Matching**: `lib/thumbs.ts` + `lib/thumb-rules.json`. The rules run on the item's own name (text before the first `:` `(` `,` ` for ` ...). The first rule that matches wins. Seed bank rows use their id (`crop-tomato`, `plant-apple`). A rule whose picture is missing, or an item with no rule, shows a line icon for its category.
- **Manifest**: `data/shared/thumbnails.json` holds every picture's title, photographer, license, source link, the rules and the icons. `lib/thumb-rules.json` is the compact copy the app reads.
- **Add or change a picture**: add a 112×112 WebP to `public/thumbs`, add it to the manifest (with its license), add its name to `index.json`, and add or edit a rule. Use only public domain, CC0, CC BY or CC BY-SA photos; do not use retailer photos for list items.
- **Deals**: a deal with a product page link (`/product/`, `/products/`, `/ip/`, `/dp/` ...) shows the store's own picture. `GET /api/households/:id/deals/:dealId/image` reads that page's `og:image` (first 400 KB, 4 s) and redirects to it, so no schema change and nothing is stored. Weekly-ad links, or any failure, fall back to the item's thumbnail.
- **Print**: thumbnails print small and faint (grayscale, 50% opacity).
