import { getDb } from '../../database/db';
import { ORDER_STATUSES as SHARED_ORDER_STATUSES } from '../../shared/order-constants';
import { nextSequenceNumber } from './sequence';

export const ORDER_STATUSES = SHARED_ORDER_STATUSES;
export type OrderStatus = typeof ORDER_STATUSES[number];

// Cost category is a free-text field at the database level (matches the
// spec's "allow custom cost categories if appropriate"). The shared list in
// order-constants.ts is only used to populate the dropdown / labels in the UI.
const NON_TERMINAL_FOR_OVERDUE = ['completed', 'cancelled', 'shipped'];

export interface OrderItemInput {
  product_id?: number | null;
  sku?: string;
  description?: string;
  unit?: string;
  quantity: number;
  unit_price_cents: number;
  discount_cents?: number;
}

export interface OrderInput {
  customer_id: number;
  order_date: string;
  delivery_date?: string | null;
  currency?: string;
  exchange_rate?: number;
  payment_terms?: string;
  shipping_terms?: string;
  status?: OrderStatus;
  discount_cents?: number;
  shipping_charges_cents?: number;
  other_charges_cents?: number;
  notes?: string;
  items: OrderItemInput[];
}

export interface OrderListParams {
  search?: string;
  customerId?: number;
  status?: OrderStatus | 'all';
  currency?: string;
  paymentStatus?: 'unpaid' | 'partially_paid' | 'paid' | 'all';
  dateFrom?: string;
  dateTo?: string;
  deliveryFrom?: string;
  deliveryTo?: string;
  overdueOnly?: boolean;
  sortBy?: 'order_date' | 'delivery_date' | 'total_cents' | 'created_at' | 'profit' | 'margin' | 'order_number';
  sortDir?: 'asc' | 'desc';
}

function validateOrder(input: OrderInput) {
  const errors: string[] = [];
  if (!input.customer_id) errors.push('Customer is required.');
  if (!input.order_date) errors.push('Order date is required.');
  if (input.delivery_date && input.order_date && input.delivery_date < input.order_date) {
    errors.push('Delivery date cannot be earlier than the order date.');
  }
  if (input.status && !ORDER_STATUSES.includes(input.status)) errors.push('Invalid order status.');
  if (input.discount_cents !== undefined && input.discount_cents < 0) errors.push('Discount cannot be negative.');
  if (input.shipping_charges_cents !== undefined && input.shipping_charges_cents < 0) errors.push('Shipping charges cannot be negative.');
  if (input.other_charges_cents !== undefined && input.other_charges_cents < 0) errors.push('Other charges cannot be negative.');

  if (!input.items || input.items.length === 0) {
    errors.push('At least one order item is required.');
  } else {
    for (const [i, item] of input.items.entries()) {
      if (!item.quantity || item.quantity <= 0) errors.push(`Item ${i + 1}: quantity must be greater than zero.`);
      if (item.unit_price_cents === undefined || item.unit_price_cents < 0) errors.push(`Item ${i + 1}: unit price cannot be negative.`);
      if (item.discount_cents !== undefined && item.discount_cents < 0) errors.push(`Item ${i + 1}: discount cannot be negative.`);
    }
  }

  const subtotal = (input.items ?? []).reduce((s, it) => s + Math.round((it.quantity || 0) * (it.unit_price_cents || 0)), 0);
  if ((input.discount_cents ?? 0) > subtotal) {
    errors.push('Discount cannot be greater than the order subtotal.');
  }

  if (errors.length) throw new Error(errors.join(' '));
}

function nextOrderNumber(): string {
  const db = getDb();
  return nextSequenceNumber(db, 'orders', 'order_number', 'ORD-');
}

/** Quantity × Unit Price = Line Total, rounded to the nearest integer cent. */
function lineTotalCents(quantity: number, unitPriceCents: number): number {
  return Math.round(quantity * unitPriceCents);
}

