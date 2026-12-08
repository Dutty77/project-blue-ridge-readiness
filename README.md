# Project Blue Ridge Readiness

Local preview of a public emergency-preparedness and stockpile planning app. Owner: Sarah Dutton. One demo household ships with the sample lists. Do not add real names or personal data.

This preview is not deployed, does not use an existing Vercel project or database, and does not connect a live payment account. Stripe is test mode only, and the checked-in env example uses placeholders.

The week-by-week food, health, and gear lists are the existing ones. New accounts, households, and billing live in separate modules (`lib/accounts.ts`, `lib/tenant.ts`, `lib/entitlements.ts`, `lib/billing.ts`) so a newer copy of the list app can be merged with a smaller diff.

## Run it locally

```bash
npm ci
npm run dev
```

Open the address Next prints (usually http://localhost:3000). Create an account, finish the household step, then use the lists.

```bash
npm test
npm run build
```

With no Turso variables, accounts and checks are stored in `.data/blue-ridge.sqlite` (Node's SQLite). That folder is gitignored.

To use the libSQL client against a local file instead:

```bash
TURSO_DATABASE_URL='file:./blue-ridge-libsql.db' npm run dev
```

Leave `TURSO_AUTH_TOKEN` unset for a file URL.

### Point it at a new Turso database later

Create a **new** Turso database. Do not reuse a family or existing project database.

```bash
export TURSO_DATABASE_URL='libsql://your-new-db-your-org.turso.io'
export TURSO_AUTH_TOKEN='paste-the-new-token'
npm run db:migrate
```

`npm run db:migrate` creates tables and seeds the demo household lists from `data/`. It does not copy accounts. Put the same two variables in the host's environment when you eventually deploy. Do not commit the token.

## Accounts

Sign-up is email and password. Passwords are hashed with the existing scrypt helper. The session is a random id in the `sessions` table, sent as the `drp_session` cookie (`HttpOnly`, `SameSite=Lax`, `Secure` on https).

There is no household code. Each new account gets its own household and an onboarding step: people and ages, pets, a place, and a ZIP code. The demo household at `/h/demo` stays a read-only sample.

Email confirmation and password reset links are printed in the server console in this preview. There is no mail provider. Google sign-in is implemented and stays off until `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set.

The first account is an owner. `OWNER_EMAIL` is also an owner when that address signs up. Owner tools only see that owner's household. The old bearer tokens (`HELP_ADMIN_TOKEN`, `DEALS_ADMIN_TOKEN`) and household read tokens no longer open other people's data.

## Plans

There is no free plan and no free trial. A new account chooses a plan after onboarding. Until then the household is locked. One check, `lib/entitlements.ts`, reads the `subscriptions` table. Each tier includes everything below it. The demo household stays a read-only sample.

| | Basic | Plus | Premium |
| --- | --- | --- | --- |
| Price | $2.99/month only | $5.99/month or $59.99/year (save about $12) | $9.99/month or $99.99/year (save about $20) |
| Browse lists, categories, and guides | Yes | Yes | Yes |
| Planner pages | Preview only | Full planners | Full planners |
| Add and edit inventory items | Yes, no item cap | Yes | Yes |
| Household and location filters | No, generic lists | Yes | Yes |
| Deals and store Maps links | No | Yes | Yes |
| Print binder, PDF lists, spreadsheets | No | Yes | Yes |
| Power, seed bank, livestock, hunting planners | No | Yes | Yes |
| Private leaderboard groups | No | Yes | Yes |
| Food by macros, barcode and photo scanning | No | No | Yes |
| Receipt photos and the receipt checklist | No | No | Yes |
| Invite family to the same household | No | No | Yes |

The plan page is `/upgrade`, with a Monthly / Yearly toggle. Checkout calls Stripe only when a test secret (`sk_test_…`) and the five test price ids are set. Live keys (`sk_live_…`) are refused. The webhook is `POST /api/billing/webhook`. It checks the Stripe signature and maps each price id to Basic, Plus, or Premium. Cancel and a lower price both update access.

On `npm run dev`, or when `BILLING_DEV_TOGGLE=1`, the plan page can grant Basic, Plus, or Premium on this machine without Stripe. Set `BILLING_DEV_TOGGLE=0` to hide that switch.

## Environment variables

Copy `.env.example` to `.env.local`.

| Variable | Purpose |
| --- | --- |
| `TURSO_DATABASE_URL` | Unset for local SQLite. `file:…` for a libSQL file. `libsql://…` for a new Turso database. |
| `TURSO_AUTH_TOKEN` | Required only for a remote Turso URL. |
| `APP_URL` | Origin used in logged email links and Stripe return URLs. Default `http://localhost:3000`. |
| `OWNER_EMAIL` | Optional extra owner address. |
| `STRIPE_SECRET_KEY` | Test secret only. Placeholder disables Checkout. |
| `STRIPE_WEBHOOK_SECRET` | Test webhook secret (`whsec_…`). |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Test publishable key, unused until Checkout is configured. |
| `STRIPE_PRICE_BASIC_MONTHLY` | Test price id for Basic at $2.99/month. |
| `STRIPE_PRICE_PLUS_MONTHLY` `STRIPE_PRICE_PLUS_YEARLY` | Test price ids for Plus at $5.99/month and $59.99/year. |
| `STRIPE_PRICE_PREMIUM_MONTHLY` `STRIPE_PRICE_PREMIUM_YEARLY` | Test price ids for Premium at $9.99/month and $99.99/year. |
| `BILLING_DEV_TOGGLE` | `1` shows the local plan switch. `0` hides it. |
| `GOOGLE_CLIENT_ID` `GOOGLE_CLIENT_SECRET` | Both required or Google sign-in stays off. |
| `NEXT_PUBLIC_SHOW_PLANNER` | `0` hides the power planner. Default on. |
| `NEXT_PUBLIC_SHOW_LEADERBOARD` | `0` hides the leaderboard. Plus and Premium households opt in to private groups. |

## Before a real launch

- Legal review of the Terms, Privacy, and Refund pages. They are marked PLACEHOLDER. Support address: support@projectblueridgereadiness.com.
- A real Stripe account, live mode only after review, with real price ids. Remove the local plan switch in production (`BILLING_DEV_TOGGLE=0`).
- A new Turso database and token. Not an existing one.
- New hosting. Do not link or deploy an existing Vercel project. See `DEPLOY.md`.
- A real email sender so verification and reset links are not printed to the console.
- Google OAuth credentials, if Google sign-in should be on.
- App store wrapper, if you want iOS and Android. Not built in this preview.

## iOS and Android later (Capacitor and RevenueCat)

Not built now. When you wrap it:

- Keep using the hosted Next.js app inside a Capacitor webview. The API routes, session cookie, and database do not work as a fully static export.
- Set `APP_URL` to the public https origin. Capacitor needs that origin in the server cookie and in Stripe return URLs.
- Add RevenueCat for App Store and Play billing. Point a RevenueCat webhook at a new route that calls `grantPlan` in `lib/billing.ts`, the same function Stripe's webhook uses, so `lib/entitlements.ts` stays the only check.
- Keep Stripe for the website. Store prices should match Basic $2.99/month, Plus $5.99/month or $59.99/year, and Premium $9.99/month or $99.99/year.
- Ship the same Basic / Plus / Premium split. Do not add a second entitlement flag in the UI.

## Lists

Prices were checked December 4, 2026. The site does not invent a price. **Estimate**, **Listed**, and **Verified** mean what they meant in that check.

Edit files in `data/` to change a list. You do not edit the React pages to change a price. Households created at sign-up read the shared files in `data/` until a row is saved for that household. The demo copy is `data/households/demo/`.
