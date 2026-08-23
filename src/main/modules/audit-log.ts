import { getDb } from '../../database/db';

/**
 * Records an audit trail entry. The audit_logs table has existed since the
 * Phase 1 schema but was never actually written to by any module — this is
 * the first real writer. Deliberately logs only entity references and a
 * short human-readable action, never full record payloads (so nothing
 * sensitive — prices, personal data — ends up duplicated into the log).
 */
export function logAction(userId: number | null, action: string, entityType: string, entityId: number | null, details?: string) {
  try {
    getDb().prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details)
      VALUES (?, ?, ?, ?, ?)
    `).run(userId, action, entityType, entityId, details ?? null);
  } catch {
    // Audit logging must never break the underlying business operation —
    // if this insert fails for any reason, swallow it rather than throw.
  }
}

export function listAuditLogs(params: { entityType?: string; entityId?: number; limit?: number } = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.entityType) { where.push('entity_type = ?'); args.push(params.entityType); }
  if (params.entityId) { where.push('entity_id = ?'); args.push(params.entityId); }
  return db.prepare(`
    SELECT al.*, u.full_name as user_name FROM audit_logs al
    LEFT JOIN users u ON u.id = al.user_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY al.created_at DESC LIMIT ?
  `).all(...args, params.limit ?? 100);
}
