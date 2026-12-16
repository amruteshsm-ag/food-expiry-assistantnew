-- ============================================================================
-- Food Expiry Assistant - Simplified 4-Table Schema (PostgreSQL / Supabase)
-- Tables: stores, profiles, products, product_batches
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Stores (One store per account initially; ready for multi-store later)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Profiles (Linked 1:1 to Supabase Auth users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff' CHECK (
    role IN ('manager', 'staff', 'super_admin', 'store_manager', 'inventory_staff')
  ),
  store_id UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_store_id ON public.profiles (store_id);

-- ----------------------------------------------------------------------------
-- 3. Products (Catalog separated from batch expiry dates)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_name TEXT NOT NULL,
  category TEXT NOT NULL,
  barcode TEXT,
  brand TEXT DEFAULT '',
  sku TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_store_name ON public.products (store_id, product_name);
CREATE INDEX IF NOT EXISTS idx_products_store_category ON public.products (store_id, category);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products (barcode);

-- ----------------------------------------------------------------------------
-- 4. Product Batches (Multiple batches per product with own expiry & qty)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  batch_number TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity >= 0),
  quantity_unit TEXT NOT NULL DEFAULT 'pcs' CHECK (
    quantity_unit IN ('kg', 'g', 'L', 'ml', 'pcs', 'packets', 'boxes', 'bottles', 'dozens')
  ),
  expiry_date DATE NOT NULL,
  received_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'reviewed', 'removed', 'wasted')
  ),
  ocr_raw_text TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_batches_product_batch_number UNIQUE (product_id, batch_number)
);

CREATE INDEX IF NOT EXISTS idx_batches_store_expiry ON public.product_batches (store_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_product_expiry ON public.product_batches (product_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_store_status ON public.product_batches (store_id, status);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_my_store_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT store_id FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_batches ENABLE ROW LEVEL SECURITY;

-- Stores: users can view their assigned store
CREATE POLICY stores_select_own ON public.stores
  FOR SELECT USING (id = public.get_my_store_id());

-- Profiles: users can view and update their own profile
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT USING (id = auth.uid());

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Products: full store-level isolation
CREATE POLICY products_store_select ON public.products
  FOR SELECT USING (store_id = public.get_my_store_id());

CREATE POLICY products_store_insert ON public.products
  FOR INSERT WITH CHECK (store_id = public.get_my_store_id());

CREATE POLICY products_store_update ON public.products
  FOR UPDATE USING (store_id = public.get_my_store_id())
  WITH CHECK (store_id = public.get_my_store_id());

CREATE POLICY products_store_delete ON public.products
  FOR DELETE USING (store_id = public.get_my_store_id());

-- Product Batches: full store-level isolation
CREATE POLICY batches_store_select ON public.product_batches
  FOR SELECT USING (store_id = public.get_my_store_id());

CREATE POLICY batches_store_insert ON public.product_batches
  FOR INSERT WITH CHECK (store_id = public.get_my_store_id());

CREATE POLICY batches_store_update ON public.product_batches
  FOR UPDATE USING (store_id = public.get_my_store_id())
  WITH CHECK (store_id = public.get_my_store_id());

CREATE POLICY batches_store_delete ON public.product_batches
  FOR DELETE USING (store_id = public.get_my_store_id());
