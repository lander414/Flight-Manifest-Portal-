-- =============================================================================
-- Migration 0006: Row Level Security (RLS) & Private Document Storage Bucket
-- SAFETY: Strictly scopes policies to fmp_* tables and fmp-documents bucket.
-- =============================================================================

ALTER TABLE public.fmp_airlines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_master_facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_master_flight_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_flights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_flight_manifests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_manifest_amendment_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_variance_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_exemption_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_counter_refund_monthly_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_counter_refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_psc_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_billing_soas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_billing_soa_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_credit_debit_memos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_payment_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_lease_revenue_share_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fmp_audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper function returning current user's FMP role and tenant airline_id
CREATE OR REPLACE FUNCTION public.fmp_current_user_airline_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT airline_id
  FROM public.fmp_users
  WHERE email = (auth.jwt() ->> 'email')
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.fmp_is_internal_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.fmp_users
    WHERE email = (auth.jwt() ->> 'email')
      AND is_active = true
      AND role NOT IN ('AIRLINE_STATION', 'AIRLINE_HQ')
  );
$$;

-- Tenant-isolated SELECT policy on fmp_flights (External Airlines see ONLY own flights)
DROP POLICY IF EXISTS fmp_flights_select_policy ON public.fmp_flights;
CREATE POLICY fmp_flights_select_policy ON public.fmp_flights
FOR SELECT TO authenticated
USING (
  public.fmp_is_internal_user()
  OR airline_id = public.fmp_current_user_airline_id()
);

-- Tenant-isolated SELECT policy on fmp_flight_manifests
DROP POLICY IF EXISTS fmp_manifests_select_policy ON public.fmp_flight_manifests;
CREATE POLICY fmp_manifests_select_policy ON public.fmp_flight_manifests
FOR SELECT TO authenticated
USING (
  public.fmp_is_internal_user()
  OR airline_id = public.fmp_current_user_airline_id()
);

-- Internal read-only policy on fmp_audit_logs (append-only via service role)
DROP POLICY IF EXISTS fmp_audit_logs_select_policy ON public.fmp_audit_logs;
CREATE POLICY fmp_audit_logs_select_policy ON public.fmp_audit_logs
FOR SELECT TO authenticated
USING (public.fmp_is_internal_user());

-- Provision private fmp-documents storage bucket (15 MiB limit) if storage schema exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'storage' AND table_name = 'buckets') THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'fmp-documents',
      'fmp-documents',
      false,
      15728640,
      ARRAY[
        'application/pdf',
        'text/plain',
        'text/csv',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'image/png',
        'image/jpeg'
      ]
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