/** Subtotal - Discount + Shipping Charges + Other Charges = Grand Total. */
function recalcTotals(items: OrderItemInput[], discountCents: number, shippingCents: number, otherCents: number) {
  const subtotal_cents = items.reduce((sum, it) => sum + lineTotalCents(it.quantity, it.unit_price_cents), 0);
  const total_cents = subtotal_cents - discountCents + shippingCents + otherCents;
  return { subtotal_cents, total_cents };
}

function productionStatusFor(status: string): 'not_started' | 'in_progress' | 'completed' | 'cancelled' {
  if (status === 'cancelled') return 'cancelled';
  if (status === 'inquiry' || status === 'quotation') return 'not_started';
  if (status === 'shipped' || status === 'completed') return 'completed';
  return 'in_progress'; // confirmed, production, qc, packed, ready_to_ship
}

function paymentStatusFor(totalCents: number, paidCents: number): 'unpaid' | 'partially_paid' | 'paid' {
  if (paidCents <= 0) return 'unpaid';
  if (paidCents >= totalCents) return 'paid';
  return 'partially_paid';
}

function friendlyOrderNumberError(e: any): Error {
  if (typeof e?.message === 'string' && e.message.includes('UNIQUE constraint failed') && e.message.includes('orders.order_number')) {
    return new Error('That order number already exists. Please try again.');
  }
  return e instanceof Error ? e : new Error('An unexpected database error occurred.');
}

// Paid-so-far is the SINGLE SOURCE OF TRUTH: SUM of payment_allocations
// for this order — never payments.amount_cents / payments.order_id
// directly, because one payment can now be split across multiple orders
// (see payments.ts). Using the raw payment amount here would double-count
// (or wrongly attribute) any payment that isn't allocated 100% to this
// one order.
const PAID_SQL = `COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE order_id = o.id), 0)`;
const TOTAL_COST_SQL = `COALESCE((SELECT SUM(amount_cents) FROM order_costs WHERE order_id = o.id), 0)`;
const IS_OVERDUE_SQL = `CASE WHEN o.delivery_date IS NOT NULL AND o.delivery_date < date('now') AND o.status NOT IN ('completed','cancelled','shipped') THEN 1 ELSE 0 END`;

function annotate(row: any) {
  const paid_cents = row.paid_cents ?? 0;
  const total_cost_cents = row.total_cost_cents ?? 0;
  const profit_cents = row.total_cents - total_cost_cents;
  const margin_percent = row.total_cents > 0 ? (profit_cents / row.total_cents) * 100 : 0;
  return {
    ...row,
    paid_cents,
    total_cost_cents,
    profit_cents,
    margin_percent,
    payment_status: paymentStatusFor(row.total_cents, paid_cents),
    production_status: productionStatusFor(row.status),
    is_overdue: !!row.is_overdue,
  };
}

