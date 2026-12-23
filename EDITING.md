# Editing this site

This is a note for changing words on the site without being a programmer. The site is a local preview. Do not put it on the public internet from here, and do not paste real family names or personal details into the lists.

## Run it on your computer

You need Node.js installed. In a terminal, from this folder:

```bash
npm ci
npm run dev
```

Open the address it prints, usually http://localhost:3000. Stop the site with Ctrl+C.

`npm ci` installs the exact packages this project uses. Run it again after you pull new changes.

## Where the words live

Open these files in any text editor. Save, and the local site refreshes.

| What you want to change | File |
| --- | --- |
| The name in the browser tab, and the short description under it | `app/layout.tsx` (the `title` and `description` lines) |
| A single page's browser-tab title, such as Sign in or Terms | The `title` line at the top of that page under `app/`. For example `app/signup/page.tsx` and `app/upgrade/page.tsx` |
| Home-page plan cards | `components/public-home.tsx` |
| Front-page Premium tour video | Replace `public/video/pbr-premium-walkthrough.mp4` and the poster, then check the paths in `lib/site-videos.ts` |
| Tier names, monthly prices, yearly prices, and the bullet lists on the plan page | `lib/pricing.ts` (`PLANS` and `YEARLY_PRICE`) |
| Which tier unlocks a feature (the lock, not only the words). Leaderboard groups are Plus. | `lib/pricing.ts` (`FEATURE_TIER`) |
| The sentence at the top of the plan page | `app/upgrade/page.tsx` |
| Terms | `app/legal/terms/page.tsx` |
| Privacy | `app/legal/privacy/page.tsx` |
| Refunds | `app/legal/refunds/page.tsx` |
| Contact | `app/contact/page.tsx` |
| The stockpile lists themselves | files under `data/` |

The plan-page prices come from `lib/pricing.ts`. If you change a price there, change the same number in `app/upgrade/page.tsx` and `components/public-home.tsx` so the pages agree. Stripe still charges whatever price is attached to the price id in the host's settings. Changing the words does not change a real charge.

Legal pages are placeholders. A lawyer should review them before anyone pays.

## Keep secrets out of the repo

Never commit a password, a Stripe key, a database token, or a file named `.env` or `.env.local`.

- Copy `.env.example` to `.env.local` on your own machine and fill that copy in.
- `.env.local` and the local database folder `.data/` stay on your computer. They are not part of the repo.
- Placeholders in `.env.example` are fine. A real `sk_test_`, `sk_live_`, `whsec_`, or Turso token is not.
- This preview refuses live Stripe keys (`sk_live_`). Use test keys only, and only in `.env.local`.
