-- =============================================================================
-- Migration 0005: Reporting Views, Optimistic Lock RPC & Performance Indexes
-- SAFETY: Strictly prefixed fmp_*. Additive only.
-- =============================================================================

-- Indexes targeting <500ms FM Grid, Portal & Variance queries
CREATE INDEX IF NOT EXISTS idx_fmp_flights_fm_date ON public.fmp_flights (fm_date DESC);
CREATE INDEX IF NOT EXISTS idx_fmp_flights_revenue_month ON public.fmp_flights (revenue_month);
CREATE INDEX IF NOT EXISTS idx_fmp_flights_airline ON public.fmp_flights (airline_id);
CREATE INDEX IF NOT EXISTS idx_fmp_manifests_flight_current ON public.fmp_flight_manifests (flight_id) WHERE is_current = true;
CREATE INDEX IF NOT EXISTS idx_fmp_variances_flight_status ON public.fmp_variance_records (flight_id, status);
CREATE INDEX IF NOT EXISTS idx_fmp_audit_logs_created_at ON public.fmp_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fmp_audit_logs_entity ON public.fmp_audit_logs (entity_type, entity_id);

-- View 1: Main Reconciliation Report with Inline Crossover Remarks (Treasury Q4)
CREATE OR REPLACE VIEW public.fmp_v_reconciliation_report AS
SELECT
  f.id AS flight_id,
  f.fm_date,
  f.check_in_date,
  f.revenue_month,
  f.flight_number,
  a.iata_code AS airline_code,
  a.name AS airline_name,
  a.carrier_type,
  a.counter_refund_applicable,
  fac.code AS facility_code,
  cat.code AS category_code,
  f.origin_iata,
  f.destination_iata,
  f.ops_status,
  f.ops_adult_pax,
  f.ops_infant_pax,
  f.ops_exempt_pax,
  (f.ops_adult_pax + f.ops_infant_pax) AS ops_total_pax,
  COALESCE(m.stage, 'PENDING_MANIFEST') AS manifest_stage,
  COALESCE(m.version_no, 0) AS manifest_version,
  COALESCE(m.adult_pax, 0) AS airline_adult_pax,
  COALESCE(m.infant_pax, 0) AS airline_infant_pax,
  COALESCE(m.exempt_pax, 0) AS airline_exempt_pax,
  COALESCE(m.offloaded_pax, 0) AS offloaded_pax,
  (COALESCE(m.adult_pax, 0) + COALESCE(m.infant_pax, 0)) AS airline_total_pax,
  f.is_crossover_day,
  CASE
    WHEN f.is_crossover_day THEN
      'CROSSOVER DAY: Check-In ' || to_char(f.check_in_date, 'YYYY-MM-DD') ||
      ' / Takeoff ' || to_char(f.fm_date, 'YYYY-MM-DD') ||
      ' (Revenue Month: ' || f.revenue_month || ')'
    ELSE NULL
  END AS inline_crossover_remark,
  f.is_psc_billable,
  (
    SELECT count(*)::integer
    FROM public.fmp_variance_records v
    WHERE v.flight_id = f.id
      AND v.status IN ('OPEN', 'DISPUTE_PENDING_FINANCE')
  ) AS open_variance_count
FROM public.fmp_flights f
JOIN public.fmp_airlines a ON a.id = f.airline_id
JOIN public.fmp_master_facilities fac ON fac.id = f.facility_id
JOIN public.fmp_master_flight_categories cat ON cat.id = f.category_id
LEFT JOIN public.fmp_flight_manifests m
  ON m.flight_id = f.id AND m.is_current = true;

-- View 2: Ops Resource 12:00 PM Daily Lock Tracker
CREATE OR REPLACE VIEW public.fmp_v_resource_daily_lock_summary AS
SELECT
  a.id AS airline_id,
  a.iata_code,
  a.name AS airline_name,
  count(f.id) FILTER (WHERE f.is_psc_billable = true)::integer AS total_billable_flights,
  count(f.id) FILTER (
    WHERE f.is_psc_billable = true
      AND m.stage IN ('MAIN_AIRLINE_LOCKED', 'FROZEN_FOR_SOA')
  )::integer AS locked_flights,
  count(f.id) FILTER (
    WHERE f.is_psc_billable = true
      AND m.stage = 'STATION_PROVISIONAL'
  )::integer AS provisional_flights,
  count(f.id) FILTER (
    WHERE f.is_psc_billable = true
      AND (m.id IS NULL OR m.stage IN ('PENDING_MANIFEST', 'OVERDUE_MISSING'))
  )::integer AS missing_or_pending_flights
FROM public.fmp_airlines a
LEFT JOIN public.fmp_flights f ON f.airline_id = a.id
LEFT JOIN public.fmp_flight_manifests m ON m.flight_id = f.id AND m.is_current = true
GROUP BY a.id, a.iata_code, a.name;

-- Optimistic Locking Update RPC (BR-02 — prevents silent overwrite)
CREATE OR REPLACE FUNCTION public.fmp_update_flight_optimistic(
  p_flight_id uuid,
  p_expected_version integer,
  p_ops_adult_pax integer,
  p_ops_infant_pax integer,
  p_ops_exempt_pax integer,
  p_bay_number text,
  p_ops_status text,
  p_remarks text,
  p_updated_by uuid
)
RETURNS TABLE (updated boolean, current_version integer)
LANGUAGE plpgsql
AS $$
DECLARE
  v_new_version integer;
  v_existing_version integer;
BEGIN
  UPDATE public.fmp_flights
  SET
    ops_adult_pax = p_ops_adult_pax,
    ops_infant_pax = p_ops_infant_pax,
    ops_exempt_pax = p_ops_exempt_pax,
    bay_number = p_bay_number,
    ops_status = p_ops_status,
    remarks = p_remarks,
    updated_by = p_updated_by,
    row_version = row_version + 1,
    updated_at = now()
  WHERE id = p_flight_id AND row_version = p_expected_version
  RETURNING row_version INTO v_new_version;

  IF v_new_version IS NOT NULL THEN
    RETURN QUERY SELECT true, v_new_version;
    RETURN;
  END IF;

  SELECT row_version INTO v_existing_version FROM public.fmp_flights WHERE id = p_flight_id;
  RETURN QUERY SELECT false, COALESCE(v_existing_version, -1);
END;
$$;