export function listOrders(params: OrderListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];

  if (params.status && params.status !== 'all') { where.push('o.status = ?'); args.push(params.status); }
  if (params.customerId) { where.push('o.customer_id = ?'); args.push(params.customerId); }
  if (params.currency) { where.push('o.currency = ?'); args.push(params.currency); }
  if (params.dateFrom) { where.push('o.order_date >= ?'); args.push(params.dateFrom); }
  if (params.dateTo) { where.push('o.order_date <= ?'); args.push(params.dateTo); }
  if (params.deliveryFrom) { where.push('o.delivery_date >= ?'); args.push(params.deliveryFrom); }
  if (params.deliveryTo) { where.push('o.delivery_date <= ?'); args.push(params.deliveryTo); }
  if (params.overdueOnly) { where.push(`(${IS_OVERDUE_SQL}) = 1`); }
  if (params.search) {
    where.push(`(o.order_number LIKE ? OR c.company_name LIKE ? OR EXISTS (
      SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND (oi.sku LIKE ? OR oi.description LIKE ?)
    ))`);
    const like = `%${params.search}%`;
    args.push(like, like, like, like);
  }

  const sortColMap: Record<string, string> = {
    order_date: 'o.order_date', delivery_date: 'o.delivery_date',
    total_cents: 'o.total_cents', created_at: 'o.created_at', order_number: 'o.order_number',
  };
  const inSqlSort = sortColMap[params.sortBy ?? 'order_date'];
  const sortDir = params.sortDir === 'asc' ? 'ASC' : 'DESC';

  let rows = db.prepare(`
    SELECT o.*, c.company_name as customer_name, c.currency as customer_currency,
      (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as item_count,
      ${PAID_SQL} as paid_cents, ${TOTAL_COST_SQL} as total_cost_cents, (${IS_OVERDUE_SQL}) as is_overdue
    FROM orders o
    JOIN customers c ON c.id = o.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ${inSqlSort ? `ORDER BY ${inSqlSort} ${sortDir}` : ''}
  `).all(...args).map(annotate);

  if (params.paymentStatus && params.paymentStatus !== 'all') {
    rows = rows.filter((r: any) => r.payment_status === params.paymentStatus);
  }

  if (params.sortBy === 'profit') {
    rows.sort((a: any, b: any) => (params.sortDir === 'asc' ? a.profit_cents - b.profit_cents : b.profit_cents - a.profit_cents));
  } else if (params.sortBy === 'margin') {
    rows.sort((a: any, b: any) => (params.sortDir === 'asc' ? a.margin_percent - b.margin_percent : b.margin_percent - a.margin_percent));
  }

  return rows;
}

export function getOrder(id: number) {
  const db = getDb();
  const order = db.prepare(`
    SELECT o.*, c.company_name as customer_name, c.currency as customer_currency,
      c.country as customer_country, c.payment_terms as customer_payment_terms,
      c.credit_limit_cents as customer_credit_limit_cents,
      ${PAID_SQL} as paid_cents, ${TOTAL_COST_SQL} as total_cost_cents, (${IS_OVERDUE_SQL}) as is_overdue
    FROM orders o JOIN customers c ON c.id = o.customer_id WHERE o.id = ?
  `).get(id) as any;
  if (!order) throw new Error('Order not found.');

  // Customer's overall outstanding across ALL their non-cancelled orders —
  // same allocation-based formula as customers.ts's OUTSTANDING_SQL (kept
  // in sync deliberately; see the Phase 4 integration audit). This does
  // NOT use the invoices table, since Invoices don't exist as an
  // operational feature until Phase 6 — orders are the real receivable
  // unit today.
  const custOutstanding = db.prepare(`
    SELECT
      COALESCE((SELECT SUM(total_cents) FROM orders WHERE customer_id = ? AND status != 'cancelled'), 0)
      - COALESCE((SELECT SUM(pa.amount_cents) FROM payment_allocations pa
                  JOIN orders o2 ON o2.id = pa.order_id WHERE o2.customer_id = ?), 0) as v
  `).get(order.customer_id, order.customer_id) as any;

  const items = db.prepare(`
    SELECT oi.*, p.product_name, p.unit as product_unit FROM order_items oi
    LEFT JOIN products p ON p.id = oi.product_id
    WHERE oi.order_id = ? ORDER BY oi.id
  `).all(id).map((it: any) => ({ ...it, unit: it.unit || it.product_unit || null }));

  return { ...annotate(order), customer_outstanding_cents: custOutstanding.v, items };
}

function insertItems(orderId: number, items: OrderItemInput[]) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO order_items (order_id, product_id, sku, description, unit, quantity, unit_price_cents, discount_cents, line_total_cents)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of items) {
    stmt.run(
      orderId, item.product_id ?? null, item.sku ?? null, item.description ?? null, item.unit ?? null,
      item.quantity, item.unit_price_cents, item.discount_cents ?? 0,
      lineTotalCents(item.quantity, item.unit_price_cents)
    );
  }
}

