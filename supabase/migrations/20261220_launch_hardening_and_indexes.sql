-- BenchTech Pre-Launch Hardening & Performance Indexes
-- Safe to run multiple times (idempotent IF NOT EXISTS).

-- 1. Composite indexes on audit_events for fast RBAC, device requests, reviews & lifecycle lookups
CREATE INDEX IF NOT EXISTS idx_audit_events_action_target_created
  ON public.audit_events (action, target_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_action_actor_created
  ON public.audit_events (action, actor_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_events_team_member_email
  ON public.audit_events (action, (lower(metadata->>'email')), created_at DESC)
  WHERE action = 'seller_team_member_updated';

-- 2. Ensure payment_records.paystack_reference unique constraint exists (atomic webhook/redirect lock)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'payment_records_paystack_reference_key'
  ) THEN
    ALTER TABLE public.payment_records
      ADD CONSTRAINT payment_records_paystack_reference_key UNIQUE (paystack_reference);
  END IF;
END $$;
