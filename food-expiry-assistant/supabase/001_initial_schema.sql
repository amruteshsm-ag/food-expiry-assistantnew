-- ============================================================================
-- Food Expiry Assistant - Phase 2: Initial PostgreSQL Schema & RLS Policies
-- Target: Supabase PostgreSQL
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared Trigger Function: auto-update updated_at timestamp
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Stores (Supermarkets, Warehouses, Dark Stores)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  store_type TEXT NOT NULL CHECK (store_type IN ('supermarket', 'hypermarket', 'warehouse', 'dark_store')),
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_stores_updated_at
  BEFORE UPDATE ON public.stores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Profiles (Linked to Supabase auth.users)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('super_admin', 'store_manager', 'inventory_staff')),
  store_id UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  phone TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_store_id ON public.profiles (store_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Products (Product Catalog per Store — expiry dates live ONLY on batches)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  barcode TEXT,
  category TEXT NOT NULL,
  brand TEXT NOT NULL DEFAULT '',
  unit TEXT NOT NULL DEFAULT 'pcs',
  unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
  storage_type TEXT NOT NULL CHECK (storage_type IN ('ambient', 'chilled', 'frozen', 'produce')),
  aisle_location TEXT,
  min_stock_level INTEGER NOT NULL DEFAULT 0 CHECK (min_stock_level >= 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_products_store_sku UNIQUE (store_id, sku)
);

CREATE INDEX IF NOT EXISTS idx_products_store_category ON public.products (store_id, category);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products (sku);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products (barcode);
CREATE INDEX IF NOT EXISTS idx_products_name ON public.products (name);

CREATE TRIGGER trg_products_updated_at
  BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Product Batches (FEFO & Expiry Tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  batch_number TEXT NOT NULL,
  manufacturing_date DATE,
  expiry_date DATE NOT NULL,
  initial_quantity INTEGER NOT NULL CHECK (initial_quantity >= 0),
  available_quantity INTEGER NOT NULL CHECK (available_quantity >= 0),
  date_received DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'near_expiry', 'critical', 'expired', 'depleted', 'quarantined', 'disposed')
  ),
  label_image_path TEXT,
  ocr_raw_text TEXT,
  ocr_confidence NUMERIC(5, 2) CHECK (ocr_confidence IS NULL OR (ocr_confidence >= 0 AND ocr_confidence <= 100)),
  is_date_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_batches_product_batch_number UNIQUE (product_id, batch_number),
  CONSTRAINT chk_batches_dates CHECK (manufacturing_date IS NULL OR expiry_date >= manufacturing_date)
);

