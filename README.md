# CareRoute

CareRoute opens with Speak and Type. Patients can continue conversations, attach private photos or voice notes, search verified providers, review a summary before sharing it and read the provider’s visit record. Providers use separate accounts to redeem a facility-specific code and record a visit.

## Local development

Use Node.js 24 and the pinned pnpm version.

```sh
corepack pnpm install --frozen-lockfile
cp .env.local.example .env.local
```

Set the Supabase URL and anon key in `.env.local`, plus the server-only `SUPABASE_SERVICE_ROLE_KEY` and `GROQ_API_KEY`. Start the app with `corepack pnpm dev` and open the local URL it prints. The setup page at `/setup-check` displays the database connection and Groq configuration status.

For a fresh Supabase database, apply these files in order.

1. `supabase/schema.sql`
2. `supabase/rls.sql`
3. `supabase/migrations/20261208_care_workflows.sql`

For an existing installation of the original schema, apply just the migration. Use `supabase/seed.sql` only for fictional development data. Configure email confirmation and your project’s redirect URL in Supabase Auth. A trusted operator reviews facility credentials before enabling provider verification. Review accounts marked verified by the older automatic signup flow before enabling handoffs.

The patient reviews and approves exactly the summary the named facility can read. Codes expire after one hour and support a single redemption. The patient can revoke access after redemption. A provider can finish a visit while the grant is open. Old codes without an approved summary must be reissued.

## AI and location

Groq hosts the text, safety screen, vision, public reference search and transcription models. The patient’s browser handles map coordinates after a location request. Reminders are stored in Treatments, where patients can pause or resume them.

## Verification

Run `corepack pnpm typecheck`, `corepack pnpm lint`, `corepack pnpm test` and `corepack pnpm build`. The database regression test uses an isolated PostgreSQL engine with synthetic roles, grants and data. See [VerificationChecklist.md](./VerificationChecklist.md) for integration checks.

## Protected hosted preview

Deploy this branch as a protected [Vercel preview](https://vercel.com/docs/deployments/environments), using Node.js 24 and an isolated Supabase project. Configure the same Supabase and Groq settings listed above as **Preview** variables and redeploy after changing them. Keep the Supabase service-role and Groq keys server-side. Add the test deployment's allowed URL to [Supabase Auth redirect settings](https://supabase.com/docs/guides/auth/redirect-urls).

Apply the database scripts before testing authenticated routes. Use synthetic accounts only; the seed file contains fictional providers and must not be applied to production. Keep preview uploads below 4 MB including room for form encoding because [Vercel Functions impose a 4.5 MB request limit](https://vercel.com/docs/functions/limitations). Do not accept real patient data on the preview.
