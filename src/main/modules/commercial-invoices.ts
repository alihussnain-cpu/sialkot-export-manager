import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';

export interface CommercialInvoiceInput {
  shipment_id: number;
  invoice_date: string;
  incoterm?: string;
  freight_cents?: number;
  other_charges_cents?: number;
  notes?: string;
  itemDetails?: Record<number, { hs_code?: string; net_weight?: number; gross_weight?: number; country_of_origin?: string }>;
}

function nextInvoiceNumber(year: number): string {
  return nextSequenceNumber(getDb(), 'commercial_invoices', 'invoice_number', `CI-${year}-`);
}

export function listCommercialInvoices(params: { search?: string; customerId?: number; shipmentId?: number; status?: string } = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.customerId) { where.push('ci.customer_id = ?'); args.push(params.customerId); }
  if (params.shipmentId) { where.push('ci.shipment_id = ?'); args.push(params.shipmentId); }
  if (params.status) { where.push('ci.status = ?'); args.push(params.status); }
  if (params.search) {
    where.push('(ci.invoice_number LIKE ? OR ci.customer_name LIKE ? OR EXISTS (SELECT 1 FROM shipments s WHERE s.id=ci.shipment_id AND s.shipment_number LIKE ?))');
    const l = `%${params.search}%`; args.push(l, l, l);
  }
  return db.prepare(`
    SELECT ci.*, s.shipment_number, (SELECT COUNT(*) FROM commercial_invoice_items WHERE commercial_invoice_id = ci.id) as item_count
    FROM commercial_invoices ci JOIN shipments s ON s.id = ci.shipment_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ci.created_at DESC
  `).all(...args);
}

export function getCommercialInvoice(id: number) {
  const db = getDb();
  const inv = db.prepare(`
    SELECT ci.*, s.shipment_number FROM commercial_invoices ci JOIN shipments s ON s.id = ci.shipment_id WHERE ci.id = ?
  `).get(id) as any;
  if (!inv) throw new Error('Commercial invoice not found.');
  const items = db.prepare('SELECT * FROM commercial_invoice_items WHERE commercial_invoice_id = ? ORDER BY id').all(id);
  return { ...inv, items };
}

/**
 * Creates a commercial invoice directly from a shipment's actual items —
 * quantities are pulled verbatim from shipment_items, never re-typed by
 * the user (spec section 30: "must not silently invent quantities").
 * Pricing comes from each item's order_item unit price, also snapshotted
 * at creation. A UNIQUE index on commercial_invoice_items.shipment_item_id
 * makes it impossible to invoice the same shipped line twice — checked
 * explicitly here first for a clean error message, backed by the DB
 * constraint regardless.
 */
export function createCommercialInvoice(input: CommercialInvoiceInput) {
  const db = getDb();
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(input.shipment_id) as any;
  if (!shipment) throw new Error('Shipment not found.');

  const shipmentItems = db.prepare(`
    SELECT si.*, oi.order_id, oi.unit_price_cents as order_unit_price_cents, oi.discount_cents as order_discount_cents,
      o.order_number, o.currency as order_currency, p.product_name
    FROM shipment_items si
    JOIN order_items oi ON oi.id = si.order_item_id
    JOIN orders o ON o.id = oi.order_id
    LEFT JOIN products p ON p.id = si.product_id
    WHERE si.shipment_id = ?
  `).all(input.shipment_id) as any[];
  if (shipmentItems.length === 0) throw new Error('This shipment has no items.');

  const alreadyInvoiced = db.prepare(`
    SELECT COUNT(*) as c FROM commercial_invoice_items
    WHERE shipment_item_id IN (${shipmentItems.map(() => '?').join(',')})
  `).get(...shipmentItems.map((i) => i.id)) as any;
  if (alreadyInvoiced.c > 0) {
    throw new Error('A commercial invoice already exists for one or more items in this shipment. Each shipped line can only be invoiced once.');
  }

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(shipment.customer_id) as any;
  const orderIds = Array.from(new Set(shipmentItems.map((i) => i.order_id)));
  const primaryOrderId = orderIds.length === 1 ? orderIds[0] : null;

  const subtotal_cents = shipmentItems.reduce((s, it) => s + Math.round(it.quantity * it.order_unit_price_cents), 0);
  const freight_cents = input.freight_cents ?? 0;
  const other_charges_cents = input.other_charges_cents ?? 0;
  const total_cents = subtotal_cents + freight_cents + other_charges_cents;
  const year = new Date(input.invoice_date).getFullYear();

  const run = db.transaction(() => {
    const number = nextInvoiceNumber(year);
    const info = db.prepare(`
      INSERT INTO commercial_invoices
        (invoice_number, shipment_id, order_id, invoice_date, customer_id, customer_name, customer_address,
         customer_contact, destination_country, port_of_loading, port_of_discharge, incoterm, currency,
         payment_terms, status, subtotal_cents, freight_cents, other_charges_cents, total_cents, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)
    `).run(
      number, input.shipment_id, primaryOrderId, input.invoice_date, shipment.customer_id, customer.company_name,
      customer.address ?? null, customer.contact_person ?? null, shipment.destination_country,
      shipment.port_of_loading, shipment.port_of_discharge, input.incoterm ?? null, shipmentItems[0].order_currency,
      null, subtotal_cents, freight_cents, other_charges_cents, total_cents, input.notes ?? null
    );
    const id = info.lastInsertRowid as number;

    const stmt = db.prepare(`
      INSERT INTO commercial_invoice_items
        (commercial_invoice_id, shipment_item_id, order_item_id, product_id, sku, description, quantity,
         unit_price_cents, line_total_cents, country_of_origin, hs_code, net_weight, gross_weight)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const it of shipmentItems) {
      const detail = input.itemDetails?.[it.id];
      stmt.run(
        id, it.id, it.order_item_id, it.product_id, null, it.product_name, it.quantity, it.order_unit_price_cents,
        Math.round(it.quantity * it.order_unit_price_cents), detail?.country_of_origin ?? 'Pakistan',
        detail?.hs_code ?? null, detail?.net_weight ?? null, detail?.gross_weight ?? null
      );
    }
    return id;
  });

  let id: number;
  try {
    id = run();
  } catch (e: any) {
    if (e.message?.includes('UNIQUE constraint failed') && e.message.includes('shipment_item_id')) {
      throw new Error('A commercial invoice already exists for one or more items in this shipment.');
    }
    throw e;
  }
  return getCommercialInvoice(id);
}

export function updateCommercialInvoiceStatus(id: number, status: string) {
  const validStatuses = ['draft', 'issued', 'cancelled'];
  if (!validStatuses.includes(status)) throw new Error('Invalid invoice status.');
  const db = getDb();
  getCommercialInvoice(id);
  db.prepare(`UPDATE commercial_invoices SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  return getCommercialInvoice(id);
}

export function deleteCommercialInvoice(id: number) {
  const db = getDb();
  const existing = getCommercialInvoice(id) as any;
  if (existing.status !== 'draft') throw new Error('Only draft commercial invoices can be deleted. Issued ones must be cancelled instead.');
  db.prepare('DELETE FROM commercial_invoices WHERE id = ?').run(id);
  return { ok: true };
}
