-- ============================================================
-- Allo Assessment — Seed SQL
-- Run this AFTER migration.sql in the Supabase SQL Editor.
-- Dashboard: https://supabase.com/dashboard/project/wcwmldbdbjfgczaqqcue/editor
-- ============================================================

-- Warehouses
INSERT INTO "Warehouse" ("id", "name", "location", "createdAt", "updatedAt") VALUES
  ('wh_mumbai',    'Mumbai Central',  'Mumbai, Maharashtra',   NOW(), NOW()),
  ('wh_delhi',     'Delhi NCR Hub',   'Gurugram, Haryana',     NOW(), NOW()),
  ('wh_bangalore', 'Bangalore South', 'Bangalore, Karnataka',  NOW(), NOW())
ON CONFLICT ("id") DO NOTHING;

-- Products
INSERT INTO "Product" ("id", "name", "sku", "description", "price", "imageUrl", "createdAt", "updatedAt") VALUES
  ('prod_sneaker_x1',       'AirWave Sneaker X1',      'SNKR-X1-WHT',   'Lightweight performance sneaker with responsive foam midsole. Perfect for daily training and casual wear.',                   4999.00, 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80', NOW(), NOW()),
  ('prod_backpack_pro',     'Urban Trek Backpack Pro', 'BAG-UTRK-BLK',  '35L capacity laptop backpack with anti-theft zipper, USB charging port, and waterproof base.',                             2799.00, 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=800&q=80', NOW(), NOW()),
  ('prod_headphones_elite', 'SoundCore Elite ANC',     'HDPN-ELITE-BLK','Active noise cancelling headphones with 40-hour battery, Hi-Res Audio certification, and foldable design.',               8499.00, 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80', NOW(), NOW()),
  ('prod_watch_sport',      'ChronoFit Sport Watch',   'WTCH-SPORT-BLU', 'Fitness smartwatch with GPS, heart rate monitoring, sleep tracking, and 7-day battery life.',                            12999.00,'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80', NOW(), NOW()),
  ('prod_yoga_mat',         'FlexGrip Yoga Mat',       'YGA-FGRP-PRP',  '6mm thick non-slip yoga mat with alignment lines, carrying strap, and eco-friendly TPE material.',                         1299.00, 'https://images.unsplash.com/photo-1601925228604-43e45e6e6db9?w=800&q=80', NOW(), NOW())
ON CONFLICT ("sku") DO NOTHING;

-- Stock Levels (productId, warehouseId, totalUnits)
-- Note: StockLevel IDs use gen_random_uuid() since we don't need stable IDs here
INSERT INTO "StockLevel" ("id", "productId", "warehouseId", "totalUnits", "reservedUnits", "createdAt", "updatedAt") VALUES
  -- AirWave Sneaker X1
  (gen_random_uuid()::text, 'prod_sneaker_x1', 'wh_mumbai',    15, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_sneaker_x1', 'wh_delhi',      8, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_sneaker_x1', 'wh_bangalore',  3, 0, NOW(), NOW()),
  -- Urban Trek Backpack Pro
  (gen_random_uuid()::text, 'prod_backpack_pro', 'wh_mumbai',   22, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_backpack_pro', 'wh_delhi',    18, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_backpack_pro', 'wh_bangalore',12, 0, NOW(), NOW()),
  -- SoundCore Elite ANC (1 unit in Delhi — perfect for concurrency demo!)
  (gen_random_uuid()::text, 'prod_headphones_elite', 'wh_mumbai',   10, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_headphones_elite', 'wh_delhi',     1, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_headphones_elite', 'wh_bangalore', 6, 0, NOW(), NOW()),
  -- ChronoFit Sport Watch (out of stock in Mumbai)
  (gen_random_uuid()::text, 'prod_watch_sport', 'wh_mumbai',    0, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_watch_sport', 'wh_delhi',     4, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_watch_sport', 'wh_bangalore', 2, 0, NOW(), NOW()),
  -- FlexGrip Yoga Mat
  (gen_random_uuid()::text, 'prod_yoga_mat', 'wh_mumbai',   30, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_yoga_mat', 'wh_delhi',    25, 0, NOW(), NOW()),
  (gen_random_uuid()::text, 'prod_yoga_mat', 'wh_bangalore',20, 0, NOW(), NOW())
ON CONFLICT ("productId", "warehouseId") DO NOTHING;
