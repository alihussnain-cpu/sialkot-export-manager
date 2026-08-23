import { getDb } from '../../database/db';
import { resolveDateRange, DateFilterInput } from './date-range';
import { nextSequenceNumber } from './sequence';

export interface AllocationInput {
  order_id?: number | null;
  expense_id?: number | null;
  amount_cents: number;
}

export interface PaymentInput {
  direction: 'incoming' | 'outgoing';
  customer_id?: number | null;
  supplier_id?: number | null;
  payment_date: string;
  amount_cents: number;
  currency?: string;
  exchange_rate?: number;
  payment_method?: string;
  reference?: string;
  notes?: string;
  allocations?: AllocationInput[];
  /** Explicit acknowledgement to exceed an order/expense's outstanding balance (see section 10 of the spec — never a silent overpayment). */
  allow_overpayment?: boolean;
}

export interface PaymentListParams extends DateFilterInput {
  direction?: 'incoming' | 'outgoing' | 'all';
  customerId?: number;
  supplierId?: number;
  currency?: string;
  search?: string;
  sortBy?: 'payment_date' | 'amount_cents' | 'created_at';
  sortDir?: 'asc' | 'desc';
}

const BASE_CURRENCY = 'PKR';

function computeConvertedAmount(amountCents: number, currency: string, exchangeRate?: number): number {
  if (currency === BASE_CURRENCY) return amountCents;
  return Math.round(amountCents * (exchangeRate ?? 1));
}

function nextPaymentNumber(): string {
  const db = getDb();
  // MAX-based, not COUNT-based: deletePayment() below can hard-delete an
  // unallocated payment, which would make COUNT(*)+1 collide with a
  // still-existing payment_number (Phase 4 audit section 7/8).
  return nextSequenceNumber(db, 'payments', 'payment_number', 'PAY-');
}

function validatePayment(input: PaymentInput) {
  const errors: string[] = [];
  if (input.direction !== 'incoming' && input.direction !== 'outgoing') errors.push('Payment direction is required.');
  if (input.direction === 'incoming' && !input.customer_id) errors.push('Customer is required for a customer payment.');
  if (input.direction === 'outgoing' && !input.supplier_id) errors.push('Supplier is required for a supplier payment.');
  if (!input.payment_date) errors.push('Payment date is required.');
  if (input.amount_cents === undefined || input.amount_cents <= 0) errors.push('Amount must be greater than zero.');
  if (input.exchange_rate !== undefined && input.exchange_rate <= 0) errors.push('Exchange rate must be greater than zero.');
  if (errors.length) throw new Error(errors.join(' '));
}

/** Already-allocated total for an order (its receivable "paid" figure). */
function orderAllocatedCents(db: any, orderId: number, excludeAllocationId?: number): number {
  const row = db.prepare(`
    SELECT COALESCE(SUM(amount_cents),0) as c FROM payment_allocations
    WHERE order_id = ? ${excludeAllocationId ? 'AND id != ?' : ''}
  `).get(...(excludeAllocationId ? [orderId, excludeAllocationId] : [orderId])) as any;
  return row.c;
}

/** Already-allocated total for an expense (its payable "paid" figure). */
function expenseAllocatedCents(db: any, expenseId: number, excludeAllocationId?: number): number {
  const row = db.prepare(`
    SELECT COALESCE(SUM(amount_cents),0) as c FROM payment_allocations
    WHERE expense_id = ? ${excludeAllocationId ? 'AND id != ?' : ''}
  `).get(...(excludeAllocationId ? [expenseId, excludeAllocationId] : [expenseId])) as any;
  return row.c;
}

/**
 * Validates and inserts one allocation row. Enforces:
 *  - exactly one of order_id / expense_id (matching payment direction)
 *  - the allocation's currency must match the target's currency (multi-
 *    currency allocation conversion is out of scope for this phase — see
 *    README for the documented trim)
 *  - never silently overpays: exceeding the target's outstanding balance
 *    requires input.allow_overpayment to be explicitly true, per spec
 *    section 10 ("do not silently discard the extra amount" — here, it is
 *    never silently *allowed* either; the caller must opt in)
 */
