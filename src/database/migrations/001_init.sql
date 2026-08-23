-- Sialkot Export Manager — Initial Schema
-- SQLite. Money stored as INTEGER cents (minor units) to avoid float drift.
-- All "amount" columns are in the transaction's original currency unless
-- prefixed pkr_ (converted at the stored exchange_rate).

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS companies (
  id INTEGER PRIMARY KEY CHECK (id = 1), -- single-company v1, singleton row
  company_name TEXT NOT NULL,
  owner_name TEXT,
  address TEXT,
  city TEXT DEFAULT 'Sialkot',
  country TEXT DEFAULT 'Pakistan',
  phone TEXT,
  whatsapp TEXT,
  email TEXT,
  website TEXT,
  ntn TEXT,
  strn TEXT,
  bank_name TEXT,
  bank_account TEXT,
  default_currency TEXT DEFAULT 'USD',
  logo_path TEXT,
  setup_completed INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','accountant','staff')),
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS exchange_rates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  currency TEXT NOT NULL,           -- USD, EUR, GBP, AED, PKR
  rate_to_pkr REAL NOT NULL,        -- 1 unit of currency = X PKR
  effective_date TEXT NOT NULL DEFAULT (date('now')),
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_exchange_rates_currency ON exchange_rates(currency, effective_date);

CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_code TEXT UNIQUE,
  company_name TEXT NOT NULL,
  contact_person TEXT,
  country TEXT,
  city TEXT,
  email TEXT,
  phone TEXT,
  whatsapp TEXT,
  website TEXT,
  address TEXT,
  currency TEXT DEFAULT 'USD',
  payment_terms TEXT,
  notes TEXT,
  is_archived INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(company_name);

CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_code TEXT UNIQUE,
  company_name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  whatsapp TEXT,
  email TEXT,
  address TEXT,
  material_type TEXT,
  payment_terms TEXT,
  notes TEXT,
  is_archived INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sku TEXT UNIQUE NOT NULL,
  product_name TEXT NOT NULL,
  category_id INTEGER REFERENCES product_categories(id),
  description TEXT,
  unit TEXT DEFAULT 'pcs',
  selling_price_cents INTEGER DEFAULT 0,
  cost_price_cents INTEGER DEFAULT 0,
  currency TEXT DEFAULT 'USD',
  minimum_stock INTEGER DEFAULT 0,
  current_stock INTEGER DEFAULT 0,
  supplier_id INTEGER REFERENCES suppliers(id),
  notes TEXT,
  is_archived INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_number TEXT UNIQUE NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  order_date TEXT NOT NULL DEFAULT (date('now')),
  delivery_date TEXT,
  currency TEXT DEFAULT 'USD',
  exchange_rate REAL DEFAULT 1,
  payment_terms TEXT,
  shipping_terms TEXT,
  status TEXT NOT NULL DEFAULT 'inquiry' CHECK (status IN
    ('inquiry','quotation','confirmed','production','qc','packed','ready_to_ship','shipped','completed','cancelled')),
  discount_cents INTEGER DEFAULT 0,
  additional_charges_cents INTEGER DEFAULT 0,
  subtotal_cents INTEGER DEFAULT 0,
  total_cents INTEGER DEFAULT 0,
  notes TEXT,
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  sku TEXT,
  description TEXT,
  quantity REAL NOT NULL DEFAULT 0,
  unit_price_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER DEFAULT 0,
  line_total_cents INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);

CREATE TABLE IF NOT EXISTS order_costs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  cost_type TEXT NOT NULL, -- raw_material, labour, cutting, stitching, printing, embroidery, packaging, transport, electricity, customs, shipping, commission, other
  description TEXT,
  amount_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_order_costs_order ON order_costs(order_id);

CREATE TABLE IF NOT EXISTS expenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  expense_date TEXT NOT NULL DEFAULT (date('now')),
  category TEXT NOT NULL,
  description TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT DEFAULT 'PKR',
  exchange_rate REAL DEFAULT 1,
  payment_method TEXT,
  payee TEXT,
  order_id INTEGER REFERENCES orders(id),
  notes TEXT,
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_order ON expenses(order_id);

