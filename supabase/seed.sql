-- =============================================================================
-- LIPAD Flight Manifest Portal (FMP) — Local / TEST Seed Data ONLY
-- NEVER executed in production. Idempotent (ON CONFLICT DO NOTHING).
-- Seeds master lookups, GAP-01..05 policy defaults, 8 role accounts & 8 Demo Flights.
-- =============================================================================

-- Master Facilities
INSERT INTO public.fmp_master_facilities (code, name, is_psc_chargeable, is_lease_revenue_share, sort_order)
VALUES
  ('MTB', 'Main Terminal Building', true, false, 1),
  ('CONTINGENCY', 'Contingency Terminal / Bay', true, false, 2),
  ('AIR_MABUHAY', 'Air Mabuhay Lounge (PAGSS)', false, true, 3),
  ('ALPHALAND', 'Alphaland Aviation Hangar', false, true, 4),
  ('DORNIER', 'Dornier Technology Inc.', false, false, 5)
ON CONFLICT (code) DO NOTHING;

-- Master Flight Categories (includes Ferry - GA per Ops request)
INSERT INTO public.fmp_master_flight_categories (code, label, default_psc_billable, sort_order)
VALUES
  ('COMMERCIAL', 'Commercial', true, 1),
  ('CHARTER', 'Charter', true, 2),
  ('GENAV', 'General Aviation (GenAv)', false, 3),
  ('FERRY_GA', 'Ferry - GA', false, 4),
  ('SPECIAL', 'Special Flight', true, 5),
  ('CARGO_BSP', 'Cargo / BSP', false, 6),
  ('MEDEVAC', 'Medevac', false, 7),
  ('VIP', 'VIP', false, 8),
  ('GOVT', 'Government', false, 9),
  ('REFUEL', 'Tech / Refuel', false, 10),
  ('PREPOSITION', 'Preposition', false, 11)
ON CONFLICT (code) DO NOTHING;

-- Airlines Master (Domestic carriers have counter_refund_applicable = false per Treasury Q2)
INSERT INTO public.fmp_airlines (iata_code, icao_code, name, carrier_type, counter_refund_applicable, is_onboarded, billing_email)
VALUES
  ('SQ', 'SIA', 'Singapore Airlines', 'INTERNATIONAL', true, true, 'crk-billing@singaporeair.example'),
  ('PR', 'PAL', 'Philippine Airlines', 'DOMESTIC', false, true, 'crk-billing@pal.example'),
  ('5J', 'CEB', 'Cebu Pacific', 'INTERNATIONAL', true, true, 'crk-billing@cebupacific.example'),
  ('KE', 'KAL', 'Korean Air', 'INTERNATIONAL', true, true, 'crk-billing@koreanair.example'),
  ('EK', 'UAE', 'Emirates', 'INTERNATIONAL', true, true, 'crk-billing@emirates.example'),
  ('Z2', 'APG', 'Philippines AirAsia', 'DOMESTIC', false, false, 'crk-station@airasia.example'),
  ('GA', 'GEN', 'Air Mabuhay General Aviation', 'GA_CHARTER', false, false, 'ops@airmabuhay.example')
ON CONFLICT (iata_code) DO NOTHING;

-- 5 Configurable Policy Settings (GAP-01 through GAP-05)
INSERT INTO public.fmp_system_settings (setting_key, policy_id, label, description, value_json)
VALUES
  ('portal_upload_sla_minutes', 'GAP-01', 'Portal Stage 1 Upload SLA (Minutes)', 'Target minutes after ATD before station upload warning (PSC: 30m).', '30'::jsonb),
  ('portal_upload_grace_minutes', 'GAP-01', 'Portal Upload Grace Period (Minutes)', 'Minutes after ATD before flagging MISSING_MANIFEST (Ops: 60m).', '60'::jsonb),
  ('exemption_window_hours', 'GAP-02', 'Exemption Submission Window (Hours)', 'Window to submit 4-type exemption proofs (PSC Q6: 24h).', '24'::jsonb),
  ('variance_dispute_sla_days', 'GAP-02', 'Variance Dispute SLA (Working Days)', 'Target resolution SLA for variance disputes (Ops S4.2: 3 days).', '3'::jsonb),
  ('bill_diverted_marked_cancelled', 'GAP-03', 'Bill Diverted Flights Marked Cancelled', 'Finance Manager toggle governing DIVERTED vs CANCELLED billing treatment.', 'false'::jsonb),
  ('exclude_cargo_bsp_from_psc', 'GAP-03', 'Exclude Cargo / BSP from PSC Billing', 'Default exclusion of Cargo/BSP flights from PSC chargeability.', 'true'::jsonb),
  ('crossover_billing_basis', 'GAP-04', 'Midnight Crossover Billing Basis', 'Assign crossover flights to CHECK_IN_MONTH (Dec 4 MoM).', '"CHECK_IN_MONTH"'::jsonb),
  ('crossover_report_mode', 'GAP-04', 'Crossover Report Display Mode', 'Inline remark on main reconciliation report only (Treasury Q4).', '"INLINE_MAIN_ONLY"'::jsonb),
  ('auto_deduct_acknowledged_refunds_on_soa', 'GAP-05', 'Auto-Deduct Acknowledged Refunds on SOA', 'Controls whether monthly airline-acknowledged refunds auto-deduct on Day-5 SOA.', 'false'::jsonb)
ON CONFLICT (setting_key) DO NOTHING;
