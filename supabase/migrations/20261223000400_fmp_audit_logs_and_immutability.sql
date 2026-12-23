-- =============================================================================
-- Migration 0004: Immutable Append-Only Audit Trail (BR-16)
-- SAFETY: Strictly prefixed fmp_*. Blocks UPDATE and DELETE at the DB engine.
-- =============================================================================

-- 19. Immutable Audit Log Table
CREATE TABLE IF NOT EXISTS public.fmp_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  action text NOT NULL,
  actor_id uuid REFERENCES public.fmp_users (id) ON DELETE SET NULL,
  actor_name text NOT NULL,
  actor_role text NOT NULL,
  reason text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.fmp_prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'BR-16 Violation: public.fmp_audit_logs is append-only; UPDATE and DELETE are prohibited.';
END;
$$;

DROP TRIGGER IF EXISTS trg_fmp_audit_logs_immutable ON public.fmp_audit_logs;

CREATE TRIGGER trg_fmp_audit_logs_immutable
BEFORE UPDATE OR DELETE ON public.fmp_audit_logs
FOR EACH ROW
EXECUTE FUNCTION public.fmp_prevent_audit_mutation();
