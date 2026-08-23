import { getDb } from '../../database/db';
import { resolveDateRange, DateFilterInput } from './date-range';

export interface ReceivablesParams extends DateFilterInput {
  customerId?: number;
  status?: 'paid' | 'partially_paid' | 'due' | 'overdue' | 'all';
}

export interface PayablesParams extends DateFilterInput {
  supplierId?: number;
  status?: 'paid' | 'partially_paid' | 'due' | 'overdue' | 'all';
}

// Status is always derived from real numbers at read time — never stored,
// so it can never drift out of sync with the underlying orders/payments.
function statusFor(outstandingCents: number, paidCents: number, dueDate: string | null): string {
  if (outstandingCents <= 0) return 'paid';
  if (dueDate && dueDate < new Date().toISOString().slice(0, 10)) return 'overdue';
  if (paidCents > 0) return 'partially_paid';
  return 'due';
}

/**
 * Accounts Receivable: one row per order (orders are the receivable unit
 * until Phase 6 adds Invoices). Due Date is the order's delivery date —
 * documented stand-in until a dedicated invoice due date exists.
 */
export function getReceivables(params: ReceivablesParams = {}) {
  const db = getDb();
  const where: string[] = [`o.status != 'cancelled'`];
  const args: any[] = [];
  if (params.customerId) { where.push('o.customer_id = ?'); args.push(params.customerId); }
  const { from, to } = resolveDateRange(params);
  if (from) { where.push('o.order_date >= ?'); args.push(from); }
  if (to) { where.push('o.order_date <= ?'); args.push(to); }

  const rows = db.prepare(`
    SELECT o.id as order_id, o.order_number, o.currency, o.total_cents, o.delivery_date as due_date,
      c.id as customer_id, c.company_name as customer_name,
      COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE order_id = o.id), 0) as paid_cents
    FROM orders o JOIN customers c ON c.id = o.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY o.order_date DESC
  `).all(...args) as any[];

  let results = rows.map((r) => {
    const outstanding_cents = r.total_cents - r.paid_cents;
    return { ...r, outstanding_cents, status: statusFor(outstanding_cents, r.paid_cents, r.due_date) };
  });

  if (params.status && params.status !== 'all') {
    results = results.filter((r) => r.status === params.status);
  }
  return results;
}

/**
 * Accounts Payable: one row per supplier-linked expense (expenses are the
 * payable unit — a Purchase Orders module is out of scope for this phase).
 */
export function getPayables(params: PayablesParams = {}) {
  const db = getDb();
  const where: string[] = [`e.is_archived = 0`, `e.supplier_id IS NOT NULL`];
  const args: any[] = [];
  if (params.supplierId) { where.push('e.supplier_id = ?'); args.push(params.supplierId); }
  const { from, to } = resolveDateRange(params);
  if (from) { where.push('e.expense_date >= ?'); args.push(from); }
  if (to) { where.push('e.expense_date <= ?'); args.push(to); }

  const rows = db.prepare(`
    SELECT e.id as expense_id, e.expense_number, e.currency, e.amount_cents as total_cents, e.due_date,
      s.id as supplier_id, s.company_name as supplier_name,
      COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE expense_id = e.id), 0) as paid_cents
    FROM expenses e JOIN suppliers s ON s.id = e.supplier_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY e.expense_date DESC
  `).all(...args) as any[];

  let results = rows.map((r) => {
    const outstanding_cents = r.total_cents - r.paid_cents;
    return { ...r, outstanding_cents, status: statusFor(outstanding_cents, r.paid_cents, r.due_date) };
  });

  if (params.status && params.status !== 'all') {
    results = results.filter((r) => r.status === params.status);
  }
  return results;
}
