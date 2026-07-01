## CareRoute

Healthcare navigation and personal health record web app with patient and provider portals.

## Getting Started

Run the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Environment Check

1. Add `.env.local` from `.env.local.example`.
2. Run `pnpm dev`.
3. Visit `/api/health`.
4. Visit `/api/ai/health`.
5. Visit `/setup-check`.

## Supabase SQL

Run the SQL setup in this order:

1. `schema.sql`
2. `rls.sql`
3. `seed.sql`

See [`supabase/README.md`](./supabase/README.md) for SQL setup notes.

## Verification

- `pnpm run typecheck`
- `pnpm run lint`
- `pnpm run build`

Do not expose `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_API_KEY`, or `GROQ_API_KEY` to the browser.
