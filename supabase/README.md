# Planning with friends (Supabase)

Only plans someone shares go online. Everything else stays in the browser.

## Setup (once)
1. Create a Supabase project. Turn on **Authentication → Sign In / Providers → Allow anonymous sign-ins**.
2. Apply `migrations/20261204190000_shared_plans.sql` (SQL editor, `supabase db push`, or the Supabase connector).
3. **Authentication → URL Configuration**: Site URL = the live site; add the Vercel preview pattern to redirect URLs (for email links).
4. In Vercel, set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (Production and Preview). Never the secret key.

Without those two variables the app works exactly as before, and "Invite friends" says the feature is off.

## Testing the access rules
`tests/` runs on plain Postgres 16 with a stub for Supabase's `auth` schema:
`psql -f tests/00_supabase_stub.sql`, then the migration, then `psql -f tests/shared_plans_scenario.sql`.
Expected: strangers see nothing, friends can only edit their own places, the owner can remove anything, and old invite links stop working after a reset.
