# RigLog

Offline-first maintenance scheduler and permit-to-work app for drilling rigs and service companies in Nigeria.

- Works with no signal: every form is saved on the phone first and uploads when signal returns.
- Each company's records are private to that company (Supabase row-level security, see `supabase/schema.sql`).
- Preventive maintenance schedule (days or run hours), inspection checklists with S / M / D / CA / OOS / N/A codes, work orders, permits to work with signatures, PDF and Excel export.
- Ships with generic starter checklists. Companies import their own checklist library as CSV; company documents are never stored in this repo.

## Use it
Open the hosted page, create an account, then create your company or join one with its 8-character join code.

## Run your own back end
1. Create a Supabase project and run `supabase/schema.sql` in its SQL Editor.
2. Put the project URL and publishable key in `config.js`. The publishable key is public by design; never put the secret key in the app.
3. Host the folder on any static host (GitHub Pages works).

Status: pilot.