function insertAllocation(db: any, paymentId: number, direction: string, currency: string, alloc: AllocationInput, allowOverpayment: boolean) {
  if (!alloc.amount_cents || alloc.amount_cents <= 0) throw new Error('Each allocation amount must be greater than zero.');

  if (direction === 'incoming') {
    if (!alloc.order_id) throw new Error('Customer payment allocations must reference an order.');
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(alloc.order_id) as any;
    if (!order) throw new Error('Order not found for allocation.');
    if (order.currency !== currency) {
      throw new Error(`Cannot allocate a ${currency} payment to order ${order.order_number}, which is in ${order.currency}. Record the payment in the order's currency.`);
    }
    const alreadyPaid = orderAllocatedCents(db, alloc.order_id);
    const outstanding = order.total_cents - alreadyPaid;
    if (alloc.amount_cents > outstanding && !allowOverpayment) {
      throw new Error(`OVERPAYMENT: Allocating ${(alloc.amount_cents / 100).toFixed(2)} to order ${order.order_number} exceeds its outstanding balance of ${(outstanding / 100).toFixed(2)}.`);
    }
    db.prepare('INSERT INTO payment_allocations (payment_id, order_id, amount_cents) VALUES (?, ?, ?)').run(paymentId, alloc.order_id, alloc.amount_cents);
  } else {
    if (!alloc.expense_id) throw new Error('Supplier payment allocations must reference an expense.');
    const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(alloc.expense_id) as any;
    if (!expense) throw new Error('Expense not found for allocation.');
    if (expense.currency !== currency) {
      throw new Error(`Cannot allocate a ${currency} payment to expense ${expense.expense_number}, which is in ${expense.currency}. Record the payment in the expense's currency.`);
    }
    const alreadyPaid = expenseAllocatedCents(db, alloc.expense_id);
    const outstanding = expense.amount_cents - alreadyPaid;
    if (alloc.amount_cents > outstanding && !allowOverpayment) {
      throw new Error(`OVERPAYMENT: Allocating ${(alloc.amount_cents / 100).toFixed(2)} to expense ${expense.expense_number} exceeds its outstanding balance of ${(outstanding / 100).toFixed(2)}.`);
    }
    db.prepare('INSERT INTO payment_allocations (payment_id, expense_id, amount_cents) VALUES (?, ?, ?)').run(paymentId, alloc.expense_id, alloc.amount_cents);
  }
}

export function createPayment(input: PaymentInput) {
  validatePayment(input);
  const db = getDb();
  const currency = input.currency ?? BASE_CURRENCY;
  const allocations = input.allocations ?? [];

  const allocatedTotal = allocations.reduce((s, a) => s + (a.amount_cents || 0), 0);
  if (allocatedTotal > input.amount_cents) {
    throw new Error('The total allocated amount cannot exceed the payment amount.');
  }

  const convertedAmountCents = computeConvertedAmount(input.amount_cents, currency, input.exchange_rate);

  // Fully transactional: the payment row and every allocation row are
  // created together, or none of them are. A failed allocation (bad target,
  // currency mismatch, unapproved overpayment) rolls back the whole payment
  // — never a payment left dangling with only some of its allocations.
  const run = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO payments
        (payment_number, direction, payment_type, customer_id, supplier_id, payment_date,
         amount_cents, currency, exchange_rate, converted_amount_cents, payment_method, reference, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      nextPaymentNumber(), input.direction, input.direction === 'incoming' ? 'customer' : 'supplier',
      input.customer_id ?? null, input.supplier_id ?? null, input.payment_date, input.amount_cents,
      currency, input.exchange_rate ?? 1, convertedAmountCents, input.payment_method ?? null,
      input.reference ?? null, input.notes ?? null
    );
    const paymentId = info.lastInsertRowid as number;
    for (const alloc of allocations) {
      insertAllocation(db, paymentId, input.direction, currency, alloc, !!input.allow_overpayment);
    }
    return paymentId;
  });

  const paymentId = run();
  return getPayment(paymentId);
}

