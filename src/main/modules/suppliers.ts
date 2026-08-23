import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';

export interface SupplierInput {
  company_name: string;
  contact_person?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  address?: string;
  city?: string;
  country?: string;
  material_type?: string;
  payment_terms?: string;
  currency?: string;
  notes?: string;
}

export interface SupplierListParams {
  search?: string;
  country?: string;
  materialType?: string;
  status?: 'active' | 'archived' | 'all';
  sortBy?: 'company_name' | 'created_at' | 'country';
  sortDir?: 'asc' | 'desc';
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(input: SupplierInput) {
  const errors: string[] = [];
  if (!input.company_name || !input.company_name.trim()) errors.push('Company name is required.');
  if (input.email && !EMAIL_RE.test(input.email)) errors.push('Email address is not valid.');
  if (errors.length) throw new Error(errors.join(' '));
}

function nextSupplierCode(): string {
  const db = getDb();
  return nextSequenceNumber(db, 'suppliers', 'supplier_code', 'SUPP-');
}

// Purchases/payables tables (expenses/payments) already exist from Phase 1,
// so this is a real (if currently empty) computation, not a stub.
const OUTSTANDING_SQL = `
  COALESCE((SELECT SUM(amount_cents) FROM expenses WHERE supplier_id = s.id AND is_archived = 0), 0)
  - COALESCE((SELECT SUM(pa.amount_cents) FROM payment_allocations pa
              JOIN expenses e2 ON e2.id = pa.expense_id WHERE e2.supplier_id = s.id), 0)
`;

export function listSuppliers(params: SupplierListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];

  if (!params.status || params.status === 'active') where.push('s.is_archived = 0');
  else if (params.status === 'archived') where.push('s.is_archived = 1');

  if (params.search) {
    where.push('(s.company_name LIKE ? OR s.contact_person LIKE ? OR s.phone LIKE ? OR s.email LIKE ? OR s.material_type LIKE ?)');
    const like = `%${params.search}%`;
    args.push(like, like, like, like, like);
  }
  if (params.country) { where.push('s.country = ?'); args.push(params.country); }
  if (params.materialType) { where.push('s.material_type = ?'); args.push(params.materialType); }

  const sortColMap: Record<string, string> = {
    company_name: 's.company_name', created_at: 's.created_at', country: 's.country',
  };
  const sortCol = sortColMap[params.sortBy ?? 'company_name'] ?? 's.company_name';
  const sortDir = params.sortDir === 'desc' ? 'DESC' : 'ASC';

  const sql = `
    SELECT s.*, (${OUTSTANDING_SQL}) as outstanding_cents
    FROM suppliers s
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${sortCol} ${sortDir}
  `;
  return db.prepare(sql).all(...args);
}

export function getSupplier(id: number) {
  const row = getDb().prepare('SELECT * FROM suppliers WHERE id = ?').get(id);
  if (!row) throw new Error('Supplier not found.');
  return row;
}

export function getSupplierProfile(id: number) {
  const db = getDb();
  const supplier = getSupplier(id) as any;

  const totals = db.prepare(`
    SELECT
      COALESCE((SELECT SUM(amount_cents) FROM expenses WHERE supplier_id = ? AND is_archived = 0), 0) as total_purchases_cents,
      COALESCE((SELECT SUM(pa.amount_cents) FROM payment_allocations pa
                JOIN expenses e2 ON e2.id = pa.expense_id WHERE e2.supplier_id = ?), 0) as total_paid_cents,
      (SELECT MAX(payment_date) FROM payments WHERE supplier_id = ?) as last_transaction_date
  `).get(id, id, id) as any;

  return {
    supplier,
    total_purchases_cents: totals.total_purchases_cents,
    total_paid_cents: totals.total_paid_cents,
    outstanding_cents: totals.total_purchases_cents - totals.total_paid_cents,
    last_transaction_date: totals.last_transaction_date,
    purchases: db.prepare('SELECT * FROM expenses WHERE supplier_id = ? AND is_archived = 0 ORDER BY expense_date DESC LIMIT 50').all(id),
    // Per Phase 4 audit section 6: a payment can be split across multiple
    // expenses, so payment history must show which expense(s) it was
    // allocated to and how much (if any) remains unallocated — never assume
    // the full payment amount belongs to one expense.
    payments: db.prepare(`
      SELECT p.*,
        (SELECT GROUP_CONCAT(e.expense_number, ', ') FROM payment_allocations pa
         JOIN expenses e ON e.id = pa.expense_id WHERE pa.payment_id = p.id) as allocated_expenses,
        (p.amount_cents - COALESCE((SELECT SUM(pa2.amount_cents) FROM payment_allocations pa2 WHERE pa2.payment_id = p.id), 0)) as unallocated_cents
      FROM payments p WHERE p.supplier_id = ? ORDER BY p.payment_date DESC LIMIT 50
    `).all(id),
  };
}

export function createSupplier(input: SupplierInput) {
  validate(input);
  const db = getDb();
  const code = nextSupplierCode();
  const info = db.prepare(`
    INSERT INTO suppliers
      (supplier_code, company_name, contact_person, phone, whatsapp, email, website, address,
       city, country, material_type, payment_terms, currency, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    code, input.company_name.trim(), input.contact_person ?? null, input.phone ?? null,
    input.whatsapp ?? null, input.email ?? null, input.website ?? null, input.address ?? null,
    input.city ?? null, input.country ?? null, input.material_type ?? null,
    input.payment_terms ?? null, input.currency ?? 'PKR', input.notes ?? null
  );
  return getSupplier(info.lastInsertRowid as number);
}

export function updateSupplier(id: number, input: SupplierInput) {
  validate(input);
  const db = getDb();
  getSupplier(id);
  db.prepare(`
    UPDATE suppliers SET company_name=?, contact_person=?, phone=?, whatsapp=?, email=?, website=?,
      address=?, city=?, country=?, material_type=?, payment_terms=?, currency=?, notes=?,
      updated_at=datetime('now')
    WHERE id = ?
  `).run(
    input.company_name.trim(), input.contact_person ?? null, input.phone ?? null, input.whatsapp ?? null,
    input.email ?? null, input.website ?? null, input.address ?? null, input.city ?? null,
    input.country ?? null, input.material_type ?? null, input.payment_terms ?? null,
    input.currency ?? 'PKR', input.notes ?? null, id
  );
  return getSupplier(id);
}

export function archiveSupplier(id: number, archived: boolean) {
  const db = getDb();
  getSupplier(id);
  db.prepare(`UPDATE suppliers SET is_archived = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(archived ? 1 : 0, id);
  return getSupplier(id);
}
