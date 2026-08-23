-- Phase 8: Licensing & Activation.
-- New tables only. Nothing in Phases 1-7 is touched.

CREATE TABLE licenses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  license_key TEXT UNIQUE NOT NULL,
  company_name TEXT NOT NULL,
  license_type TEXT NOT NULL CHECK (license_type IN ('trial','lifetime','demo','admin')),
  status TEXT NOT NULL DEFAULT 'inactive' CHECK (status IN ('active','inactive','suspended','expired','trial','deactivated')),
  activation_date TEXT,
  expiry_date TEXT,
  trial_start_date TEXT,
  trial_end_date TEXT,
  installation_id TEXT,
  app_version TEXT,
  max_activations INTEGER NOT NULL DEFAULT 1,
  activation_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX idx_licenses_status ON licenses(status);
CREATE INDEX idx_licenses_company ON licenses(company_name);

-- Single-row table identifying THIS installation and which license (if
-- any) is currently activated on it. id is pinned to 1 by the CHECK
-- constraint since there is exactly one installation per running app.
CREATE TABLE installation (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  installation_id TEXT UNIQUE NOT NULL,
  active_license_id INTEGER REFERENCES licenses(id),
  created_at TEXT DEFAULT (datetime('now'))
);
