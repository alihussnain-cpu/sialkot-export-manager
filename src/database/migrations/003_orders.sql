-- Phase 3 refinement. Purely additive: new columns with safe defaults/backfills only.
-- orders/order_items/order_costs tables already exist from 001_init.sql — this
-- migration extends them rather than recreating them, per instruction not to
-- modify existing migrations.

-- Orders: split the old single "additional charges" figure into Shipping
-- Charges and Other Charges, matching the spec's explicit formula
-- (Subtotal - Discount + Shipping Charges + Other Charges = Grand Total).
ALTER TABLE orders ADD COLUMN shipping_charges_cents INTEGER DEFAULT 0;
ALTER TABLE orders ADD COLUMN other_charges_cents INTEGER DEFAULT 0;
-- Backfill from the old column so any Phase-3-preview demo orders keep their totals.
UPDATE orders SET other_charges_cents = additional_charges_cents WHERE other_charges_cents = 0;

-- Order items: unit of measure (Piece/Pair/Set/etc.), shown alongside qty/price.
ALTER TABLE order_items ADD COLUMN unit TEXT;

-- Order costs: multi-currency support (original amount/currency/rate, plus the
-- converted amount in the order's currency), a proper cost date distinct from
-- the row's created_at, an optional supplier reference, free-text payee for
-- costs not tied to a supplier record, and notes.
ALTER TABLE order_costs ADD COLUMN currency TEXT DEFAULT 'PKR';
ALTER TABLE order_costs ADD COLUMN exchange_rate REAL DEFAULT 1;
ALTER TABLE order_costs ADD COLUMN converted_amount_cents INTEGER;
ALTER TABLE order_costs ADD COLUMN expense_date TEXT;
ALTER TABLE order_costs ADD COLUMN supplier_id INTEGER REFERENCES suppliers(id);
ALTER TABLE order_costs ADD COLUMN payee TEXT;
ALTER TABLE order_costs ADD COLUMN notes TEXT;

UPDATE order_costs SET converted_amount_cents = amount_cents WHERE converted_amount_cents IS NULL;
UPDATE order_costs SET expense_date = date(created_at) WHERE expense_date IS NULL;

CREATE INDEX IF NOT EXISTS idx_order_costs_supplier ON order_costs(supplier_id);
CREATE INDEX IF NOT EXISTS idx_orders_delivery_date ON orders(delivery_date);
