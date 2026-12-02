-- Records the production checkout API hardening manually applied on 2026-12-02.
-- Customer order creation must go through public.place_order(), which validates
-- the cart, menu items, totals, customer role, and checkout idempotency.
-- This migration is already applied in production; do not execute it there again.

BEGIN;

REVOKE INSERT ON TABLE public.orders FROM authenticated;

DROP POLICY IF EXISTS "Customers can create their own orders" ON public.orders;

COMMIT;
