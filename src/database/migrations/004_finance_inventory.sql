-- Phase 4: Finance + Payments + Receivables + Payables + Inventory.
-- Reuses the Phase 3 currency architecture (original amount/currency/rate +
-- stored converted amount, never silently recalculated) everywhere a
-- financial record needs currency conversion.

-- ============ EXPENSES ============
-- expenses table already exists (001_init.sql). Extend it rather than
-- duplicating: expense_number, converted_amount_cents (Phase-3-style stored
-- conversion), archive flag, a proper supplier link, and a due date so
-- Accounts Payable can show real due dates / overdue status.
ALTER TABLE expenses ADD COLUMN expense_number TEXT;
ALTER TABLE expenses ADD COLUMN converted_amount_cents INTEGER;
ALTER TABLE expenses ADD COLUMN due_date TEXT;
ALTER TABLE expenses ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id);
ALTER TABLE expenses ADD COLUMN is_archived INTEGER DEFAULT 0;

UPDATE expenses SET converted_amount_cents = amount_cents WHERE converted_amount_cents IS NULL;
UPDATE expenses SET expense_number = 'EXP-' || substr('0000' || id, -4, 4) WHERE expense_number IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_expenses_number ON expenses(expense_number);
CREATE INDEX IF NOT EXISTS idx_expenses_supplier ON expenses(supplier_id);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);

CREATE TABLE IF NOT EXISTS expense_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  is_archived INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
INSERT INTO expense_categories (name)
SELECT v FROM (
  SELECT 'Raw Material' v UNION ALL SELECT 'Fabric' UNION ALL SELECT 'Leather' UNION ALL SELECT 'Foam'
  UNION ALL SELECT 'Thread' UNION ALL SELECT 'Labour' UNION ALL SELECT 'Cutting' UNION ALL SELECT 'Stitching'
  UNION ALL SELECT 'Printing' UNION ALL SELECT 'Embroidery' UNION ALL SELECT 'Packaging' UNION ALL SELECT 'Transport'
  UNION ALL SELECT 'Electricity' UNION ALL SELECT 'Rent' UNION ALL SELECT 'Salary' UNION ALL SELECT 'Shipping'
  UNION ALL SELECT 'Customs' UNION ALL SELECT 'Marketing' UNION ALL SELECT 'Bank Charges'
  UNION ALL SELECT 'Maintenance' UNION ALL SELECT 'Office' UNION ALL SELECT 'Other'
) seed
WHERE NOT EXISTS (SELECT 1 FROM expense_categories);

-- ============ PAYMENTS ============
-- payments table already exists (001_init.sql). Add payment_number,
-- payment_type, and the same Phase-3-style stored converted amount.
ALTER TABLE payments ADD COLUMN payment_number TEXT;
ALTER TABLE payments ADD COLUMN payment_type TEXT;
ALTER TABLE payments ADD COLUMN converted_amount_cents INTEGER;

UPDATE payments SET converted_amount_cents = amount_cents WHERE converted_amount_cents IS NULL;
UPDATE payments SET payment_type = CASE WHEN direction = 'incoming' THEN 'customer' WHEN direction = 'outgoing' THEN 'supplier' ELSE 'general' END
  WHERE payment_type IS NULL;
UPDATE payments SET payment_number = 'PAY-' || substr('0000' || id, -4, 4) WHERE payment_number IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_number ON payments(payment_number);

-- Payment allocations: a single payment may be split across multiple orders
-- (customer payments) or multiple expenses (supplier payments). Exactly one
-- of order_id / expense_id is set per row, enforced in the application layer
-- (SQLite CHECK cannot easily express "exactly one of two nullable FKs" in a
-- way that ALTERs cleanly later, so this stays an app-level rule, documented
-- in payments.ts).
CREATE TABLE IF NOT EXISTS payment_allocations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id INTEGER NOT NULL REFERENCES payments(id) ON DELETE CASCADE,
  order_id INTEGER REFERENCES orders(id),
  expense_id INTEGER REFERENCES expenses(id),
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_payment ON payment_allocations(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_order ON payment_allocations(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_allocations_expense ON payment_allocations(expense_id);

-- ============ EXCHANGE RATES ============
-- exchange_rates table already exists (001_init.sql) but has never had a
-- management UI. Add a notes column for context on rate changes.
ALTER TABLE exchange_rates ADD COLUMN notes TEXT;

-- ============ INVENTORY ============
-- inventory_movements exists (001_init.sql) but its movement_type CHECK
-- constraint ('opening','purchase','used','adjustment') is too narrow for
-- the spec's full movement vocabulary, and it has never been populated by
-- any UI in Phases 1-3 (Inventory is a Phase-4 feature). SQLite can't ALTER
-- a CHECK constraint in place, so this rebuilds the table with the fuller
-- constraint, preserving any existing rows (there should be none in
-- practice, but this is defensive rather than assuming that).
CREATE TABLE inventory_movements_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  movement_date TEXT NOT NULL DEFAULT (date('now')),
  movement_type TEXT NOT NULL CHECK (movement_type IN
    ('opening','purchase','stock_in','production_in','stock_out','adjustment_in','adjustment_out','return_in','return_out')),
  quantity REAL NOT NULL, -- signed: positive for stock in, negative for stock out (sign derived from movement_type)
  reference TEXT,
  related_order_id INTEGER REFERENCES orders(id),
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now'))
);
INSERT INTO inventory_movements_new (id, product_id, movement_date, movement_type, quantity, related_order_id, notes, created_at)
SELECT id, product_id,
  COALESCE(date(created_at), date('now')),
  CASE movement_type WHEN 'used' THEN 'stock_out' ELSE movement_type END,
  quantity, related_order_id, notes, created_at
FROM inventory_movements;
DROP TABLE inventory_movements;
ALTER TABLE inventory_movements_new RENAME TO inventory_movements;
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON inventory_movements(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_date ON inventory_movements(movement_date);

-- Application setting controlling whether stock is allowed to go negative.
-- Defaults to 'false' (block by default, per spec section 15).
INSERT INTO settings (key, value)
SELECT 'allow_negative_inventory', 'false'
WHERE NOT EXISTS (SELECT 1 FROM settings WHERE key = 'allow_negative_inventory');
