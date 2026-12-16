-- ============================================================================
-- Food Expiry Assistant - Simple Retail Seed Data
-- Run AFTER 001_initial_schema.sql (or 003/004 migration).
-- ============================================================================

INSERT INTO public.stores (code, name, city)
VALUES ('SB-BLR-01', 'Smart Bazaar Indiranagar', 'Bengaluru')
ON CONFLICT (code) DO NOTHING;

WITH s AS (
  SELECT id FROM public.stores ORDER BY created_at ASC LIMIT 1
)
INSERT INTO public.products (store_id, product_name, category, barcode, brand, sku)
SELECT s.id, p.product_name, p.category, p.barcode, p.brand, p.sku
FROM s,
(
  VALUES
    ('Nandini GoodLife Toned Milk 1L', 'Dairy', '8901234001001', 'Nandini', 'DAI-1001'),
    ('Britannia Whole Wheat Bread 400g', 'Bakery', '8901063012001', 'Britannia', 'BAK-2001'),
    ('Mother Dairy Classic Curd 400g', 'Dairy', '8901648010035', 'Mother Dairy', 'DAI-1002'),
    ('Tropicana Orange Juice 1L', 'Beverages', '8901491104001', 'Tropicana', 'BEV-3001'),
    ('Amul Butter 500g', 'Dairy', '8901262010023', 'Amul', 'DAI-1003')
) AS p(product_name, category, barcode, brand, sku)
WHERE NOT EXISTS (
  SELECT 1 FROM public.products existing
  WHERE existing.store_id = s.id AND existing.product_name = p.product_name
);

WITH prod AS (
  SELECT id, store_id, product_name FROM public.products
)
INSERT INTO public.product_batches (product_id, store_id, batch_number, quantity, quantity_unit, expiry_date, received_date, status)
SELECT prod.id, prod.store_id, b.batch_number, b.quantity, b.quantity_unit, b.expiry_date, b.received_date, b.status
FROM prod
JOIN (
  VALUES
    ('Nandini GoodLife Toned Milk 1L', 'B-MLK-01', 6,  'L',       CURRENT_DATE - 1, CURRENT_DATE - 15, 'active'),
    ('Nandini GoodLife Toned Milk 1L', 'B-MLK-02', 18, 'L',       CURRENT_DATE + 2, CURRENT_DATE - 5,  'active'),
    ('Nandini GoodLife Toned Milk 1L', 'B-MLK-03', 45, 'L',       CURRENT_DATE + 22, CURRENT_DATE - 1, 'active'),
    ('Britannia Whole Wheat Bread 400g', 'B-BRD-01', 12, 'packets', CURRENT_DATE + 1, CURRENT_DATE - 2, 'active'),
    ('Mother Dairy Classic Curd 400g', 'B-CRD-01', 20, 'kg',      CURRENT_DATE + 5, CURRENT_DATE - 3, 'active'),
    ('Tropicana Orange Juice 1L', 'B-JCE-01', 24, 'bottles', CURRENT_DATE + 14, CURRENT_DATE - 10, 'active'),
    ('Amul Butter 500g', 'B-BTR-01', 15, 'boxes',   CURRENT_DATE + 40, CURRENT_DATE - 8, 'active')
) AS b(product_name, batch_number, quantity, quantity_unit, expiry_date, received_date, status)
  ON prod.product_name = b.product_name
ON CONFLICT (product_id, batch_number) DO NOTHING;
