-- ============================================================================
-- Food Expiry Assistant - Phase 2: Retail Development Seed Data
-- Run AFTER 001_initial_schema.sql in Supabase SQL Editor.
-- Idempotent: safe to re-run without duplicating rows.
-- ============================================================================

-- 1. Seed Retail Branches / Warehouses
INSERT INTO public.stores (code, name, store_type, city, state, address)
VALUES
  ('SB-BLR-01', 'Smart Bazaar Indiranagar', 'hypermarket', 'Bengaluru', 'Karnataka', '100 Feet Road, Indiranagar'),
  ('MR-BLR-02', 'More Retail Koramangala', 'supermarket', 'Bengaluru', 'Karnataka', '80 Feet Road, Koramangala 4th Block'),
  ('ZP-BLR-03', 'Zepto Dark Store HSR', 'dark_store', 'Bengaluru', 'Karnataka', '27th Main Road, HSR Layout Sector 1')
ON CONFLICT (code) DO NOTHING;

-- 2. Seed Global Default & Category-Specific Expiry Rules
INSERT INTO public.expiry_rules (store_id, category, critical_max_days, high_max_days, medium_max_days, low_max_days)
VALUES
  (NULL, NULL, 0, 3, 7, 15),
  (NULL, 'Dairy & Eggs', 0, 2, 5, 10),
  (NULL, 'Bakery', 0, 1, 3, 5),
  (NULL, 'Fresh Produce', 0, 1, 3, 6),
  (NULL, 'Frozen Foods', 0, 5, 14, 30),
  (NULL, 'Beverages', 0, 3, 10, 21)
ON CONFLICT DO NOTHING;

-- 3. Seed Sample Retail Products across Stores
WITH store_refs AS (
  SELECT id, code FROM public.stores
)
INSERT INTO public.products (store_id, name, sku, barcode, category, brand, unit, unit_price, storage_type, aisle_location, min_stock_level)
SELECT s.id, p.name, p.sku, p.barcode, p.category, p.brand, p.unit, p.unit_price, p.storage_type, p.aisle_location, p.min_stock_level
FROM (
  VALUES
    ('SB-BLR-01', 'Nandini GoodLife Toned Milk 1L', 'DAI-1001', '8901234001001', 'Dairy & Eggs', 'Nandini', 'pack', 68.00, 'chilled', 'Chiller A2', 30),
    ('SB-BLR-01', 'Amul Pasteurised Butter 500g', 'DAI-1002', '8901262010023', 'Dairy & Eggs', 'Amul', 'pack', 285.00, 'chilled', 'Chiller A3', 15),
    ('SB-BLR-01', 'Britannia Whole Wheat Bread 400g', 'BAK-2001', '8901063012001', 'Bakery', 'Britannia', 'pack', 55.00, 'ambient', 'Aisle 1 - Bakery', 20),
    ('SB-BLR-01', 'McCain French Fries 750g', 'FRZ-3001', '8906000613001', 'Frozen Foods', 'McCain', 'pack', 195.00, 'frozen', 'Freezer F1', 12),
    ('MR-BLR-02', 'Mother Dairy Classic Curd 400g', 'DAI-1003', '8901648010035', 'Dairy & Eggs', 'Mother Dairy', 'cup', 45.00, 'chilled', 'Chiller B1', 25),
    ('MR-BLR-02', 'Tropicana 100% Orange Juice 1L', 'BEV-4001', '8901491104001', 'Beverages', 'Tropicana', 'pack', 145.00, 'ambient', 'Aisle 4 - Beverages', 18),
    ('ZP-BLR-03', 'Organic Baby Spinach 250g', 'PRD-5001', '8904000505001', 'Fresh Produce', 'FreshHarvest', 'pack', 65.00, 'produce', 'Cold Rack C1', 20),
    ('ZP-BLR-03', 'Epigamia Greek Yogurt Strawberry 90g', 'DAI-1004', '8908005401004', 'Dairy & Eggs', 'Epigamia', 'cup', 60.00, 'chilled', 'Cold Rack C2', 24)
) AS p(store_code, name, sku, barcode, category, brand, unit, unit_price, storage_type, aisle_location, min_stock_level)
JOIN store_refs s ON s.code = p.store_code
ON CONFLICT (store_id, sku) DO NOTHING;