export function createOrder(input: OrderInput) {
  validateOrder(input);
  const db = getDb();
  const { subtotal_cents, total_cents } = recalcTotals(
    input.items, input.discount_cents ?? 0, input.shipping_charges_cents ?? 0, input.other_charges_cents ?? 0
  );

  const run = db.transaction(() => {
    const orderNumber = nextOrderNumber();
    const info = db.prepare(`
      INSERT INTO orders
        (order_number, customer_id, order_date, delivery_date, currency, exchange_rate,
         payment_terms, shipping_terms, status, discount_cents, shipping_charges_cents,
         other_charges_cents, additional_charges_cents, subtotal_cents, total_cents, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderNumber, input.customer_id, input.order_date, input.delivery_date ?? null,
      input.currency ?? 'USD', input.exchange_rate ?? 1, input.payment_terms ?? null,
      input.shipping_terms ?? null,
      // Per spec: new orders default to Confirmed rather than the DB column's
      // own default of Inquiry (kept for any future quotation-first flow).
      input.status ?? 'confirmed',
      input.discount_cents ?? 0, input.shipping_charges_cents ?? 0, input.other_charges_cents ?? 0,
      (input.shipping_charges_cents ?? 0) + (input.other_charges_cents ?? 0), // legacy column, kept in sync
      subtotal_cents, total_cents, input.notes ?? null
    );
    const orderId = info.lastInsertRowid as number;
    insertItems(orderId, input.items);
    return orderId;
  });

  let orderId: number;
  try {
    orderId = run();
  } catch (e) {
    throw friendlyOrderNumberError(e);
  }
  return getOrder(orderId);
}

export function updateOrder(id: number, input: OrderInput) {
  validateOrder(input);
  const db = getDb();
  getOrder(id); // throws if missing
  const { subtotal_cents, total_cents } = recalcTotals(
    input.items, input.discount_cents ?? 0, input.shipping_charges_cents ?? 0, input.other_charges_cents ?? 0
  );

  // Fully transactional: the order row and its entire item set are replaced
  // together. If anything throws, better-sqlite3's transaction() rolls back
  // everything — no partially-updated order is ever left behind.
  const run = db.transaction(() => {
    db.prepare(`
      UPDATE orders SET customer_id=?, order_date=?, delivery_date=?, currency=?, exchange_rate=?,
        payment_terms=?, shipping_terms=?, discount_cents=?, shipping_charges_cents=?, other_charges_cents=?,
        additional_charges_cents=?, subtotal_cents=?, total_cents=?, notes=?, updated_at=datetime('now')
      WHERE id = ?
    `).run(
      input.customer_id, input.order_date, input.delivery_date ?? null, input.currency ?? 'USD',
      input.exchange_rate ?? 1, input.payment_terms ?? null, input.shipping_terms ?? null,
      input.discount_cents ?? 0, input.shipping_charges_cents ?? 0, input.other_charges_cents ?? 0,
      (input.shipping_charges_cents ?? 0) + (input.other_charges_cents ?? 0),
      subtotal_cents, total_cents, input.notes ?? null, id
    );
    db.prepare(`DELETE FROM order_items WHERE order_id = ?`).run(id);
    insertItems(id, input.items);
  });
  run();
  return getOrder(id);
}

export function updateOrderStatus(id: number, status: OrderStatus) {
  if (!ORDER_STATUSES.includes(status)) throw new Error('Invalid order status.');
  const db = getDb();
  getOrder(id);
  // Phase 5 integration guard (spec section 14's explicit example of what
  // to avoid): don't allow an order to be marked Shipped if no shipment
  // actually references it yet. This does NOT auto-change status the other
  // direction — the user still drives the status dropdown; this only
  // blocks the one clearly-wrong transition the spec calls out by name.
  if (status === 'shipped') {
    const hasShipment = db.prepare(`
      SELECT COUNT(*) as c FROM shipment_items si
      JOIN order_items oi ON oi.id = si.order_item_id
      JOIN shipments s ON s.id = si.shipment_id
      WHERE oi.order_id = ? AND s.status != 'cancelled'
    `).get(id) as any;
    if (hasShipment.c === 0) {
      throw new Error('This order cannot be marked Shipped because no shipment has been created for it yet.');
    }
  }
  db.prepare(`UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, id);
  return getOrder(id);
}

// --- Order Payments (Phase 4 audit section 3: show individual payments allocated to this order) ---

/** Related commercial documents for Order Detail (spec section 22): the quotation that became this order (if any), and any proforma/commercial invoices/packing lists generated from it. */
export function getOrderDocuments(orderId: number) {
  const db = getDb();
  const quotation = db.prepare(`SELECT id, quotation_number, status FROM quotations WHERE converted_order_id = ?`).get(orderId);
  const proformas = db.prepare(`SELECT id, proforma_number, status, total_cents, currency FROM proforma_invoices WHERE order_id = ? ORDER BY created_at DESC`).all(orderId);
  const commercialInvoices = db.prepare(`
    SELECT DISTINCT ci.id, ci.invoice_number, ci.status, ci.total_cents, ci.currency
    FROM commercial_invoices ci
    WHERE ci.order_id = ? OR ci.id IN (
      SELECT commercial_invoice_id FROM commercial_invoice_items WHERE order_item_id IN (SELECT id FROM order_items WHERE order_id = ?)
    )
    ORDER BY ci.created_at DESC
  `).all(orderId, orderId);
  const packingLists = db.prepare(`
    SELECT DISTINCT pl.id, pl.packing_list_number, pl.status
    FROM packing_lists pl
    JOIN packing_list_items pli ON pli.packing_list_id = pl.id
    JOIN shipment_items si ON si.id = pli.shipment_item_id
    JOIN order_items oi ON oi.id = si.order_item_id
    WHERE oi.order_id = ?
    ORDER BY pl.created_at DESC
  `).all(orderId);
  return { quotation, proformas, commercial_invoices: commercialInvoices, packing_lists: packingLists };
}

export function getOrderPayments(orderId: number) {
  const db = getDb();
  return db.prepare(`
    SELECT pa.id as allocation_id, pa.amount_cents as allocated_cents, p.id as payment_id,
      p.payment_number, p.payment_date, p.currency, p.payment_method, p.reference
    FROM payment_allocations pa
    JOIN payments p ON p.id = pa.payment_id
    WHERE pa.order_id = ?
    ORDER BY p.payment_date ASC, p.id ASC
  `).all(orderId);
}

/**
 * Phase 5 audit sections 2-4: a single, derived (never manually settable)
 * production/shipment stage, computed live from real production_items and
 * shipment data — never from the order's own manually-set `status` field,
 * so it can never "lie". This does NOT replace or overwrite order.status
 * (which stays exactly as it was, fully backward compatible); it's an
 * additional read-only field shown alongside it. Multi-product aware: an
 * order is only "fully produced"/"fully shipped" when EVERY item is,
 * never based on aggregate/total rows alone (spec section 4).
 */
export function getOrderProductionShipmentStage(orderId: number) {
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as any;
  if (!order) throw new Error('Order not found.');

  if (order.status === 'cancelled') {
    return { stage: 'cancelled', items: [] };
  }

  const productionOrder = db.prepare('SELECT * FROM production_orders WHERE order_id = ?').get(orderId) as any;

  const items = db.prepare(`
    SELECT oi.id as order_item_id, oi.quantity as ordered_quantity, oi.description, p.product_name, p.sku,
      pi.production_quantity, pi.completed_quantity, pi.rejected_quantity,
      COALESCE((
        SELECT SUM(si.quantity) FROM shipment_items si JOIN shipments s ON s.id = si.shipment_id
        WHERE si.order_item_id = oi.id AND s.status IN ('in_transit','arrived','delivered')
      ), 0) as shipped_quantity,
      (
        SELECT MIN(CASE WHEN s.status = 'delivered' THEN 1 ELSE 0 END) FROM shipment_items si JOIN shipments s ON s.id = si.shipment_id
        WHERE si.order_item_id = oi.id AND s.status IN ('in_transit','arrived','delivered')
      ) as all_shipments_delivered
    FROM order_items oi
    LEFT JOIN products p ON p.id = oi.product_id
    LEFT JOIN production_items pi ON pi.order_item_id = oi.id
    WHERE oi.order_id = ?
  `).all(orderId) as any[];

  const withDetail = items.map((it) => {
    const produced = it.completed_quantity ?? 0;
    const rejected = it.rejected_quantity ?? 0;
    const productionQty = it.production_quantity ?? 0;
    const remainingToProduce = Math.max(0, productionQty - produced - rejected);
    const remainingToShip = Math.max(0, it.ordered_quantity - it.shipped_quantity);
    return {
      order_item_id: it.order_item_id, product_name: it.product_name, sku: it.sku,
      ordered_quantity: it.ordered_quantity, produced_quantity: produced, rejected_quantity: rejected,
      remaining_to_produce: remainingToProduce, shipped_quantity: it.shipped_quantity, remaining_to_ship: remainingToShip,
      production_complete: it.production_quantity !== null && (produced + rejected) >= productionQty,
      fully_shipped: it.shipped_quantity >= it.ordered_quantity,
      delivered: it.shipped_quantity > 0 && !!it.all_shipments_delivered,
    };
  });

  const hasProductionOrder = !!productionOrder;
  const anyProductionActivity = withDetail.some((it) => it.produced_quantity + it.rejected_quantity > 0);
  const allProductionComplete = hasProductionOrder && withDetail.length > 0 && withDetail.every((it) => it.production_complete);
  const anyShipped = withDetail.some((it) => it.shipped_quantity > 0);
  const allFullyShipped = withDetail.length > 0 && withDetail.every((it) => it.fully_shipped);
  const allDelivered = allFullyShipped && withDetail.every((it) => it.delivered);

  let stage: string;
  if (allFullyShipped && allDelivered) stage = 'completed';
  else if (allFullyShipped) stage = 'shipped';
  else if (anyShipped) stage = 'partially_shipped';
  else if (allProductionComplete) stage = 'production_completed';
  else if (anyProductionActivity) stage = 'partially_produced';
  else if (hasProductionOrder) stage = 'in_production';
  else stage = 'confirmed';

  return { stage, production_number: productionOrder?.production_number ?? null, items: withDetail };
}

// --- Order Costing & Profit ---

export function listOrderCosts(orderId: number) {
  return getDb().prepare(`
    SELECT oc.*, s.company_name as supplier_name FROM order_costs oc
    LEFT JOIN suppliers s ON s.id = oc.supplier_id
    WHERE oc.order_id = ? ORDER BY oc.id
  `).all(orderId);
}

export interface OrderCostInput {
  cost_type: string;
  description?: string;
  amount_cents: number;
  currency?: string;
  exchange_rate?: number;
  expense_date?: string;
  supplier_id?: number | null;
  payee?: string;
  notes?: string;
}

function validateCost(input: OrderCostInput) {
  const errors: string[] = [];
  if (!input.cost_type || !input.cost_type.trim()) errors.push('Cost category is required.');
  if (input.amount_cents === undefined || input.amount_cents <= 0) errors.push('Cost amount must be greater than zero.');
  if (input.exchange_rate !== undefined && input.exchange_rate <= 0) errors.push('Exchange rate must be greater than zero.');
  if (errors.length) throw new Error(errors.join(' '));
}

export function addOrderCost(orderId: number, input: OrderCostInput) {
  validateCost(input);
  const db = getDb();
  const order = getOrder(orderId) as any;
  const currency = input.currency ?? order.currency;
  const exchangeRate = input.exchange_rate ?? 1;
  // Converted amount is stored explicitly (rather than recomputed later) so
  // that changing today's exchange rate never silently rewrites the cost of
  // a past order — matches the spec's multi-currency requirement.
  const convertedAmountCents = currency === order.currency
    ? input.amount_cents
    : Math.round(input.amount_cents * exchangeRate);

  const info = db.prepare(`
    INSERT INTO order_costs
      (order_id, cost_type, description, amount_cents, currency, exchange_rate,
       converted_amount_cents, expense_date, supplier_id, payee, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderId, input.cost_type.trim(), input.description ?? null, input.amount_cents,
    currency, exchangeRate, convertedAmountCents, input.expense_date ?? new Date().toISOString().slice(0, 10),
    input.supplier_id ?? null, input.payee ?? null, input.notes ?? null
  );
  return db.prepare('SELECT * FROM order_costs WHERE id = ?').get(info.lastInsertRowid);
}

export function updateOrderCost(costId: number, input: OrderCostInput) {
  validateCost(input);
  const db = getDb();
  const existing = db.prepare('SELECT * FROM order_costs WHERE id = ?').get(costId) as any;
  if (!existing) throw new Error('Cost entry not found.');
  const order = getOrder(existing.order_id) as any;
  const currency = input.currency ?? order.currency;
  const exchangeRate = input.exchange_rate ?? 1;
  const convertedAmountCents = currency === order.currency
    ? input.amount_cents
    : Math.round(input.amount_cents * exchangeRate);

  db.prepare(`
    UPDATE order_costs SET cost_type=?, description=?, amount_cents=?, currency=?, exchange_rate=?,
      converted_amount_cents=?, expense_date=?, supplier_id=?, payee=?, notes=?
    WHERE id = ?
  `).run(
    input.cost_type.trim(), input.description ?? null, input.amount_cents, currency, exchangeRate,
    convertedAmountCents, input.expense_date ?? existing.expense_date, input.supplier_id ?? null,
    input.payee ?? null, input.notes ?? null, costId
  );
  return db.prepare('SELECT * FROM order_costs WHERE id = ?').get(costId);
}

export function deleteOrderCost(costId: number) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM order_costs WHERE id = ?').get(costId);
  if (!row) throw new Error('Cost entry not found.');
  db.prepare('DELETE FROM order_costs WHERE id = ?').run(costId);
  return { ok: true };
}

/**
 * Revenue - Total Cost = Estimated Profit; Margin % = Profit / Revenue × 100.
 * Plus cost/revenue/profit per unit (Total ÷ Total Order Quantity).
 * All computed live from stored integer cents — never from rounded display values.
 */
export function getOrderCostingSummary(orderId: number) {
  const db = getDb();
  const order = getOrder(orderId) as any;
  // Cost totals use converted_amount_cents so costs entered in a different
  // currency are correctly reflected in the order-currency profit figure.
  const costs = db.prepare(`
    SELECT oc.*, s.company_name as supplier_name FROM order_costs oc
    LEFT JOIN suppliers s ON s.id = oc.supplier_id WHERE oc.order_id = ? ORDER BY oc.id
  `).all(orderId) as any[];
  const total_cost_cents = costs.reduce((sum, c) => sum + (c.converted_amount_cents ?? c.amount_cents), 0);
  const revenue_cents = order.total_cents;
  const profit_cents = revenue_cents - total_cost_cents;
  const margin_percent = revenue_cents > 0 ? (profit_cents / revenue_cents) * 100 : 0;

  const total_quantity = (order.items ?? []).reduce((sum: number, it: any) => sum + it.quantity, 0);
  const cost_per_unit_cents = total_quantity > 0 ? total_cost_cents / total_quantity : 0;
  const revenue_per_unit_cents = total_quantity > 0 ? revenue_cents / total_quantity : 0;
  const profit_per_unit_cents = total_quantity > 0 ? profit_cents / total_quantity : 0;

  const byType: Record<string, number> = {};
  for (const c of costs) byType[c.cost_type] = (byType[c.cost_type] ?? 0) + (c.converted_amount_cents ?? c.amount_cents);

  return {
    order_number: order.order_number,
    currency: order.currency,
    revenue_cents,
    total_cost_cents,
    profit_cents,
    margin_percent,
    total_quantity,
    cost_per_unit_cents,
    revenue_per_unit_cents,
    profit_per_unit_cents,
    costs,
    costs_by_type: byType,
  };
}
