import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';

export interface QuotationItemInput {
  product_id?: number | null;
  sku?: string;
  description?: string;
  quantity: number;
  unit_price_cents: number;
  discount_cents?: number;
  tax_cents?: number;
}

export interface QuotationInput {
  customer_id: number;
  quotation_date: string;
  valid_until?: string;
  currency?: string;
  payment_terms?: string;
  delivery_terms?: string;
  shipping_terms?: string;
  notes?: string;
  internal_notes?: string;
  items: QuotationItemInput[];
}

function lineTotal(it: QuotationItemInput): number {
  return Math.round(it.quantity * it.unit_price_cents) - (it.discount_cents ?? 0) + (it.tax_cents ?? 0);
}

function computeTotals(items: QuotationItemInput[]) {
  const subtotal_cents = items.reduce((s, it) => s + Math.round(it.quantity * it.unit_price_cents), 0);
  const discount_cents = items.reduce((s, it) => s + (it.discount_cents ?? 0), 0);
  const tax_cents = items.reduce((s, it) => s + (it.tax_cents ?? 0), 0);
  const total_cents = subtotal_cents - discount_cents + tax_cents;
  return { subtotal_cents, discount_cents, tax_cents, total_cents };
}

function validate(input: QuotationInput) {
  const errors: string[] = [];
  if (!input.customer_id) errors.push('Customer is required.');
  if (!input.quotation_date) errors.push('Quotation date is required.');
  if (!input.items || input.items.length === 0) errors.push('At least one item is required.');
  for (const [i, it] of (input.items ?? []).entries()) {
    if (!it.quantity || it.quantity <= 0) errors.push(`Item ${i + 1}: quantity must be greater than zero.`);
    if (it.unit_price_cents === undefined || it.unit_price_cents < 0) errors.push(`Item ${i + 1}: unit price cannot be negative.`);
  }
  if (errors.length) throw new Error(errors.join(' '));
}

function nextQuotationNumber(year: number): string {
  const db = getDb();
  return nextSequenceNumber(db, 'quotations', 'quotation_number', `QT-${year}-`);
}

export function listQuotations(params: { search?: string; customerId?: number; status?: string; dateFrom?: string; dateTo?: string } = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.customerId) { where.push('q.customer_id = ?'); args.push(params.customerId); }
  if (params.status) { where.push('q.status = ?'); args.push(params.status); }
  if (params.dateFrom) { where.push('q.quotation_date >= ?'); args.push(params.dateFrom); }
  if (params.dateTo) { where.push('q.quotation_date <= ?'); args.push(params.dateTo); }
  if (params.search) {
    where.push('(q.quotation_number LIKE ? OR q.customer_name LIKE ?)');
    const like = `%${params.search}%`; args.push(like, like);
  }
  return db.prepare(`
    SELECT q.*, (SELECT COUNT(*) FROM quotation_items WHERE quotation_id = q.id) as item_count
    FROM quotations q
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY q.created_at DESC
  `).all(...args);
}

export function getQuotation(id: number) {
  const db = getDb();
  const q = db.prepare('SELECT * FROM quotations WHERE id = ?').get(id) as any;
  if (!q) throw new Error('Quotation not found.');
  const items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY id').all(id);
  return { ...q, items };
}

