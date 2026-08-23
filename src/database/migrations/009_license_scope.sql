-- Final licensing model correction: V1 licenses are scoped to ONE
-- authorized installation, honestly reflecting what an offline-first
-- architecture with no central server can actually guarantee. Additive
-- only — the existing `max_activations` column is left in place
-- (unused for enforcement going forward, harmless to keep for any
-- already-issued license rows that predate this correction) rather than
-- dropped, avoiding a destructive schema change for no benefit.
ALTER TABLE licenses ADD COLUMN scope TEXT DEFAULT 'single_installation';
