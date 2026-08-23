-- Phase 5: Production + Shipments + Inventory Integration.
--
-- production_orders / production_stages / shipments existed as unused Phase 1
-- placeholders (no module ever read or wrote them — verified before writing
-- this migration) with a shape that doesn't fit the real requirements
-- (per-item production tracking, configurable stages, multi-order
-- shipments). They are rebuilt here rather than patched. This does NOT
-- touch orders, order_items, order_costs, expenses, payments,
-- payment_allocations, or any other table already in real use.

DROP TABLE IF EXISTS production_stages;
DROP TABLE IF EXISTS production_orders;
DROP TABLE IF EXISTS shipments;

-- ============ PRODUCTION ============

-- One row per Customer Order that has production tracking started.
CREATE TABLE production_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  production_number TEXT UNIQUE NOT NULL,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN
    ('not_started','planned','in_production','partially_completed','completed','on_hold','cancelled')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  start_date TEXT,
  expected_completion_date TEXT,
  actual_completion_date TEXT,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_production_orders_order ON production_orders(order_id);
CREATE INDEX idx_production_orders_status ON production_orders(status);
CREATE INDEX idx_production_orders_expected_completion ON production_orders(expected_completion_date);

-- One row per order item within a production order — orders can contain
-- multiple products, and each is tracked independently (per spec section 2).
CREATE TABLE production_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  order_item_id INTEGER NOT NULL REFERENCES order_items(id),
  product_id INTEGER REFERENCES products(id),
  ordered_quantity REAL NOT NULL,   -- snapshot of order_items.quantity at production-order creation time
  production_quantity REAL NOT NULL, -- planned production qty (defaults to ordered_quantity, editable)
  completed_quantity REAL NOT NULL DEFAULT 0, -- cumulative ACCEPTED units across all completions
  rejected_quantity REAL NOT NULL DEFAULT 0,  -- cumulative rejected units across all completions
  status TEXT NOT NULL DEFAULT 'not_started' CHECK (status IN
    ('not_started','planned','in_production','partially_completed','completed','on_hold','cancelled')),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_production_items_po ON production_items(production_order_id);
CREATE INDEX idx_production_items_order_item ON production_items(order_item_id);

-- Configurable stages (admin-managed) — a global, reusable list, not
-- per-order, so every exporter can trim/reorder to match their own floor.
CREATE TABLE production_stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
INSERT INTO production_stages (name, sort_order) VALUES
  ('Material Preparation', 1), ('Cutting', 2), ('Printing', 3), ('Embroidery', 4),
  ('Stitching', 5), ('Assembly', 6), ('Finishing', 7), ('Quality Control', 8),
  ('Packing', 9), ('Ready for Shipment', 10);

-- Per production-item, per-stage progress. Rows are created automatically
-- for every active stage when a production item is created, so the UI can
-- immediately show "where production is delayed" (spec section 5).
CREATE TABLE production_stage_progress (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  production_item_id INTEGER NOT NULL REFERENCES production_items(id) ON DELETE CASCADE,
  stage_id INTEGER NOT NULL REFERENCES production_stages(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed','skipped','on_hold')),
  started_at TEXT,
  completed_at TEXT,
  quantity_entered REAL NOT NULL DEFAULT 0,
  quantity_completed REAL NOT NULL DEFAULT 0,
  rejected_quantity REAL NOT NULL DEFAULT 0,
  notes TEXT,
  UNIQUE (production_item_id, stage_id)
);
CREATE INDEX idx_stage_progress_item ON production_stage_progress(production_item_id);

-- Individual completion/rejection events — NEVER overwritten, so partial
-- production (batch 1, batch 2, ...) stays fully traceable and auditable
-- (spec sections 11-12). Each row that has completed_quantity > 0 creates
-- exactly one linked inventory movement (see inventory_movements below).
CREATE TABLE production_completions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  production_item_id INTEGER NOT NULL REFERENCES production_items(id) ON DELETE CASCADE,
  completion_date TEXT NOT NULL DEFAULT (date('now')),
  completed_quantity REAL NOT NULL DEFAULT 0,
  rejected_quantity REAL NOT NULL DEFAULT 0,
  rejection_reason TEXT CHECK (rejection_reason IN
    ('quality_issue','damaged','incorrect_specification','material_defect','other') OR rejection_reason IS NULL),
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_production_completions_item ON production_completions(production_item_id);

-- ============ SHIPMENTS ============

CREATE TABLE shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_number TEXT UNIQUE NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  shipment_date TEXT,
  expected_arrival_date TEXT,
  shipping_method TEXT CHECK (shipping_method IN ('sea','air','courier','road','other')),
  carrier TEXT,
  tracking_number TEXT,
  container_number TEXT,
  bill_of_lading TEXT,
  air_waybill TEXT,
  commercial_reference TEXT,
  packing_list_reference TEXT,
  purchase_order_reference TEXT,
  port_of_loading TEXT,
  port_of_discharge TEXT,
  destination_country TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN
    ('draft','ready','booked','in_transit','arrived','delivered','cancelled')),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_shipments_customer ON shipments(customer_id);
