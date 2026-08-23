import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';

export interface ProformaInput {
  quotation_id?: number | null;
  order_id?: number | null;
  proforma_date: string;
  incoterm?: string;
  billing_address?: string;
  shipping_address?: string;
  bank_name?: string;
  bank_account?: string;
  notes?: string;
}

function nextProformaNumber(year: number): string {
  return nextSequenceNumber(getDb(), 'proforma_invoices', 'proforma_number', `PI-${year}-`);
}

export function listProformas(params: { search?: string; customerId?: number; status?: string } = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.customerId) { where.push('p.customer_id = ?'); args.push(params.customerId); }
  if (params.status) { where.push('p.status = ?'); args.push(params.status); }
  if (params.search) { where.push('(p.proforma_number LIKE ? OR p.customer_name LIKE ?)'); const l = `%${params.search}%`; args.push(l, l); }
  return db.prepare(`
    SELECT p.*, (SELECT COUNT(*) FROM proforma_invoice_items WHERE proforma_invoice_id = p.id) as item_count
    FROM proforma_invoices p
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY p.created_at DESC
  `).all(...args);
}

export function getProforma(id: number) {
  const db = getDb();
  const p = db.prepare('SELECT * FROM proforma_invoices WHERE id = ?').get(id) as any;
  if (!p) throw new Error('Proforma invoice not found.');
  const items = db.prepare('SELECT * FROM proforma_invoice_items WHERE proforma_invoice_id = ? ORDER BY id').all(id);
  return { ...p, items };
}

/**
 * Creates a proforma invoice by COPYING items/customer/pricing from an
 * existing quotation or order (never manual re-entry, per spec section 6).
 * Everything is snapshotted into the new proforma row at creation time —
 * if the source quotation/order changes afterward, this proforma is
 * unaffected.
 */
export function createProforma(input: ProformaInput) {
  if (!input.quotation_id && !input.order_id) {
    throw new Error('A proforma invoice must be generated from either a quotation or an order.');
  }
  const db = getDb();

  let customerId: number, currency: string, paymentTerms: string | null, sourceItems: any[];
  if (input.quotation_id) {
    const q = db.prepare('SELECT * FROM quotations WHERE id = ?').get(input.quotation_id) as any;
    if (!q) throw new Error('Quotation not found.');
    customerId = q.customer_id; currency = q.currency; paymentTerms = q.payment_terms;
    sourceItems = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ?').all(input.quotation_id);
  } else {
    const o = db.prepare('SELECT * FROM orders WHERE id = ?').get(input.order_id) as any;
    if (!o) throw new Error('Order not found.');
    customerId = o.customer_id; currency = o.currency; paymentTerms = o.payment_terms;
    sourceItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(input.order_id);
  }
  if (sourceItems.length === 0) throw new Error('The source document has no items to copy.');

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as any;
  const subtotal_cents = sourceItems.reduce((s, it: any) => s + Math.round(it.quantity * it.unit_price_cents), 0);
  const discount_cents = sourceItems.reduce((s, it: any) => s + (it.discount_cents ?? 0), 0);
  const tax_cents = sourceItems.reduce((s, it: any) => s + (it.tax_cents ?? 0), 0);
  const total_cents = subtotal_cents - discount_cents + tax_cents;
  const year = new Date(input.proforma_date).getFullYear();

  const run = db.transaction(() => {
    const number = nextProformaNumber(year);
    const info = db.prepare(`
      INSERT INTO proforma_invoices
        (proforma_number, quotation_id, order_id, proforma_date, customer_id, customer_name, billing_address,
         shipping_address, customer_contact, currency, payment_terms, delivery_terms, incoterm, bank_name,
         bank_account, notes, status, subtotal_cents, discount_cents, tax_cents, total_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)
    `).run(
      number, input.quotation_id ?? null, input.order_id ?? null, input.proforma_date, customerId,
      customer.company_name, input.billing_address ?? customer.address ?? null,
      input.shipping_address ?? customer.address ?? null, customer.contact_person ?? null, currency,
      paymentTerms, null, input.incoterm ?? null, input.bank_name ?? null, input.bank_account ?? null,
      input.notes ?? null, subtotal_cents, discount_cents, tax_cents, total_cents
    );
    const id = info.lastInsertRowid as number;
    const stmt = db.prepare(`
      INSERT INTO proforma_invoice_items (proforma_invoice_id, product_id, sku, description, quantity, unit_price_cents, discount_cents, tax_cents, line_total_cents)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of sourceItems as any[]) {
      const lineTotal = Math.round(it.quantity * it.unit_price_cents) - (it.discount_cents ?? 0) + (it.tax_cents ?? 0);
      stmt.run(id, it.product_id ?? null, it.sku ?? null, it.description ?? null, it.quantity, it.unit_price_cents, it.discount_cents ?? 0, it.tax_cents ?? 0, lineTotal);
    }
    return id;
  });

  return getProforma(run());
}

export function updateProformaStatus(id: number, status: string) {
  const validStatuses = ['draft', 'issued', 'accepted', 'cancelled'];
  if (!validStatuses.includes(status)) throw new Error('Invalid proforma status.');
  const db = getDb();
  getProforma(id);
  db.prepare(`UPDATE proforma_invoices SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  return getProforma(id);
}

export function deleteProforma(id: number) {
  const db = getDb();
  const existing = getProforma(id) as any;
  if (existing.status !== 'draft') throw new Error('Only draft proforma invoices can be deleted. Issued ones must be cancelled instead.');
  db.prepare('DELETE FROM proforma_invoices WHERE id = ?').run(id);
  return { ok: true };
}
