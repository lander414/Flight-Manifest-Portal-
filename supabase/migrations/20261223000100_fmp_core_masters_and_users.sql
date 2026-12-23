-- =============================================================================
-- Migration 0001: LIPAD Flight Manifest Portal (FMP) Core Masters & Users
-- SAFETY: Strictly prefixed fmp_* for safe coexistence on shared TEST Supabase.
--         Additive only (IF NOT EXISTS). Never touches non-fmp_* tables.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Commercial & General Aviation Airlines Master
CREATE TABLE IF NOT EXISTS public.fmp_airlines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  iata_code text NOT NULL,
  icao_code text,
  name text NOT NULL,
  carrier_type text NOT NULL CHECK (carrier_type IN ('INTERNATIONAL', 'DOMESTIC', 'GA_CHARTER')),
  counter_refund_applicable boolean NOT NULL DEFAULT true,
  is_onboarded boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  billing_email text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_airlines_iata_code_key UNIQUE (iata_code)
);

-- 2. Terminal / Facility Master (BR-03 Dual Tagging & BR-04 PSC Chargeability)
CREATE TABLE IF NOT EXISTS public.fmp_master_facilities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  name text NOT NULL,
  is_psc_chargeable boolean NOT NULL DEFAULT true,
  is_lease_revenue_share boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_master_facilities_code_key UNIQUE (code)
);

-- 3. Flight Category Master (BR-03 Dual Tagging — includes Ferry - GA)
CREATE TABLE IF NOT EXISTS public.fmp_master_flight_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL,
  label text NOT NULL,
  default_psc_billable boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_master_flight_categories_code_key UNIQUE (code)
);

-- 4. Application Users & 8-Role RBAC (with Airline Tenant Isolation)
CREATE TABLE IF NOT EXISTS public.fmp_users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (
    role IN (
      'SYSTEM_ADMIN',
      'FINANCE_MANAGER',
      'OPS_PLANNING',
      'AIRSIDE_OPS',
      'PSC',
      'BILLING_AR',
      'TREASURY',
      'AIRLINE_STATION',
      'AIRLINE_HQ'
    )
  ),
  airline_id uuid REFERENCES public.fmp_airlines (id) ON DELETE SET NULL,
  department text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_users_email_key UNIQUE (email),
  CONSTRAINT fmp_users_external_airline_check CHECK (
    (role IN ('AIRLINE_STATION', 'AIRLINE_HQ') AND airline_id IS NOT NULL)
    OR (role NOT IN ('AIRLINE_STATION', 'AIRLINE_HQ'))
  )
);

-- 5. Configurable Policy Settings (GAP-01 through GAP-05)
CREATE TABLE IF NOT EXISTS public.fmp_system_settings (
  setting_key text PRIMARY KEY,
  policy_id text NOT NULL,
  label text NOT NULL,
  description text,
  value_json jsonb NOT NULL,
  updated_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
