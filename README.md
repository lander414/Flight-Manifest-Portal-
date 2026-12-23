# LIPAD — Flight Manifest Portal (CRK)

Unified multi-user passenger revenue & flight monitoring platform for **Operations Planning, Airside Operations, Passenger Service Count (`PSC`), Billing & AR, Treasury & Collections, Finance, and Commercial Airlines**.

Styled strictly to LIPAD corporate UI/UX standards (`#003087` Navy, `#fe5000` Orange, `Inter`, Tailwind CSS v4, `shadcn/ui`).

---

## Production Safety & Zero-Interference Guarantees

- **Standalone Repository:** Completely isolated from all other LIPAD systems. Contains zero credentials, project refs, OAuth IDs, or endpoints belonging to any other company app.
- **Offline Preview Default:** Runs cleanly in `FMP_DATA_MODE=mock` out of the box with all 8 seeded demo flights (`SQ915`, `PR2831`, `5J612`, `5J321`, `KE624`, `EK337`, `Z2881`, `GA-8891`)—zero remote DB connection required.
- **`fmp_*` Strict Namespace:** All 6 prepared Postgres 17 Supabase migrations (`supabase/migrations/`) use additive, idempotent `fmp_*` objects so the portal can safely coexist on a shared LIPAD TEST Supabase instance without ever touching unrelated tables.
- **Manual-Only Production CI:** `.github/workflows/supabase-production-migration.yml` runs strictly on manual `workflow_dispatch` with explicit confirmation and namespace guards.

---

## Quick Start (Local Preview)

```bash
npm install
npm run dev
# Open http://localhost:3007
```

## Quality Gates

```bash
npm run test:run     # Vitest domain, RBAC, concurrency & export unit tests
npm run build:super  # Prettier format + TypeScript check + ESLint + Next.js production build
```

## Connecting Supabase When Ready

1. Copy `.env.example` to `.env.local` and fill in your dedicated FMP Supabase keys (`NEXT_PUBLIC_SUPABASE_URL_FMP`, `NEXT_PUBLIC_SUPABASE_ANON_KEY_FMP`, `SUPABASE_SECRET_KEY_FMP`).
2. Link your dedicated TEST project:
   ```bash
   supabase link --project-ref <YOUR_FMP_TEST_PROJECT_REF>
   npm run db:test:push
   ```
3. Set `FMP_DATA_MODE=supabase` in `.env.local`.
