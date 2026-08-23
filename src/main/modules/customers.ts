import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';

export interface CustomerInput {
  company_name: string;
  contact_person?: string;
  country: string;
  city?: string;
  address?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  currency?: string;
  payment_terms?: string;
  credit_limit_cents?: number;
  notes?: string;
}

export interface CustomerListParams {
  search?: string;
  country?: string;
  currency?: string;
  status?: 'active' | 'archived' | 'all';
  sortBy?: 'company_name' | 'created_at' | 'country' | 'outstanding';
  sortDir?: 'asc' | 'desc';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(input: CustomerInput) {
  const errors: string[] = [];
  if (!input.company_name || !input.company_name.trim()) errors.push('Company name is required.');
  if (!input.country || !input.country.trim()) errors.push('Country is required.');
  if (input.email && !EMAIL_RE.test(input.email)) errors.push('Email address is not valid.');
  if (input.credit_limit_cents !== undefined && input.credit_limit_cents < 0) {
    errors.push('Credit limit cannot be negative.');
  }
  if (errors.length) throw new Error(errors.join(' '));
}

function nextCustomerCode(): string {
  const db = getDb();
  return nextSequenceNumber(db, 'customers', 'customer_code', 'CUST-');
}

// Outstanding balance = total of non-cancelled orders minus allocated
// payments — the SINGLE SOURCE OF TRUTH for "how much does this customer
// still owe us", used identically here, in orders.ts (order detail's
// customer-context panel), and in Accounts Receivable. Never duplicate
// this formula elsewhere — import getCustomerOutstandingCents instead.
const OUTSTANDING_SQL = `
  COALESCE((SELECT SUM(o.total_cents) FROM orders o WHERE o.customer_id = c.id AND o.status != 'cancelled'), 0)
  - COALESCE((SELECT SUM(pa.amount_cents) FROM payment_allocations pa
              JOIN orders o2 ON o2.id = pa.order_id WHERE o2.customer_id = c.id), 0)
`;

/** Same formula as OUTSTANDING_SQL, callable directly with a customer id (used by orders.ts). */
export function getCustomerOutstandingCents(customerId: number): number {
  const row = getDb().prepare(`SELECT (${OUTSTANDING_SQL}) as v FROM customers c WHERE c.id = ?`).get(customerId) as any;
  return row ? row.v : 0;
}

export function listCustomers(params: CustomerListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];

  if (!params.status || params.status === 'active') where.push('c.is_archived = 0');
  else if (params.status === 'archived') where.push('c.is_archived = 1');

  if (params.search) {
    where.push('(c.company_name LIKE ? OR c.contact_person LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.country LIKE ?)');
    const like = `%${params.search}%`;
    args.push(like, like, like, like, like);
  }
  if (params.country) { where.push('c.country = ?'); args.push(params.country); }
  if (params.currency) { where.push('c.currency = ?'); args.push(params.currency); }

  const sortColMap: Record<string, string> = {
    company_name: 'c.company_name',
    created_at: 'c.created_at',
    country: 'c.country',
    outstanding: 'outstanding_cents',
  };
  const sortCol = sortColMap[params.sortBy ?? 'company_name'] ?? 'c.company_name';
  const sortDir = params.sortDir === 'desc' ? 'DESC' : 'ASC';

  const sql = `
    SELECT c.*, (${OUTSTANDING_SQL}) as outstanding_cents,
      (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id) as total_orders
    FROM customers c
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${sortCol} ${sortDir}
  `;
  return db.prepare(sql).all(...args);
}

export function getCustomer(id: number) {
  const row = getDb().prepare('SELECT * FROM customers WHERE id = ?').get(id);
  if (!row) throw new Error('Customer not found.');
  return row;
}

export function getCustomerProfile(id: number) {
  const db = getDb();
  const customer = getCustomer(id) as any;

  const totals = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM orders WHERE customer_id = ?) as total_orders,
      COALESCE((SELECT SUM(total_cents) FROM orders WHERE customer_id = ? AND status != 'cancelled'), 0) as total_sales_cents,
      COALESCE((SELECT SUM(pa.amount_cents) FROM payment_allocations pa
                JOIN orders o ON o.id = pa.order_id WHERE o.customer_id = ?), 0) as total_paid_cents,
      (SELECT MAX(order_date) FROM orders WHERE customer_id = ?) as last_order_date
  `).get(id, id, id, id) as any;

  const outstanding = db.prepare(`SELECT (${OUTSTANDING_SQL}) as outstanding_cents FROM customers c WHERE c.id = ?`).get(id) as any;

  return {
    customer,
    total_orders: totals.total_orders,
    total_sales_cents: totals.total_sales_cents,
    total_paid_cents: totals.total_paid_cents,
    outstanding_cents: outstanding.outstanding_cents,
    last_order_date: totals.last_order_date,
    orders: db.prepare(`
      SELECT o.*, COALESCE((SELECT SUM(amount_cents) FROM order_costs WHERE order_id = o.id), 0) as total_cost_cents
      FROM orders o WHERE o.customer_id = ? ORDER BY o.order_date DESC LIMIT 50
    `).all(id),
    payments: db.prepare(`
      SELECT p.*, (
        SELECT GROUP_CONCAT(o.order_number, ', ') FROM payment_allocations pa
        JOIN orders o ON o.id = pa.order_id WHERE pa.payment_id = p.id
      ) as allocated_orders
      FROM payments p WHERE p.customer_id = ? AND p.direction = 'incoming'
      ORDER BY p.payment_date DESC LIMIT 50
    `).all(id),
    invoices: db.prepare('SELECT * FROM invoices WHERE customer_id = ? ORDER BY invoice_date DESC LIMIT 50').all(id),
  };
}

export function createCustomer(input: CustomerInput) {
  validate(input);
  const db = getDb();
  const code = nextCustomerCode();
  const info = db.prepare(`
    INSERT INTO customers
      (customer_code, company_name, contact_person, country, city, address, phone, whatsapp,
       email, website, currency, payment_terms, credit_limit_cents, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code, input.company_name.trim(), input.contact_person ?? null, input.country.trim(),
    input.city ?? null, input.address ?? null, input.phone ?? null, input.whatsapp ?? null,
    input.email ?? null, input.website ?? null, input.currency ?? 'USD', input.payment_terms ?? null,
    input.credit_limit_cents ?? 0, input.notes ?? null
  );
  return getCustomer(info.lastInsertRowid as number);
}

export function updateCustomer(id: number, input: CustomerInput) {
  validate(input);
  const db = getDb();
  getCustomer(id); // throws if missing
  db.prepare(`
    UPDATE customers SET company_name=?, contact_person=?, country=?, city=?, address=?, phone=?,
      whatsapp=?, email=?, website=?, currency=?, payment_terms=?, credit_limit_cents=?, notes=?,
      updated_at=datetime('now')
    WHERE id = ?
  `).run(
    input.company_name.trim(), input.contact_person ?? null, input.country.trim(), input.city ?? null,
    input.address ?? null, input.phone ?? null, input.whatsapp ?? null, input.email ?? null,
    input.website ?? null, input.currency ?? 'USD', input.payment_terms ?? null,
    input.credit_limit_cents ?? 0, input.notes ?? null, id
  );
  return getCustomer(id);
}

export function archiveCustomer(id: number, archived: boolean) {
  const db = getDb();
  getCustomer(id);
  db.prepare(`UPDATE customers SET is_archived = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(archived ? 1 : 0, id);
  return getCustomer(id);
}
