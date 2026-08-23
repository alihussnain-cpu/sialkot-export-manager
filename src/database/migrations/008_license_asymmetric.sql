-- Phase 8 security hardening: asymmetric (Ed25519) license signing.
-- Additive only — no existing column is dropped or renamed, so any
-- license activated under the old HMAC scheme remains visible in the
-- admin table (it will simply fail re-verification going forward, which
-- is the correct, intended behavior since it was never signed by the
-- real vendor key).
--
-- `license_key` now stores the full signed license STRING
-- (SXM-LICENSE-V1.<payload>.<signature>) rather than the old short
-- SXM-XXXX-XXXX-XXXX-XXXX format — no schema change needed for that
-- column itself since SQLite TEXT has no length limit.
ALTER TABLE licenses ADD COLUMN license_id TEXT;
ALTER TABLE licenses ADD COLUMN product_name TEXT;
ALTER TABLE licenses ADD COLUMN issued_at TEXT;
ALTER TABLE licenses ADD COLUMN product_version_policy TEXT;
CREATE INDEX idx_licenses_license_id ON licenses(license_id);
