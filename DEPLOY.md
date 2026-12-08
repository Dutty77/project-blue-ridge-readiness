# Deploy later — not this preview

Do not deploy this preview. Do not run `vercel link` against an existing project. Do not point `TURSO_DATABASE_URL` at an existing database. Do not put a live Stripe key in the environment.

When a real launch is ready, use a new host and a new Turso database. The steps that used to deploy the family app are intentionally not repeated here. Local setup, env vars, and the launch checklist are in `README.md`.

What a later host needs:

- `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` for the new database, then `npm run db:migrate` before the first sign-up.
- `APP_URL` set to the public https origin.
- Stripe test keys until you are ready to charge, then live keys only after the legal pages are reviewed. `BILLING_DEV_TOGGLE=0`.
- No `HELP_ADMIN_TOKEN` or `DEALS_ADMIN_TOKEN`. Those tokens are not accepted.

The app also creates tables on the first request if migrate was skipped. Run migrate anyway so the demo lists are loaded.