function insertItems(db: any, quotationId: number, items: QuotationItemInput[]) {
  const stmt = db.prepare(`
    INSERT INTO quotation_items (quotation_id, product_id, sku, description, quantity, unit_price_cents, discount_cents, tax_cents, line_total_cents)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const it of items) {
    stmt.run(quotationId, it.product_id ?? null, it.sku ?? null, it.description ?? null, it.quantity,
      it.unit_price_cents, it.discount_cents ?? 0, it.tax_cents ?? 0, lineTotal(it));
  }
}

export function createQuotation(input: QuotationInput) {
  validate(input);
  const db = getDb();
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(input.customer_id) as any;
  if (!customer) throw new Error('Customer not found.');
  const totals = computeTotals(input.items);
  const year = new Date(input.quotation_date).getFullYear();

  const run = db.transaction(() => {
    const number = nextQuotationNumber(year);
    const info = db.prepare(`
      INSERT INTO quotations
        (quotation_number, quotation_date, valid_until, customer_id, customer_name, customer_contact, customer_address,
         currency, payment_terms, delivery_terms, shipping_terms, notes, internal_notes, status,
         subtotal_cents, discount_cents, tax_cents, total_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)
    `).run(
      number, input.quotation_date, input.valid_until ?? null, input.customer_id, customer.company_name,
      customer.contact_person ?? null, customer.address ?? null, input.currency ?? customer.currency ?? 'USD',
      input.payment_terms ?? customer.payment_terms ?? null, input.delivery_terms ?? null, input.shipping_terms ?? null,
      input.notes ?? null, input.internal_notes ?? null,
      totals.subtotal_cents, totals.discount_cents, totals.tax_cents, totals.total_cents
    );
    const id = info.lastInsertRowid as number;
    insertItems(db, id, input.items);
    return id;
  });

  return getQuotation(run());
}

export function updateQuotation(id: number, input: QuotationInput) {
  validate(input);
  const db = getDb();
  const existing = getQuotation(id) as any;
  if (existing.status !== 'draft') {
    throw new Error(`This quotation is ${existing.status} and can no longer be edited. Documents are protected from changes once issued — cancel or create a new one instead.`);
  }
  const totals = computeTotals(input.items);

  const run = db.transaction(() => {
    db.prepare(`
      UPDATE quotations SET quotation_date=?, valid_until=?, customer_id=?, currency=?, payment_terms=?,
        delivery_terms=?, shipping_terms=?, notes=?, internal_notes=?, subtotal_cents=?, discount_cents=?,
        tax_cents=?, total_cents=?, updated_at=datetime('now')
      WHERE id = ?
    `).run(
      input.quotation_date, input.valid_until ?? null, input.customer_id, input.currency ?? 'USD',
      input.payment_terms ?? null, input.delivery_terms ?? null, input.shipping_terms ?? null,
      input.notes ?? null, input.internal_notes ?? null, totals.subtotal_cents, totals.discount_cents,
      totals.tax_cents, totals.total_cents, id
    );
    db.prepare('DELETE FROM quotation_items WHERE quotation_id = ?').run(id);
    insertItems(db, id, input.items);
  });
  run();
  return getQuotation(id);
}

export function updateQuotationStatus(id: number, status: string) {
  const validStatuses = ['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted'];
  if (!validStatuses.includes(status)) throw new Error('Invalid quotation status.');
  const db = getDb();
  const existing = getQuotation(id) as any;
  if (existing.status === 'converted') throw new Error('This quotation has already been converted to an order and its status can no longer change.');
  if (status === 'converted') throw new Error('Use the Convert to Order action instead of setting this status directly.');
  db.prepare(`UPDATE quotations SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  return getQuotation(id);
}

export function deleteQuotation(id: number) {
  const db = getDb();
  const existing = getQuotation(id) as any;
  if (existing.status !== 'draft') {
    throw new Error('Only draft quotations can be deleted. Issued quotations must be cancelled/rejected instead, to preserve the audit trail.');
  }
  db.prepare('DELETE FROM quotations WHERE id = ?').run(id);
  return { ok: true };
}

/**
 * Converts an accepted quotation into a real Order — copying customer,
 * items, quantities, agreed prices, currency, and terms exactly as they
 * were quoted (never re-derived from current product prices). Fully
 * atomic: the quotation's converted_order_id link and status change
 * happen in the same transaction as the order's creation, so a failure
 * partway through leaves neither a dangling order nor a falsely-converted
 * quotation. A quotation can only ever be converted once (guarded by
 * checking status/converted_order_id before starting).
 */
export function convertQuotationToOrder(quotationId: number) {
  const db = getDb();
  const quotation = getQuotation(quotationId) as any;
  if (quotation.status === 'converted' || quotation.converted_order_id) {
    throw new Error('This quotation has already been converted to an order.');
  }
  if (quotation.status !== 'accepted') {
    throw new Error('Only an accepted quotation can be converted to an order. Mark it Accepted first.');
  }
  if (!quotation.items || quotation.items.length === 0) {
    throw new Error('This quotation has no items to convert.');
  }

  const run = db.transaction(() => {
    const orderNumber = nextSequenceNumber(db, 'orders', 'order_number', 'ORD-');
    const subtotal_cents = quotation.items.reduce((s: number, it: any) => s + Math.round(it.quantity * it.unit_price_cents), 0);
    const discount_cents = quotation.items.reduce((s: number, it: any) => s + it.discount_cents, 0);
    const total_cents = subtotal_cents - discount_cents;

    const orderInfo = db.prepare(`
      INSERT INTO orders
        (order_number, customer_id, order_date, currency, payment_terms, shipping_terms, status,
         discount_cents, subtotal_cents, total_cents, notes)
      VALUES (?, ?, date('now'), ?, ?, ?, 'confirmed', ?, ?, ?, ?)
    `).run(
      orderNumber, quotation.customer_id, quotation.currency, quotation.payment_terms,
      quotation.shipping_terms, discount_cents, subtotal_cents, total_cents,
      `Converted from quotation ${quotation.quotation_number}.`
    );
    const orderId = orderInfo.lastInsertRowid as number;

    const itemStmt = db.prepare(`
      INSERT INTO order_items (order_id, product_id, sku, description, quantity, unit_price_cents, discount_cents, line_total_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of quotation.items) {
      itemStmt.run(orderId, it.product_id, it.sku, it.description, it.quantity, it.unit_price_cents, it.discount_cents,
        Math.round(it.quantity * it.unit_price_cents));
    }

    db.prepare(`UPDATE quotations SET status = 'converted', converted_order_id = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(orderId, quotationId);

    return orderId;
  });

  const orderId = run();
  return { quotation: getQuotation(quotationId), order_id: orderId, order_number: (db.prepare('SELECT order_number FROM orders WHERE id=?').get(orderId) as any).order_number };
}
