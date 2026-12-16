-- ============================================================================
-- Migration: Support decimal quantities & mandatory quantity_unit on batches
-- Run this in Supabase SQL Editor. Safe to re-run (idempotent).
-- ============================================================================

ALTER TABLE public.product_batches
  ALTER COLUMN quantity TYPE NUMERIC(10, 2) USING quantity::numeric(10, 2);

ALTER TABLE public.product_batches
  ADD COLUMN IF NOT EXISTS quantity_unit TEXT NOT NULL DEFAULT 'pcs';

ALTER TABLE public.product_batches
  DROP CONSTRAINT IF EXISTS product_batches_quantity_unit_check;

ALTER TABLE public.product_batches
  ADD CONSTRAINT product_batches_quantity_unit_check
  CHECK (quantity_unit IN ('kg', 'g', 'L', 'ml', 'pcs', 'packets', 'boxes', 'bottles', 'dozens'));
