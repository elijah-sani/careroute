# CareRoute Supabase Setup

Run the SQL files in this order:

1. `schema.sql`
2. `rls.sql`
3. `seed.sql`

What each file contains:

- `schema.sql`: enum types, helper trigger function, CareRoute core tables, indexes, and `updated_at` triggers.
- `rls.sql`: row level security enablement plus prototype-safe access policies for patients, providers, and verified provider discovery.
- `seed.sql`: 12 fictional verified providers around Jos, Plateau State across hospitals, clinics, laboratories, and pharmacies.

Notes:

- Do not run `seed.sql` in production unchanged if you already have real provider data.
- The RLS policies intentionally avoid broad read access to patient health records.
