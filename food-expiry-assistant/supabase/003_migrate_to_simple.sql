-- ============================================================================
-- Migration Script: Simplify an existing Phase 2+ Supabase DB to the
-- streamlined 4-table schema while preserving existing stores and profiles!
-- Safe to run in Supabase SQL Editor on your existing database.
-- ============================================================================

-- 1. Drop legacy unused tables (optional cleanup)
DROP TABLE IF EXISTS public.activity_logs CASCADE;
DROP TABLE IF EXISTS public.wastage_records CASCADE;
DROP TABLE IF EXISTS public.stock_movements CASCADE;
DROP TABLE IF EXISTS public.expiry_alerts CASCADE;
DROP TABLE IF EXISTS public.expiry_rules CASCADE;

-- 2. Simplify stores (keep existing rows)
ALTER TABLE public.stores ALTER COLUMN store_type DROP NOT NULL;
ALTER TABLE public.stores ALTER COLUMN city DROP NOT NULL;
ALTER TABLE public.stores ALTER COLUMN state DROP NOT NULL;

-- 3. Simplify profiles role constraint (support both simple and legacy role names)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check
  CHECK (role IN ('manager', 'staff', 'super_admin', 'store_manager', 'inventory_staff'));

-- 4. Align products table to simple columns (product_name, category, barcode, brand, sku)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'name'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'products' AND column_name = 'product_name'
  ) THEN
    ALTER TABLE public.products RENAME COLUMN name TO product_name;
  END IF;
END $$;

ALTER TABLE public.products ALTER COLUMN sku DROP NOT NULL;
ALTER TABLE public.products ALTER COLUMN unit_price DROP NOT NULL;
ALTER TABLE public.products ALTER COLUMN storage_type DROP NOT NULL;

-- 5. Align product_batches table to simple columns (quantity, received_date, status)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'product_batches' AND column_name = 'available_quantity'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'product_batches' AND column_name = 'quantity'
  ) THEN
    ALTER TABLE public.product_batches RENAME COLUMN available_quantity TO quantity;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'product_batches' AND column_name = 'date_received'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'product_batches' AND column_name = 'received_date'
  ) THEN
    ALTER TABLE public.product_batches RENAME COLUMN date_received TO received_date;
  END IF;
END $$;

ALTER TABLE public.product_batches ALTER COLUMN initial_quantity DROP NOT NULL;
ALTER TABLE public.product_batches DROP CONSTRAINT IF EXISTS product_batches_status_check;
UPDATE public.product_batches
  SET status = CASE
    WHEN status IN ('disposed') THEN 'removed'
    WHEN status IN ('quarantined') THEN 'reviewed'
    ELSE 'active'
  END
  WHERE status NOT IN ('active', 'reviewed', 'removed', 'wasted');
ALTER TABLE public.product_batches
  ADD CONSTRAINT product_batches_status_check
  CHECK (status IN ('active', 'reviewed', 'removed', 'wasted'));


-- 6. Ensure every existing profile is linked to a store for single-store accounts
INSERT INTO public.stores (code, name, city)
SELECT 'MAIN-01', 'Main Retail Store', ''
WHERE NOT EXISTS (SELECT 1 FROM public.stores);

UPDATE public.profiles
SET store_id = (SELECT id FROM public.stores ORDER BY created_at ASC LIMIT 1)
WHERE store_id IS NULL;

-- 7. Support decimal quantities & quantity_unit on product_batches
ALTER TABLE public.product_batches
  ALTER COLUMN quantity TYPE NUMERIC(10, 2) USING quantity::numeric(10, 2);

ALTER TABLE public.product_batches
  ADD COLUMN IF NOT EXISTS quantity_unit TEXT NOT NULL DEFAULT 'pcs';

ALTER TABLE public.product_batches
  DROP CONSTRAINT IF EXISTS product_batches_quantity_unit_check;

ALTER TABLE public.product_batches
  ADD CONSTRAINT product_batches_quantity_unit_check
  CHECK (quantity_unit IN ('kg', 'g', 'L', 'ml', 'pcs', 'packets', 'boxes', 'bottles', 'dozens'));