-- 4. Seed Multi-Batch Inventory with Staggered Expiry Dates (FEFO Demo)
WITH prod_refs AS (
  SELECT p.id AS product_id, p.store_id, p.sku, s.code AS store_code
  FROM public.products p
  JOIN public.stores s ON s.id = p.store_id
)
INSERT INTO public.product_batches (
  product_id, store_id, batch_number, manufacturing_date, expiry_date,
  initial_quantity, available_quantity, date_received, status, is_date_verified
)
SELECT
  pr.product_id,
  pr.store_id,
  b.batch_number,
  b.mfg_date,
  b.exp_date,
  b.initial_qty,
  b.avail_qty,
  b.received_date,
  b.status,
  TRUE
FROM (
  VALUES
    -- Same product (Nandini Milk) with 3 different batches & expiry dates
    ('SB-BLR-01', 'DAI-1001', 'B-MLK-2401', CURRENT_DATE - 30, CURRENT_DATE - 1, 20, 6, CURRENT_DATE - 25, 'expired'),
    ('SB-BLR-01', 'DAI-1001', 'B-MLK-2402', CURRENT_DATE - 20, CURRENT_DATE + 2, 40, 18, CURRENT_DATE - 14, 'critical'),
    ('SB-BLR-01', 'DAI-1001', 'B-MLK-2403', CURRENT_DATE - 5, CURRENT_DATE + 25, 60, 58, CURRENT_DATE - 2, 'active'),

    -- Amul Butter
    ('SB-BLR-01', 'DAI-1002', 'B-BTR-1101', CURRENT_DATE - 60, CURRENT_DATE + 5, 30, 14, CURRENT_DATE - 40, 'near_expiry'),
    ('SB-BLR-01', 'DAI-1002', 'B-BTR-1102', CURRENT_DATE - 15, CURRENT_DATE + 65, 45, 45, CURRENT_DATE - 10, 'active'),

    -- Britannia Bread
    ('SB-BLR-01', 'BAK-2001', 'B-BRD-8801', CURRENT_DATE - 4, CURRENT_DATE + 1, 35, 11, CURRENT_DATE - 3, 'critical'),

    -- McCain Fries
    ('SB-BLR-01', 'FRZ-3001', 'B-FRZ-5501', CURRENT_DATE - 90, CURRENT_DATE + 12, 25, 16, CURRENT_DATE - 45, 'near_expiry'),

    -- More Retail
    ('MR-BLR-02', 'DAI-1003', 'B-CRD-3301', CURRENT_DATE - 10, CURRENT_DATE + 2, 50, 22, CURRENT_DATE - 8, 'critical'),
    ('MR-BLR-02', 'BEV-4001', 'B-JCE-7701', CURRENT_DATE - 45, CURRENT_DATE + 9, 40, 24, CURRENT_DATE - 30, 'near_expiry'),

    -- Zepto Dark Store
    ('ZP-BLR-03', 'PRD-5001', 'B-SPN-9901', CURRENT_DATE - 3, CURRENT_DATE, 30, 9, CURRENT_DATE - 2, 'critical'),
    ('ZP-BLR-03', 'DAI-1004', 'B-YGT-4401', CURRENT_DATE - 12, CURRENT_DATE + 6, 48, 20, CURRENT_DATE - 9, 'near_expiry')
) AS b(store_code, sku, batch_number, mfg_date, exp_date, initial_qty, avail_qty, received_date, status)
JOIN prod_refs pr ON pr.store_code = b.store_code AND pr.sku = b.sku
ON CONFLICT (product_id, batch_number) DO NOTHING;
