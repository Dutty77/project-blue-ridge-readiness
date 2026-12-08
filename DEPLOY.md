# Deploy Project Blue Ridge Readiness on Vercel Hobby and Turso

Run these commands from the project directory on a machine where the Vercel CLI is logged in (`npx vercel login`). The only environment variables the app reads are `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`. Sessions are random ids stored in Turso, so there is no session secret to generate.

## 1. Install

```bash
npm ci
```

## 2. Create the Turso database

In the Turso dashboard, create a database and a token. The URL looks like `libsql://your-db-name-your-org.turso.io`.

Seed that database from the files in `data/`. This creates the tables if they are missing, then loads the households, their lists, family codes, and read tokens. It does not copy any local accounts. Running it again does not overwrite list edits already stored in Turso.

```bash
export TURSO_DATABASE_URL='libsql://your-db-name-your-org.turso.io'
export TURSO_AUTH_TOKEN='paste-the-token'
npm run db:migrate
```

A local file URL also works when you want to try the same path without Turso. Leave the token unset:

```bash
TURSO_DATABASE_URL='file:./blue-ridge-libsql.db' npm run db:migrate
```

## 3. Put the same variables on the Vercel project

```bash
npx vercel link
printf '%s' "$TURSO_DATABASE_URL" | npx vercel env add TURSO_DATABASE_URL production
printf '%s' "$TURSO_AUTH_TOKEN" | npx vercel env add TURSO_AUTH_TOKEN production
```

Add the same two variables for Preview if you use preview deployments. Do not commit the token.

## 4. Deploy

```bash
npx vercel deploy --prod
```

Vercel builds this as a Next.js app. No `vercel.json` is required. The first request also creates any missing tables, so a forgotten migrate still boots. Run the migrate above anyway so the household lists, codes, and tokens are loaded before anyone signs up.

## Household codes

This public copy ships with one example household (`demo`, "Demo Household") in `data/access.json`, with placeholder values `demo-join-code` and `demo-read-token-not-a-secret`. They are not secrets and must be replaced.

The current model has no self-service account creation: sign-up needs a household `code` from `data/access.json`, and the new user is attached to that household. A paid public app needs real sign-up (email or social login), per-buyer households created at sign-up, and subscription / in-app upgrade handling. See SCRUB-NOTES.md.

Read tokens for `GET /api/households/<id>/export.json` are in `data/access.json` too.

## What is stored where

- Food, health, weekly lists, gear, stores, meals, and the plan are bundled under `data/` and seeded into Turso.
- Accounts, sessions, checks, profiles, and photos are only in Turso (or the local SQLite file when the Turso variables are unset).
- Photos are JPEG, compressed in the browser to about 300 KB, then saved as base64 in the `photos` table. The Vercel disk is not used.
- The session cookie is `Secure` when the site is served over https, including `https://*.vercel.app`.