CREATE INDEX IF NOT EXISTS idx_batches_store_expiry ON public.product_batches (store_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_product_expiry ON public.product_batches (product_id, expiry_date);
CREATE INDEX IF NOT EXISTS idx_batches_store_status ON public.product_batches (store_id, status);

CREATE TRIGGER trg_batches_updated_at
  BEFORE UPDATE ON public.product_batches
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Expiry Rules (Configurable Thresholds per Store / Category)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expiry_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID REFERENCES public.stores(id) ON DELETE CASCADE,
  category TEXT,
  critical_max_days INTEGER NOT NULL DEFAULT 0 CHECK (critical_max_days >= 0),
  high_max_days INTEGER NOT NULL DEFAULT 3 CHECK (high_max_days >= critical_max_days),
  medium_max_days INTEGER NOT NULL DEFAULT 7 CHECK (medium_max_days >= high_max_days),
  low_max_days INTEGER NOT NULL DEFAULT 15 CHECK (low_max_days >= medium_max_days),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_expiry_rules_scope
  ON public.expiry_rules (
    COALESCE(store_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(LOWER(category), '__default__')
  );

CREATE TRIGGER trg_expiry_rules_updated_at
  BEFORE UPDATE ON public.expiry_rules
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Expiry Alerts (Deduplicated Automated Alerts)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expiry_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.product_batches(id) ON DELETE CASCADE,
  alert_type TEXT NOT NULL CHECK (
    alert_type IN ('approaching_expiry', 'critical_batch', 'expired', 'quantity_changed', 'review_required')
  ),
  priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  recommended_action TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved', 'dismissed')),
  dedupe_key TEXT NOT NULL,
  acknowledged_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_store_status_priority
  ON public.expiry_alerts (store_id, status, priority, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS uq_expiry_alerts_open_dedupe
  ON public.expiry_alerts (dedupe_key)
  WHERE status IN ('open', 'acknowledged');

CREATE TRIGGER trg_expiry_alerts_updated_at
  BEFORE UPDATE ON public.expiry_alerts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Stock Movements (Quantity Change Audit Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.product_batches(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (
    movement_type IN ('received', 'sold', 'adjusted', 'transferred', 'wastage', 'disposed')
  ),
  quantity_change INTEGER NOT NULL,
  previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
  new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
  reason TEXT,
  performed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_movements_store_created ON public.stock_movements (store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_batch ON public.stock_movements (batch_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 8. Wastage Records (Recorded Stock Loss & Financial Impact)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wastage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID NOT NULL REFERENCES public.stores(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES public.product_batches(id) ON DELETE CASCADE,
  quantity_wasted INTEGER NOT NULL CHECK (quantity_wasted > 0),
  unit_price_snapshot NUMERIC(10, 2) NOT NULL CHECK (unit_price_snapshot >= 0),
  estimated_loss NUMERIC(12, 2) GENERATED ALWAYS AS (quantity_wasted * unit_price_snapshot) STORED,
  reason TEXT NOT NULL CHECK (reason IN ('expired', 'damaged', 'spoiled', 'quality_reject')),
  notes TEXT,
  recorded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wastage_store_recorded ON public.wastage_records (store_id, recorded_at DESC);

-- ----------------------------------------------------------------------------
-- 9. Activity Logs (System-wide Audit Trail)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id UUID REFERENCES public.stores(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_store_created ON public.activity_logs (store_id, created_at DESC);

-- ============================================================================
-- Row Level Security (RLS) Helper Functions & Policies
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

CREATE OR REPLACE FUNCTION public.get_my_store_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT store_id FROM public.profiles WHERE id = auth.uid() AND is_active = TRUE;
$$;

-- Enable RLS on every table
ALTER TABLE public.stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expiry_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expiry_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wastage_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- Stores Policies
CREATE POLICY stores_select_policy ON public.stores
  FOR SELECT USING (
    public.get_my_role() = 'super_admin' OR id = public.get_my_store_id()
  );

CREATE POLICY stores_admin_write_policy ON public.stores
  FOR ALL USING (public.get_my_role() = 'super_admin')
  WITH CHECK (public.get_my_role() = 'super_admin');

-- Profiles Policies
CREATE POLICY profiles_select_policy ON public.profiles
  FOR SELECT USING (
    id = auth.uid()
    OR public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'store_manager' AND store_id = public.get_my_store_id())
  );

CREATE POLICY profiles_admin_write_policy ON public.profiles
  FOR ALL USING (public.get_my_role() = 'super_admin')
  WITH CHECK (public.get_my_role() = 'super_admin');

CREATE POLICY profiles_self_update_policy ON public.profiles
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- Products Policies
CREATE POLICY products_select_policy ON public.products
  FOR SELECT USING (
    public.get_my_role() = 'super_admin' OR store_id = public.get_my_store_id()
  );

CREATE POLICY products_insert_policy ON public.products
  FOR INSERT WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  );

CREATE POLICY products_update_policy ON public.products
  FOR UPDATE USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  )
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  );

CREATE POLICY products_delete_policy ON public.products
  FOR DELETE USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'store_manager' AND store_id = public.get_my_store_id())
  );

-- Product Batches Policies
CREATE POLICY batches_select_policy ON public.product_batches
  FOR SELECT USING (
    public.get_my_role() = 'super_admin' OR store_id = public.get_my_store_id()
  );

CREATE POLICY batches_write_policy ON public.product_batches
  FOR INSERT WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  );

CREATE POLICY batches_update_policy ON public.product_batches
  FOR UPDATE USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  )
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  );

CREATE POLICY batches_delete_policy ON public.product_batches
  FOR DELETE USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'store_manager' AND store_id = public.get_my_store_id())
  );

-- Expiry Rules Policies
CREATE POLICY expiry_rules_select_policy ON public.expiry_rules
  FOR SELECT USING (
    public.get_my_role() = 'super_admin'
    OR store_id IS NULL
    OR store_id = public.get_my_store_id()
  );

CREATE POLICY expiry_rules_admin_write_policy ON public.expiry_rules
  FOR ALL USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'store_manager' AND store_id = public.get_my_store_id())
  )
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'store_manager' AND store_id = public.get_my_store_id())
  );

-- Expiry Alerts Policies
CREATE POLICY alerts_select_policy ON public.expiry_alerts
  FOR SELECT USING (
    public.get_my_role() = 'super_admin' OR store_id = public.get_my_store_id()
  );

CREATE POLICY alerts_modify_policy ON public.expiry_alerts
  FOR ALL USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  )
  WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  );

-- Stock Movements Policies
CREATE POLICY movements_select_policy ON public.stock_movements
  FOR SELECT USING (
    public.get_my_role() = 'super_admin' OR store_id = public.get_my_store_id()
  );

CREATE POLICY movements_insert_policy ON public.stock_movements
  FOR INSERT WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  );

-- Wastage Records Policies
CREATE POLICY wastage_select_policy ON public.wastage_records
  FOR SELECT USING (
    public.get_my_role() = 'super_admin' OR store_id = public.get_my_store_id()
  );

CREATE POLICY wastage_insert_policy ON public.wastage_records
  FOR INSERT WITH CHECK (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() IN ('store_manager', 'inventory_staff') AND store_id = public.get_my_store_id())
  );

-- Activity Logs Policies
CREATE POLICY activity_logs_select_policy ON public.activity_logs
  FOR SELECT USING (
    public.get_my_role() = 'super_admin'
    OR (public.get_my_role() = 'store_manager' AND store_id = public.get_my_store_id())
  );

CREATE POLICY activity_logs_insert_policy ON public.activity_logs
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
