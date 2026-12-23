-- =============================================================================
-- Migration 0003: Phase 2 & Phase 3 Schema Runway (Exemptions, Refunds, Billing,
--                 Treasury Collections & Air Mabuhay Monthly Lease Share)
-- SAFETY: Strictly prefixed fmp_*. Additive only.
-- =============================================================================

-- 10. 4-Type Passenger Exemption Records (BR-11, BR-12 — 24h window)
CREATE TABLE IF NOT EXISTS public.fmp_exemption_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_id uuid NOT NULL REFERENCES public.fmp_flights (id) ON DELETE CASCADE,
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  exemption_type text NOT NULL CHECK (exemption_type IN ('OFW', 'INFANT', 'DIPLOMAT', 'A-A')),
  passenger_name text NOT NULL,
  document_type text NOT NULL,
  issuing_agency text NOT NULL,
  proof_file_name text NOT NULL,
  proof_file_path text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewed_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  submitted_at timestamptz NOT NULL DEFAULT now()
);

-- 11. Monthly Consolidated Counter Refund Batches (BR-13 — Intl only)
CREATE TABLE IF NOT EXISTS public.fmp_counter_refund_monthly_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  billing_month text NOT NULL CHECK (billing_month ~ '^\d{4}-\d{2}$'),
  total_refund_count integer NOT NULL DEFAULT 0,
  total_refund_amount numeric(14, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'PENDING_ACK', 'ACKNOWLEDGED')),
  acknowledged_by_rep text,
  acknowledgment_doc_path text,
  acknowledged_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_counter_refund_batches_unique UNIQUE (airline_id, billing_month)
);

-- 12. Daily Counter Refund Log (BR-13 — 5 mandatory fields, blocks Domestic carriers)
CREATE TABLE IF NOT EXISTS public.fmp_counter_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  flight_id uuid NOT NULL REFERENCES public.fmp_flights (id) ON DELETE CASCADE,
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  batch_id uuid REFERENCES public.fmp_counter_refund_monthly_batches (id) ON DELETE SET NULL,
  passenger_name text NOT NULL,
  ticket_or_boarding_pass_no text NOT NULL,
  refund_amount numeric(12, 2) NOT NULL CHECK (refund_amount > 0),
  receipt_voucher_no text NOT NULL,
  airline_rep_signoff text NOT NULL,
  logged_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 13. Effective-Dated PSC Rate Table
CREATE TABLE IF NOT EXISTS public.fmp_psc_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  carrier_type text NOT NULL CHECK (carrier_type IN ('INTERNATIONAL', 'DOMESTIC')),
  rate_php numeric(10, 2) NOT NULL CHECK (rate_php >= 0),
  effective_from date NOT NULL,
  effective_to date,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 14. Day-5 Monthly Statement of Account (BR-14)
CREATE TABLE IF NOT EXISTS public.fmp_billing_soas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  soa_number text NOT NULL,
  airline_id uuid NOT NULL REFERENCES public.fmp_airlines (id) ON DELETE RESTRICT,
  billing_month text NOT NULL CHECK (billing_month ~ '^\d{4}-\d{2}$'),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'FROZEN', 'ISSUED', 'PAID', 'PARTIALLY_PAID')),
  total_billable_pax integer NOT NULL DEFAULT 0,
  gross_amount_php numeric(14, 2) NOT NULL DEFAULT 0,
  refund_deduction_php numeric(14, 2) NOT NULL DEFAULT 0,
  net_amount_due_php numeric(14, 2) NOT NULL DEFAULT 0,
  frozen_at timestamptz,
  due_date date,
  created_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_billing_soas_number_key UNIQUE (soa_number)
);

-- 15. SOA Line Items
CREATE TABLE IF NOT EXISTS public.fmp_billing_soa_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  soa_id uuid NOT NULL REFERENCES public.fmp_billing_soas (id) ON DELETE CASCADE,
  flight_id uuid NOT NULL REFERENCES public.fmp_flights (id) ON DELETE RESTRICT,
  billable_pax integer NOT NULL DEFAULT 0,
  rate_php numeric(10, 2) NOT NULL DEFAULT 0,
  line_amount_php numeric(14, 2) NOT NULL DEFAULT 0,
  inline_crossover_remark text
);

-- 16. Post-Billing Credit & Debit Memos (BR-14)
CREATE TABLE IF NOT EXISTS public.fmp_credit_debit_memos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  soa_id uuid NOT NULL REFERENCES public.fmp_billing_soas (id) ON DELETE RESTRICT,
  memo_number text NOT NULL,
  memo_type text NOT NULL CHECK (memo_type IN ('CREDIT_MEMO', 'DEBIT_MEMO')),
  amount_php numeric(14, 2) NOT NULL CHECK (amount_php > 0),
  reason text NOT NULL,
  created_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_credit_debit_memos_number_key UNIQUE (memo_number)
);

-- 17. Treasury Cash Collections & AR Aging (Treasury Q7)
CREATE TABLE IF NOT EXISTS public.fmp_payment_collections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  soa_id uuid NOT NULL REFERENCES public.fmp_billing_soas (id) ON DELETE RESTRICT,
  or_number text NOT NULL,
  payment_date date NOT NULL,
  amount_paid_php numeric(14, 2) NOT NULL CHECK (amount_paid_php > 0),
  ewt_deduction_php numeric(14, 2) NOT NULL DEFAULT 0,
  bank_name text NOT NULL,
  deposit_reference text NOT NULL,
  is_partial_payment boolean NOT NULL DEFAULT false,
  recorded_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 18. Air Mabuhay / Alphaland Monthly Lease & Revenue Share (BR-15)
CREATE TABLE IF NOT EXISTS public.fmp_lease_revenue_share_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  facility_id uuid NOT NULL REFERENCES public.fmp_master_facilities (id) ON DELETE RESTRICT,
  reporting_month text NOT NULL CHECK (reporting_month ~ '^\d{4}-\d{2}$'),
  total_flights integer NOT NULL DEFAULT 0,
  total_passengers integer NOT NULL DEFAULT 0,
  declared_revenue_share_php numeric(14, 2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'VERIFIED_TREASURY')),
  submitted_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  verified_by uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  verified_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fmp_lease_share_unique UNIQUE (facility_id, reporting_month)
);