CREATE INDEX idx_shipments_status ON shipments(status);
CREATE INDEX idx_shipments_date ON shipments(shipment_date);

-- A shipment can carry items from multiple orders/products (spec section
-- 17) — the order relationship is derived via order_item_id -> order_items,
-- never duplicated here.
CREATE TABLE shipment_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  order_item_id INTEGER NOT NULL REFERENCES order_items(id),
  product_id INTEGER REFERENCES products(id),
  quantity REAL NOT NULL,
  unit TEXT,
  notes TEXT
);
CREATE INDEX idx_shipment_items_shipment ON shipment_items(shipment_id);
CREATE INDEX idx_shipment_items_order_item ON shipment_items(order_item_id);

CREATE TABLE shipment_status_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id) ON DELETE CASCADE,
  from_status TEXT,
  to_status TEXT NOT NULL,
  changed_at TEXT DEFAULT (datetime('now')),
  changed_by INTEGER REFERENCES users(id),
  notes TEXT
);
CREATE INDEX idx_shipment_status_history_shipment ON shipment_status_history(shipment_id);

-- ============ INVENTORY: extend for Production/Shipment integration ============

-- inventory_movements' movement_type CHECK (from 004_finance_inventory.sql)
-- doesn't include 'shipment_out', and there's no way to trace a movement
-- back to the specific production completion or shipment item that caused
-- it. Both are needed for the duplicate-movement protection required by
-- spec section 35, so the table is rebuilt once more (same safe pattern as
-- 004 — copies existing rows, only ever adds capability).
CREATE TABLE inventory_movements_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  movement_date TEXT NOT NULL DEFAULT (date('now')),
  movement_type TEXT NOT NULL CHECK (movement_type IN
    ('opening','purchase','stock_in','production_in','stock_out','shipment_out',
     'adjustment_in','adjustment_out','return_in','return_out')),
  quantity REAL NOT NULL,
  reference TEXT,
  related_order_id INTEGER REFERENCES orders(id),
  related_production_completion_id INTEGER REFERENCES production_completions(id),
  related_shipment_item_id INTEGER REFERENCES shipment_items(id),
  notes TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT DEFAULT (datetime('now'))
);
INSERT INTO inventory_movements_new (id, product_id, movement_date, movement_type, quantity, reference, related_order_id, notes, created_by, created_at)
SELECT id, product_id, movement_date, movement_type, quantity, reference, related_order_id, notes, created_by, created_at
FROM inventory_movements;
DROP TABLE inventory_movements;
ALTER TABLE inventory_movements_new RENAME TO inventory_movements;
CREATE INDEX idx_inventory_movements_product ON inventory_movements(product_id);
CREATE INDEX idx_inventory_movements_date ON inventory_movements(movement_date);

-- Hard DB-level duplicate-movement protection (spec section 35): at most
-- ONE inventory movement of a given type may ever reference the same
-- production completion or the same shipment item. This makes "reopen and
-- re-dispatch" or "complete production twice" fail at the database layer
-- even if an application-level guard were ever bypassed.
CREATE UNIQUE INDEX idx_inv_mv_production_completion ON inventory_movements(related_production_completion_id)
  WHERE related_production_completion_id IS NOT NULL;
CREATE UNIQUE INDEX idx_inv_mv_shipment_item_type ON inventory_movements(related_shipment_item_id, movement_type)
  WHERE related_shipment_item_id IS NOT NULL;
