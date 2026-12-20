-- BenchTech Dashboard & Storefront Speed Indexes
-- Idempotent (IF NOT EXISTS). Safe to run directly in Supabase SQL Editor.

-- 1. Storefront & Seller Catalog hot paths
CREATE INDEX IF NOT EXISTS idx_products_status_featured_created
  ON public.products (status, is_featured DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_seller_created
  ON public.products (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_products_category_status
  ON public.products (category, status, created_at DESC);

-- 2. Buyer, Seller, Delivery & Admin Orders hot paths
CREATE INDEX IF NOT EXISTS idx_orders_seller_created
  ON public.orders (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_buyer_created
  ON public.orders (buyer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_delivery_payout_created
  ON public.orders (delivery_status, payout_status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_protection_release
  ON public.orders (delivery_status, payout_status, protection_ends_at)
  WHERE delivery_status = 'verified' AND payout_status IN ('on_hold', 'eligible');

-- 3. Disputes, Enquiries, Buying Requests, Verifications & Support Tickets
CREATE INDEX IF NOT EXISTS idx_disputes_seller_status
  ON public.disputes (seller_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_disputes_order_status
  ON public.disputes (order_id, status);

CREATE INDEX IF NOT EXISTS idx_enquiries_seller_status
  ON public.enquiries (seller_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_buying_requests_seller_created
  ON public.buying_requests (seller_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_seller_verifications_status_submitted
  ON public.seller_verifications (status, submitted_at DESC);

CREATE INDEX IF NOT EXISTS idx_support_tickets_status_created
  ON public.support_tickets (status, created_at DESC);

-- 4. Pending clawback auto-offset index
CREATE INDEX IF NOT EXISTS idx_audit_events_pending_clawback
  ON public.audit_events (action, result, (metadata->>'seller_id'), created_at ASC)
  WHERE action = 'post_payout_refund_clawback' AND result = 'recovery_pending';
