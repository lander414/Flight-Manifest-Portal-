-- =============================================================================
-- Migration 0002: Flights (FM), Two-Stage Manifests, Amendments & Variances
-- SAFETY: Strictly prefixed fmp_*. Additive only.
-- =============================================================================

-- 6. Single-Point Flight Monitoring Record (BR-01, BR-02, BR-03, BR-04, BR-05)
CREATE TABLE IF NOT EXISTS public.fmp_flights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fm_date date NOT NULL,
  check_in_date date NOT NULL,
  revenue_month text NOT NULL CHECK (revenue_month ~ '^\d{4}-\d{2}$'),
  flight_number text NOT NULL,
  direction text NOT NULL DEFAULT 'DEPARTURE' CHECK (direction IN ('DEPARTURE', 'ARRIVAL')),
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  facility_id uuid NOT NULL REFERENCES public.fmp_master_facilities (id) ON DELETE RESTRICT,
  category_id uuid NOT NULL REFERENCES public.fmp_master_flight_categories (id) ON DELETE RESTRICT,
  aircraft_type text,
  tail_number text,
  origin_iata text NOT NULL DEFAULT 'CRK',
  destination_iata text NOT NULL,
  bay_number text,
  std_utc timestamptz,
  atd_utc timestamptz,
  sta_utc timestamptz,
  ata_utc timestamptz,
  ops_status text NOT NULL DEFAULT 'DEPARTED' CHECK (
    ops_status IN ('SCHEDULED', 'BOARDING', 'DEPARTED', 'DIVERTED', 'CANCELLED', 'RETURN_TO_BAY')
  ),
  ops_adult_pax integer NOT NULL DEFAULT 0 CHECK (ops_adult_pax >= 0),
  ops_infant_pax integer NOT NULL DEFAULT 0 CHECK (ops_infant_pax >= 0),
  ops_exempt_pax integer NOT NULL DEFAULT 0 CHECK (ops_exempt_pax >= 0),
  is_crossover_day boolean NOT NULL DEFAULT false,
  is_psc_billable boolean NOT NULL DEFAULT true,
  is_ga_advisory boolean NOT NULL DEFAULT false,
  remarks text,
  row_version integer NOT NULL DEFAULT 1,
  created_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_flights_unique_business_key UNIQUE (fm_date, flight_number, direction)
);

-- 7. Versioned Two-Stage Airline Manifests (BR-07, BR-08)
CREATE TABLE IF NOT EXISTS public.fmp_flight_manifests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_id uuid NOT NULL REFERENCES public.fmp_flights (id) ON DELETE CASCADE,
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  version_no integer NOT NULL DEFAULT 1 CHECK (version_no >= 1),
  is_current boolean NOT NULL DEFAULT true,
  stage text NOT NULL CHECK (
    stage IN (
      'PENDING_MANIFEST',
      'OVERDUE_MISSING',
      'STATION_PROVISIONAL',
      'MAIN_AIRLINE_LOCKED',
      'AMENDMENT_PENDING',
      'FROZEN_FOR_SOA'
    )
  ),
  submission_channel text NOT NULL DEFAULT 'PORTAL_WEB' CHECK (
    submission_channel IN ('PORTAL_WEB', 'PORTAL_CSV', 'UPLOAD_ON_BEHALF')
  ),
  reported_status text NOT NULL DEFAULT 'DEPARTED' CHECK (
    reported_status IN ('DEPARTED', 'DIVERTED', 'CANCELLED')
  ),
  adult_pax integer NOT NULL DEFAULT 0 CHECK (adult_pax >= 0),
  infant_pax integer NOT NULL DEFAULT 0 CHECK (infant_pax >= 0),
  exempt_pax integer NOT NULL DEFAULT 0 CHECK (exempt_pax >= 0),
  offloaded_pax integer NOT NULL DEFAULT 0 CHECK (offloaded_pax >= 0),
  offload_reason text,
  email_reference text,
  attachment_name text,
  attachment_path text,
  submitted_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  submitted_at timestamptz,
  locked_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  locked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_flight_manifests_flight_version_key UNIQUE (flight_id, version_no)
);

-- 8. Post-Lock Amendment Requests (BR-09 — Mandatory PDF + Ops & PSC Dual Approval)
CREATE TABLE IF NOT EXISTS public.fmp_manifest_amendment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_id uuid NOT NULL REFERENCES public.fmp_flights (id) ON DELETE CASCADE,
  manifest_id uuid NOT NULL REFERENCES public.fmp_flight_manifests (id) ON DELETE CASCADE,
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  reason_code text NOT NULL CHECK (
    reason_code IN ('SELF_OFFLOAD', 'INFANT_CORRECTION', 'EXEMPTION_ADJUSTMENT', 'STATUS_CORRECTION', 'OTHER')
  ),
  reason_notes text NOT NULL,
  proposed_adult_pax integer NOT NULL CHECK (proposed_adult_pax >= 0),
  proposed_infant_pax integer NOT NULL CHECK (proposed_infant_pax >= 0),
  proposed_exempt_pax integer NOT NULL DEFAULT 0 CHECK (proposed_exempt_pax >= 0),
  proposed_offloaded_pax integer NOT NULL DEFAULT 0 CHECK (proposed_offloaded_pax >= 0),
  proof_pdf_name text NOT NULL,
  proof_pdf_path text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING_DUAL_APPROVAL' CHECK (
    status IN ('PENDING_DUAL_APPROVAL', 'APPROVED', 'REJECTED')
  ),
  ops_approved_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  ops_approved_at timestamptz,
  psc_approved_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  psc_approved_at timestamptz,
  rejected_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  rejected_at timestamptz,
  rejection_notes text,
  requested_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. 5-Rule Automated Variance Records (BR-06, BR-10)
CREATE TABLE IF NOT EXISTS public.fmp_variance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_id uuid NOT NULL REFERENCES public.fmp_flights (id) ON DELETE CASCADE,
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  rule_code text NOT NULL CHECK (
    rule_code IN (
      'TOTAL_MISMATCH',
      'BREAKDOWN_MISMATCH',
      'MISSING_MANIFEST',
      'STATUS_CONFLICT',
      'CROSSOVER_FLAG'
    )
  ),
  severity text NOT NULL DEFAULT 'HIGH' CHECK (severity IN ('INFO', 'MEDIUM', 'HIGH', 'CRITICAL')),
  status text NOT NULL DEFAULT 'OPEN' CHECK (
    status IN ('OPEN', 'DISPUTE_PENDING_FINANCE', 'RESOLVED', 'WAIVED')
  ),
  summary text NOT NULL,
  diff_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolution_notes text,
  resolved_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