export function getPayment(id: number) {
  const db = getDb();
  const payment = db.prepare(`
    SELECT p.*, c.company_name as customer_name, s.company_name as supplier_name
    FROM payments p
    LEFT JOIN customers c ON c.id = p.customer_id
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    WHERE p.id = ?
  `).get(id) as any;
  if (!payment) throw new Error('Payment not found.');

  const allocations = db.prepare(`
    SELECT pa.*, o.order_number, e.expense_number
    FROM payment_allocations pa
    LEFT JOIN orders o ON o.id = pa.order_id
    LEFT JOIN expenses e ON e.id = pa.expense_id
    WHERE pa.payment_id = ? ORDER BY pa.id
  `).all(id);

  const allocatedTotal = (allocations as any[]).reduce((s, a) => s + a.amount_cents, 0);
  const unallocated_cents = payment.amount_cents - allocatedTotal;
  const allocation_status = allocatedTotal === 0 ? 'unallocated' : unallocated_cents === 0 ? 'fully_allocated' : 'partially_allocated';

  return { ...payment, allocations, allocated_cents: allocatedTotal, unallocated_cents, allocation_status };
}

export function listPayments(params: PaymentListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];

  if (params.direction && params.direction !== 'all') { where.push('p.direction = ?'); args.push(params.direction); }
  if (params.customerId) { where.push('p.customer_id = ?'); args.push(params.customerId); }
  if (params.supplierId) { where.push('p.supplier_id = ?'); args.push(params.supplierId); }
  if (params.currency) { where.push('p.currency = ?'); args.push(params.currency); }
  if (params.search) {
    where.push('(p.payment_number LIKE ? OR p.reference LIKE ?)');
    const like = `%${params.search}%`;
    args.push(like, like);
  }
  const { from, to } = resolveDateRange(params);
  if (from) { where.push('p.payment_date >= ?'); args.push(from); }
  if (to) { where.push('p.payment_date <= ?'); args.push(to); }

  const sortColMap: Record<string, string> = {
    payment_date: 'p.payment_date', amount_cents: 'p.amount_cents', created_at: 'p.created_at',
  };
  const sortCol = sortColMap[params.sortBy ?? 'payment_date'] ?? 'p.payment_date';
  const sortDir = params.sortDir === 'asc' ? 'ASC' : 'DESC';

  const rows = db.prepare(`
    SELECT p.*, c.company_name as customer_name, s.company_name as supplier_name,
      COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE payment_id = p.id), 0) as allocated_cents
    FROM payments p
    LEFT JOIN customers c ON c.id = p.customer_id
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${sortCol} ${sortDir}
  `).all(...args) as any[];

  return rows.map((r) => {
    const unallocated_cents = r.amount_cents - r.allocated_cents;
    const allocation_status = r.allocated_cents === 0 ? 'unallocated' : unallocated_cents === 0 ? 'fully_allocated' : 'partially_allocated';
    return { ...r, unallocated_cents, allocation_status };
  });
}

export function addAllocation(paymentId: number, alloc: AllocationInput, allowOverpayment = false) {
  const db = getDb();
  const payment = getPayment(paymentId);
  if (!alloc.amount_cents || alloc.amount_cents <= 0) throw new Error('Allocation amount must be greater than zero.');
  if (alloc.amount_cents > payment.unallocated_cents) {
    throw new Error(`This exceeds the payment's unallocated amount of ${(payment.unallocated_cents / 100).toFixed(2)} ${payment.currency}.`);
  }
  const run = db.transaction(() => {
    insertAllocation(db, paymentId, payment.direction, payment.currency, alloc, allowOverpayment);
  });
  run();
  return getPayment(paymentId);
}

export function removeAllocation(allocationId: number) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM payment_allocations WHERE id = ?').get(allocationId) as any;
  if (!row) throw new Error('Allocation not found.');
  db.prepare('DELETE FROM payment_allocations WHERE id = ?').run(allocationId);
  return getPayment(row.payment_id);
}

export function updatePayment(id: number, patch: { payment_date?: string; payment_method?: string; reference?: string; notes?: string }) {
  const db = getDb();
  getPayment(id);
  db.prepare(`UPDATE payments SET payment_date = COALESCE(?, payment_date), payment_method = ?, reference = ?, notes = ? WHERE id = ?`)
    .run(patch.payment_date ?? null, patch.payment_method ?? null, patch.reference ?? null, patch.notes ?? null, id);
  return getPayment(id);
}

export function deletePayment(id: number) {
  const db = getDb();
  const payment = getPayment(id);
  if (payment.allocations.length > 0) {
    throw new Error('This payment has allocations. Remove its allocations before deleting it.');
  }
  db.prepare('DELETE FROM payments WHERE id = ?').run(id);
  return { ok: true };
}
