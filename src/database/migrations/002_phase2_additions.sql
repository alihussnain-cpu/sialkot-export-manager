-- Phase 2 additions. Purely additive: new columns with safe defaults only.
-- Never drops or renames existing columns, so all Phase 1 data is preserved.

ALTER TABLE customers ADD COLUMN credit_limit_cents INTEGER DEFAULT 0;

ALTER TABLE suppliers ADD COLUMN city TEXT;
ALTER TABLE suppliers ADD COLUMN country TEXT;
ALTER TABLE suppliers ADD COLUMN website TEXT;
ALTER TABLE suppliers ADD COLUMN currency TEXT DEFAULT 'PKR';

ALTER TABLE product_categories ADD COLUMN is_archived INTEGER DEFAULT 0;
ALTER TABLE product_categories ADD COLUMN created_at TEXT;
UPDATE product_categories SET created_at = datetime('now') WHERE created_at IS NULL;

-- Seed the standard categories from the spec if the table is empty, so the
-- Products form has sensible defaults without hardcoding them in the UI.
INSERT INTO product_categories (name)
SELECT v FROM (
  SELECT 'Sportswear' v UNION ALL SELECT 'Martial Arts' UNION ALL SELECT 'Boxing'
  UNION ALL SELECT 'Football' UNION ALL SELECT 'Gloves' UNION ALL SELECT 'Textile'
  UNION ALL SELECT 'Accessories' UNION ALL SELECT 'Custom Products' UNION ALL SELECT 'Other'
) seed
WHERE NOT EXISTS (SELECT 1 FROM product_categories);
