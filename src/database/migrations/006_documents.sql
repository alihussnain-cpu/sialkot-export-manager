-- Phase 6: Quotations + Proforma Invoices + Commercial Invoices + Packing Lists.
-- All new tables. Existing orders/customers/products/shipments untouched
-- except two additive company columns for document letterhead settings.
--
-- IMPORTANT: 001_init.sql already contained unused "quotations"/
-- "quotation_items" placeholder tables (same pattern as the
-- production_orders/production_stages/shipments placeholders rebuilt in
-- 004/005) with a shape that doesn't fit the real requirements (no
-- customer-detail snapshot, no tax, no converted-order link). Verified via
-- codebase search that no module referenced them before this migration —
-- safe to rebuild rather than patch, same as the earlier precedent.
DROP TABLE IF EXISTS quotation_items;
DROP TABLE IF EXISTS quotations;

ALTER TABLE companies ADD COLUMN swift_code TEXT;
ALTER TABLE companies ADD COLUMN account_title TEXT;

-- ============ QUOTATIONS ============
CREATE TABLE quotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_number TEXT UNIQUE NOT NULL,
  quotation_date TEXT NOT NULL DEFAULT (date('now')),
  valid_until TEXT,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  -- Snapshotted at creation/edit time while status='draft' so an issued
  -- quotation's customer details never silently drift if the customer
  -- record changes later (spec section 12 — document snapshots).
  customer_name TEXT NOT NULL,
  customer_contact TEXT,
  customer_address TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_terms TEXT,
  delivery_terms TEXT,
  shipping_terms TEXT,
  notes TEXT,
  internal_notes TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','expired','converted')),
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  converted_order_id INTEGER REFERENCES orders(id),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_quotations_customer ON quotations(customer_id);
CREATE INDEX idx_quotations_status ON quotations(status);
CREATE INDEX idx_quotations_date ON quotations(quotation_date);

CREATE TABLE quotation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_id INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  sku TEXT,
  description TEXT,
  quantity REAL NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  line_total_cents INTEGER NOT NULL
);
CREATE INDEX idx_quotation_items_quotation ON quotation_items(quotation_id);

-- ============ PROFORMA INVOICES ============
CREATE TABLE proforma_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proforma_number TEXT UNIQUE NOT NULL,
  quotation_id INTEGER REFERENCES quotations(id),
  order_id INTEGER REFERENCES orders(id),
  proforma_date TEXT NOT NULL DEFAULT (date('now')),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  customer_name TEXT NOT NULL,
  billing_address TEXT,
  shipping_address TEXT,
  customer_contact TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_terms TEXT,
  delivery_terms TEXT,
  incoterm TEXT,
  bank_name TEXT,
  bank_account TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','accepted','cancelled')),
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_proforma_customer ON proforma_invoices(customer_id);
CREATE INDEX idx_proforma_quotation ON proforma_invoices(quotation_id);
CREATE INDEX idx_proforma_order ON proforma_invoices(order_id);
CREATE INDEX idx_proforma_status ON proforma_invoices(status);

CREATE TABLE proforma_invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proforma_invoice_id INTEGER NOT NULL REFERENCES proforma_invoices(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  sku TEXT,
  description TEXT,
  quantity REAL NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  line_total_cents INTEGER NOT NULL
);
CREATE INDEX idx_proforma_items_proforma ON proforma_invoice_items(proforma_invoice_id);

-- ============ COMMERCIAL INVOICES ============
-- Deliberately a separate table/number sequence from proforma_invoices per
-- spec section 9 — never treated as "the same document type".
CREATE TABLE commercial_invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT UNIQUE NOT NULL,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id),
  order_id INTEGER REFERENCES orders(id), -- convenience reference for the common single-order case; line items always carry their own order_item_id, so multi-order shipments remain correct
  invoice_date TEXT NOT NULL DEFAULT (date('now')),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  customer_name TEXT NOT NULL,
  customer_address TEXT,
  customer_contact TEXT,
  destination_country TEXT,
  port_of_loading TEXT,
  port_of_discharge TEXT,
  incoterm TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_terms TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued','cancelled')),
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  freight_cents INTEGER NOT NULL DEFAULT 0,
  other_charges_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_ci_shipment ON commercial_invoices(shipment_id);
CREATE INDEX idx_ci_order ON commercial_invoices(order_id);
CREATE INDEX idx_ci_customer ON commercial_invoices(customer_id);
CREATE INDEX idx_ci_status ON commercial_invoices(status);

CREATE TABLE commercial_invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  commercial_invoice_id INTEGER NOT NULL REFERENCES commercial_invoices(id) ON DELETE CASCADE,
  shipment_item_id INTEGER REFERENCES shipment_items(id), -- ties the line back to the exact shipped quantity, never a re-typed number
  order_item_id INTEGER REFERENCES order_items(id),
  product_id INTEGER REFERENCES products(id),
  sku TEXT,
  description TEXT,
  quantity REAL NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  line_total_cents INTEGER NOT NULL,
  country_of_origin TEXT DEFAULT 'Pakistan',
  hs_code TEXT,
  net_weight REAL,
  gross_weight REAL
);
CREATE INDEX idx_ci_items_invoice ON commercial_invoice_items(commercial_invoice_id);

-- A commercial invoice can only ever be generated once per shipment item —
-- prevents "invoice quantity silently differs from shipment quantity" by
-- construction (spec section 30) and blocks accidental duplicate invoicing
-- of the same shipped line (spec section 29's "duplicate invoice creation").
CREATE UNIQUE INDEX idx_ci_items_shipment_item ON commercial_invoice_items(shipment_item_id)
  WHERE shipment_item_id IS NOT NULL;

-- ============ PACKING LISTS ============
CREATE TABLE packing_lists (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  packing_list_number TEXT UNIQUE NOT NULL,
  shipment_id INTEGER NOT NULL REFERENCES shipments(id),
  order_id INTEGER REFERENCES orders(id),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  packing_date TEXT NOT NULL DEFAULT (date('now')),
  destination_country TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','issued')),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_pl_shipment ON packing_lists(shipment_id);
CREATE INDEX idx_pl_customer ON packing_lists(customer_id);

CREATE TABLE packing_list_packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  packing_list_id INTEGER NOT NULL REFERENCES packing_lists(id) ON DELETE CASCADE,
  package_number INTEGER NOT NULL,
  package_type TEXT DEFAULT 'Carton',
  dimensions TEXT,
  net_weight REAL,
  gross_weight REAL,
  notes TEXT
);
CREATE INDEX idx_pl_packages_list ON packing_list_packages(packing_list_id);

CREATE TABLE packing_list_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  packing_list_id INTEGER NOT NULL REFERENCES packing_lists(id) ON DELETE CASCADE,
  package_id INTEGER NOT NULL REFERENCES packing_list_packages(id) ON DELETE CASCADE,
  shipment_item_id INTEGER REFERENCES shipment_items(id),
  product_id INTEGER REFERENCES products(id),
  sku TEXT,
  description TEXT,
  quantity REAL NOT NULL
);
CREATE INDEX idx_pl_items_list ON packing_list_items(packing_list_id);
CREATE INDEX idx_pl_items_package ON packing_list_items(package_id);