CREATE TABLE IF NOT EXISTS invoices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_number TEXT UNIQUE NOT NULL,
  order_id INTEGER REFERENCES orders(id),
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  invoice_date TEXT NOT NULL DEFAULT (date('now')),
  due_date TEXT,
  currency TEXT DEFAULT 'USD',
  exchange_rate REAL DEFAULT 1,
  subtotal_cents INTEGER DEFAULT 0,
  discount_cents INTEGER DEFAULT 0,
  shipping_cents INTEGER DEFAULT 0,
  other_charges_cents INTEGER DEFAULT 0,
  total_cents INTEGER DEFAULT 0,
  payment_terms TEXT,
  status TEXT DEFAULT 'unpaid' CHECK (status IN ('unpaid','partially_paid','paid','overdue','cancelled')),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);

CREATE TABLE IF NOT EXISTS invoice_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  description TEXT,
  quantity REAL NOT NULL DEFAULT 0,
  unit_price_cents INTEGER NOT NULL DEFAULT 0,
  line_total_cents INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS quotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_number TEXT UNIQUE NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  quotation_date TEXT NOT NULL DEFAULT (date('now')),
  valid_until TEXT,
  currency TEXT DEFAULT 'USD',
  subtotal_cents INTEGER DEFAULT 0,
  discount_cents INTEGER DEFAULT 0,
  shipping_cents INTEGER DEFAULT 0,
  other_charges_cents INTEGER DEFAULT 0,
  total_cents INTEGER DEFAULT 0,
  payment_terms TEXT,
  delivery_terms TEXT,
  status TEXT DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','rejected','expired')),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS quotation_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quotation_id INTEGER NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  description TEXT,
  quantity REAL NOT NULL DEFAULT 0,
  unit_price_cents INTEGER NOT NULL DEFAULT 0,
  line_total_cents INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  direction TEXT NOT NULL CHECK (direction IN ('incoming','outgoing')),
  customer_id INTEGER REFERENCES customers(id),
  supplier_id INTEGER REFERENCES suppliers(id),
  order_id INTEGER REFERENCES orders(id),
  invoice_id INTEGER REFERENCES invoices(id),
  expense_id INTEGER REFERENCES expenses(id),
  payment_date TEXT NOT NULL DEFAULT (date('now')),
  amount_cents INTEGER NOT NULL,
  currency TEXT DEFAULT 'USD',
  exchange_rate REAL DEFAULT 1,
  payment_method TEXT,
  reference TEXT,
  notes TEXT,
  is_demo INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_supplier ON payments(supplier_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('opening','purchase','used','adjustment')),
  quantity REAL NOT NULL, -- positive = stock in, negative = stock out
  related_order_id INTEGER REFERENCES orders(id),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_product ON inventory_movements(product_id);

CREATE TABLE IF NOT EXISTS production_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  total_quantity REAL NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS production_stages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  production_order_id INTEGER NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  stage_name TEXT NOT NULL CHECK (stage_name IN
    ('cutting','stitching','printing','embroidery','finishing','qc','packing','ready_to_ship')),
  stage_order INTEGER NOT NULL,
  quantity REAL NOT NULL DEFAULT 0,
  completed_quantity REAL NOT NULL DEFAULT 0,
  start_date TEXT,
  completion_date TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending','in_progress','completed')),
  notes TEXT
);
CREATE INDEX IF NOT EXISTS idx_production_stages_po ON production_stages(production_order_id);

CREATE TABLE IF NOT EXISTS shipments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_code TEXT UNIQUE NOT NULL,
  order_id INTEGER REFERENCES orders(id),
  customer_id INTEGER REFERENCES customers(id),
  invoice_id INTEGER REFERENCES invoices(id),
  shipment_date TEXT DEFAULT (date('now')),
  destination TEXT,
  courier TEXT,
  tracking_number TEXT,
  container_number TEXT,
  num_cartons INTEGER,
  gross_weight REAL,
  net_weight REAL,
  shipping_cost_cents INTEGER DEFAULT 0,
  status TEXT DEFAULT 'preparing' CHECK (status IN ('preparing','packed','shipped','in_transit','delivered')),
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id INTEGER,
  details TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT DEFAULT (datetime('now'))
);
