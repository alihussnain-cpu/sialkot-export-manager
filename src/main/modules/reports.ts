import { getDb } from '../../database/db';
import { resolveDateRange, DateFilterInput } from './date-range';

/**
 * CURRENCY SAFETY (spec section 26): orders, order_costs, and products each
 * carry their OWN currency with no stored PKR-equivalent — unlike expenses/
 * payments, which already have a `converted_amount_cents` from the Phase 4
 * currency architecture. So:
 *  - Sales, Receivables, and product-based profit figures are ALWAYS
 *    broken out per currency (never summed across currencies).
 *  - Payments/Expenses CAN show one combined PKR total, because that
 *    conversion already exists and was captured historically — this reuses
 *    the existing Phase 4 architecture rather than inventing a new one.
 * Every function below returns currency-segmented arrays for order-based
 * figures, exactly so the renderer can never accidentally add USD + EUR.
 */

function nonCancelledOrderFilter(alias = 'o') {
  return `${alias}.status != 'cancelled'`;
}

// --- 1. Dashboard ---

export function getDashboardMetrics(params: DateFilterInput = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const dateClause = (col: string) => {
    const parts: string[] = [];
    const args: any[] = [];
    if (from) { parts.push(`${col} >= ?`); args.push(from); }
    if (to) { parts.push(`${col} <= ?`); args.push(to); }
    return { sql: parts.length ? 'AND ' + parts.join(' AND ') : '', args };
  };

  const odc = dateClause('o.order_date');
  const salesByCurrency = db.prepare(`
    SELECT o.currency, COUNT(*) as order_count, SUM(o.total_cents) as total_cents
    FROM orders o WHERE ${nonCancelledOrderFilter()} ${odc.sql}
    GROUP BY o.currency
  `).all(...odc.args);

  const pendingOrders = db.prepare(`SELECT COUNT(*) as c FROM orders o WHERE o.status NOT IN ('completed','cancelled') ${odc.sql}`).get(...odc.args) as any;
  const ordersInProduction = db.prepare(`
    SELECT COUNT(DISTINCT po.order_id) as c FROM production_orders po
    JOIN orders o ON o.id = po.order_id
    WHERE po.status IN ('planned','in_production','partially_completed') ${odc.sql}
  `).get(...odc.args) as any;
  const pendingShipments = db.prepare(`SELECT COUNT(*) as c FROM shipments WHERE status NOT IN ('delivered','cancelled')`).get() as any;

  const currencies = Array.from(new Set((salesByCurrency as any[]).map((r) => r.currency)));

  // Receivables (order-based, currency-segmented) — "as of now", not date-filtered.
  const receivables = currencies.map((currency) => {
    const row = db.prepare(`
      SELECT COALESCE(SUM(o.total_cents),0) as total, COALESCE((
        SELECT SUM(pa.amount_cents) FROM payment_allocations pa JOIN orders o2 ON o2.id = pa.order_id
        WHERE o2.currency = ? AND o2.status != 'cancelled'
      ),0) as paid
      FROM orders o WHERE o.currency = ? AND o.status != 'cancelled'
    `).get(currency, currency) as any;
    return { currency, outstanding_cents: row.total - row.paid };
  });

  // Payments received — combined PKR (via existing converted_amount_cents) + per-currency
  const pdc = dateClause('payment_date');
  const paymentsReceivedPkr = db.prepare(`SELECT COALESCE(SUM(converted_amount_cents),0) as c FROM payments WHERE direction='incoming' ${pdc.sql}`).get(...pdc.args) as any;
  const paymentsByCurrency = db.prepare(`SELECT currency, COALESCE(SUM(amount_cents),0) as total_cents FROM payments WHERE direction='incoming' ${pdc.sql} GROUP BY currency`).all(...pdc.args);

  // Expenses — combined PKR
  const edc = dateClause('expense_date');
  const expensesPkr = db.prepare(`SELECT COALESCE(SUM(converted_amount_cents),0) as c FROM expenses WHERE is_archived = 0 ${edc.sql}`).get(...edc.args) as any;

  // Estimated gross profit — order revenue minus order_costs, per currency (order-based, cannot combine).
  const profitByCurrency = currencies.map((currency) => {
    const row = db.prepare(`
      SELECT COALESCE(SUM(o.total_cents),0) as revenue,
        COALESCE((SELECT SUM(oc.converted_amount_cents) FROM order_costs oc
          JOIN orders oo ON oo.id = oc.order_id
          WHERE oo.currency = ? AND oo.status != 'cancelled' ${odc.sql.replace(/o\./g, 'oo.')}
        ), 0) as cost
      FROM orders o WHERE o.currency = ? AND ${nonCancelledOrderFilter()} ${odc.sql}
    `).get(currency, ...odc.args, currency, ...odc.args) as any;
    return { currency, revenue_cents: row.revenue, cost_cents: row.cost, profit_cents: row.revenue - row.cost };
  });

  // Inventory value — per product currency (cost basis), "as of now".
  const inventoryValueByCurrency = db.prepare(`
    SELECT currency, COALESCE(SUM(current_stock * cost_price_cents), 0) as value_cents
    FROM products WHERE is_archived = 0 AND current_stock > 0
    GROUP BY currency
  `).all();

  return {
    date_from: from ?? null, date_to: to ?? null,
    sales_by_currency: salesByCurrency,
    receivables_by_currency: receivables,
    payments_received_pkr_cents: paymentsReceivedPkr.c,
    payments_received_by_currency: paymentsByCurrency,
    expenses_pkr_cents: expensesPkr.c,
    profit_by_currency: profitByCurrency,
    inventory_value_by_currency: inventoryValueByCurrency,
    pending_orders: pendingOrders.c,
    orders_in_production: ordersInProduction.c,
    pending_shipments: pendingShipments.c,
  };
}

// --- 2. Sales Report ---

export interface SalesReportParams extends DateFilterInput {
  customerId?: number;
  productId?: number;
  country?: string;
  currency?: string;
  status?: string;
}

export function getSalesReport(params: SalesReportParams = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [nonCancelledOrderFilter()];
  const args: any[] = [];
  if (from) { where.push('o.order_date >= ?'); args.push(from); }
  if (to) { where.push('o.order_date <= ?'); args.push(to); }
  if (params.customerId) { where.push('o.customer_id = ?'); args.push(params.customerId); }
  if (params.country) { where.push('c.country = ?'); args.push(params.country); }
  if (params.currency) { where.push('o.currency = ?'); args.push(params.currency); }
  if (params.status) { where.push('o.status = ?'); args.push(params.status); }
  if (params.productId) {
    where.push('EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_id = ?)');
    args.push(params.productId);
  }

  const byCurrency = db.prepare(`
    SELECT o.currency, COUNT(*) as order_count, SUM(o.total_cents) as total_cents,
      CAST(SUM(o.total_cents) AS REAL) / COUNT(*) as avg_order_value_cents
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE ${where.join(' AND ')}
    GROUP BY o.currency
  `).all(...args);

  const byMonth = db.prepare(`
    SELECT strftime('%Y-%m', o.order_date) as month, o.currency, COUNT(*) as order_count, SUM(o.total_cents) as total_cents
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE ${where.join(' AND ')}
    GROUP BY month, o.currency ORDER BY month
  `).all(...args);

  const byCustomer = db.prepare(`
    SELECT c.id as customer_id, c.company_name, o.currency, COUNT(*) as order_count, SUM(o.total_cents) as total_cents
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE ${where.join(' AND ')}
    GROUP BY c.id, o.currency ORDER BY total_cents DESC
  `).all(...args);

  const byProduct = db.prepare(`
    SELECT oi.product_id, COALESCE(p.product_name, oi.description) as product_name, o.currency,
      SUM(oi.quantity) as quantity, SUM(oi.line_total_cents) as total_cents
    FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN customers c ON c.id = o.customer_id
    LEFT JOIN products p ON p.id = oi.product_id
    WHERE ${where.join(' AND ')}
    GROUP BY oi.product_id, o.currency ORDER BY total_cents DESC
  `).all(...args);

  const byCountry = db.prepare(`
    SELECT c.country, o.currency, COUNT(*) as order_count, SUM(o.total_cents) as total_cents
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE ${where.join(' AND ')}
    GROUP BY c.country, o.currency ORDER BY total_cents DESC
  `).all(...args);

  return { by_currency: byCurrency, by_month: byMonth, by_customer: byCustomer, by_product: byProduct, by_country: byCountry };
}

// --- 3. Customer Sales Report ---

/**
 * DATE-FILTER CONSISTENCY (spec section 24): "Total" is scoped to orders
 * placed within the filtered date range (order_date). "Paid" and
 * "Outstanding" are now scoped to payment allocations tied specifically to
 * THOSE SAME filtered orders — not all-time payments against the customer.
 * This was a real bug: the previous version summed every payment
 * allocation the customer ever had, regardless of which order (or which
 * period) it was allocated to, producing a mismatched "period sales vs
 * all-time paid" figure. Payment ALLOCATIONS don't carry their own date —
 * payments do (payment_date) — but each allocation is tied to a specific
 * order, so "which order was this allocated to" is the correct existing
 * source of truth for scoping by period here, not payment_date.
 */
export function getCustomerSalesReport(params: DateFilterInput & { sortBy?: string; customerId?: number } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const dateConditions: string[] = [];
  const dateArgs: any[] = [];
  if (from) { dateConditions.push('order_date >= ?'); dateArgs.push(from); }
  if (to) { dateConditions.push('order_date <= ?'); dateArgs.push(to); }
  if (params.customerId) { dateConditions.push('customer_id = ?'); dateArgs.push(params.customerId); }
  const dateWhere = dateConditions.length ? 'AND ' + dateConditions.join(' AND ') : '';

  const rows = db.prepare(`
    WITH filtered_orders AS (
      SELECT * FROM orders WHERE status != 'cancelled' ${dateWhere}
    )
    SELECT c.id as customer_id, c.company_name, c.country, c.currency,
      COUNT(DISTINCT fo.id) as order_count,
      COALESCE(SUM(fo.total_cents), 0) as total_cents,
      COALESCE((
        SELECT SUM(pa.amount_cents) FROM payment_allocations pa
        WHERE pa.order_id IN (SELECT id FROM filtered_orders WHERE customer_id = c.id)
      ), 0) as paid_cents,
      (SELECT MAX(order_date) FROM orders WHERE customer_id = c.id) as last_order_date
    FROM customers c
    LEFT JOIN filtered_orders fo ON fo.customer_id = c.id
    GROUP BY c.id
    HAVING order_count > 0
  `).all(...dateArgs) as any[];

  const withOutstanding = rows.map((r) => ({ ...r, outstanding_cents: r.total_cents - r.paid_cents }));
  const sortBy = params.sortBy ?? 'sales';
  withOutstanding.sort((a, b) => {
    if (sortBy === 'outstanding') return b.outstanding_cents - a.outstanding_cents;
    if (sortBy === 'orders') return b.order_count - a.order_count;
    if (sortBy === 'recent') return (b.last_order_date ?? '').localeCompare(a.last_order_date ?? '');
    return b.total_cents - a.total_cents;
  });
  return withOutstanding;
}

// --- 4. Product Sales Report ---

export function getProductSalesReport(params: DateFilterInput & { customerId?: number; country?: string } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [nonCancelledOrderFilter()];
  const args: any[] = [];
  if (from) { where.push('o.order_date >= ?'); args.push(from); }
  if (to) { where.push('o.order_date <= ?'); args.push(to); }
  if (params.customerId) { where.push('o.customer_id = ?'); args.push(params.customerId); }
  if (params.country) { where.push('c.country = ?'); args.push(params.country); }

  return db.prepare(`
    SELECT oi.product_id, COALESCE(p.product_name, oi.description) as product_name, p.sku, o.currency,
      SUM(oi.quantity) as quantity_sold, SUM(oi.line_total_cents) as sales_cents,
      COUNT(DISTINCT o.id) as order_count,
      CAST(SUM(oi.line_total_cents) AS REAL) / SUM(oi.quantity) as avg_price_cents
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    JOIN customers c ON c.id = o.customer_id
    LEFT JOIN products p ON p.id = oi.product_id
    WHERE ${where.join(' AND ')}
    GROUP BY oi.product_id, o.currency
    ORDER BY sales_cents DESC
  `).all(...args);
}

// --- 5. Country Export Report ---

/**
 * DATE-FILTER CONSISTENCY: order_count/export_value_cents are scoped to
 * order_date within the filter. shipment_count is now scoped to
 * shipment_date within the SAME range — previously it silently counted
 * every shipment to that country ever, regardless of the selected period.
 */
export function getCountryReport(params: DateFilterInput = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [nonCancelledOrderFilter()];
  const args: any[] = [];
  if (from) { where.push('o.order_date >= ?'); args.push(from); }
  if (to) { where.push('o.order_date <= ?'); args.push(to); }

  const shipmentDateWhere: string[] = [];
  const shipmentDateArgs: any[] = [];
  if (from) { shipmentDateWhere.push('shipment_date >= ?'); shipmentDateArgs.push(from); }
  if (to) { shipmentDateWhere.push('shipment_date <= ?'); shipmentDateArgs.push(to); }
  const shipmentDateSql = shipmentDateWhere.length ? 'AND ' + shipmentDateWhere.join(' AND ') : '';

  return db.prepare(`
    SELECT c.country, o.currency,
      COUNT(DISTINCT c.id) as customer_count, COUNT(DISTINCT o.id) as order_count,
      SUM(o.total_cents) as export_value_cents,
      COALESCE((SELECT COUNT(*) FROM shipments s WHERE s.destination_country = c.country ${shipmentDateSql}), 0) as shipment_count
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE ${where.join(' AND ')}
    GROUP BY c.country, o.currency
    ORDER BY export_value_cents DESC
  `).all(...shipmentDateArgs, ...args);
}

// --- 6. Orders Report ---

export function getOrdersReport(params: DateFilterInput & { customerId?: number; status?: string; country?: string } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [];
  const args: any[] = [];
  if (from) { where.push('o.order_date >= ?'); args.push(from); }
  if (to) { where.push('o.order_date <= ?'); args.push(to); }
  if (params.customerId) { where.push('o.customer_id = ?'); args.push(params.customerId); }
  if (params.status) { where.push('o.status = ?'); args.push(params.status); }
  if (params.country) { where.push('c.country = ?'); args.push(params.country); }

  const rows = db.prepare(`
    SELECT o.id, o.order_number, o.order_date, o.currency, o.total_cents, o.status, c.company_name as customer_name, c.country,
      COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE order_id = o.id), 0) as paid_cents,
      (SELECT po.status FROM production_orders po WHERE po.order_id = o.id) as production_status,
      COALESCE((SELECT SUM(si.quantity) FROM shipment_items si JOIN shipments s ON s.id = si.shipment_id
        WHERE si.order_item_id IN (SELECT id FROM order_items WHERE order_id = o.id) AND s.status IN ('in_transit','arrived','delivered')), 0) as shipped_quantity,
      (SELECT SUM(quantity) FROM order_items WHERE order_id = o.id) as ordered_quantity
    FROM orders o JOIN customers c ON c.id = o.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY o.order_date DESC
  `).all(...args) as any[];

  return rows.map((r) => ({
    ...r,
    outstanding_cents: r.total_cents - r.paid_cents,
    shipment_status: r.ordered_quantity > 0 && r.shipped_quantity >= r.ordered_quantity ? 'fully_shipped'
      : r.shipped_quantity > 0 ? 'partially_shipped' : 'not_shipped',
  }));
}

// --- 7. Production Report + Efficiency ---

/**
 * DATE SOURCE: filtered by production_orders.created_at (when production
 * tracking started for that order) — not individual completion event
 * dates, since a production order can span many partial completions over
 * time and "which period was this production order for" is the more
 * useful business question. Documented here per spec section 4 since the
 * choice isn't self-evident from the field name alone.
 */
export function getProductionReport(params: DateFilterInput & { customerId?: number; productId?: number; status?: string } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [];
  const args: any[] = [];
  if (from) { where.push('po.created_at >= ?'); args.push(from); }
  if (to) { where.push('po.created_at <= ?'); args.push(to + ' 23:59:59'); }
  if (params.customerId) { where.push('o.customer_id = ?'); args.push(params.customerId); }
  if (params.productId) { where.push('pi.product_id = ?'); args.push(params.productId); }
  if (params.status) { where.push('pi.status = ?'); args.push(params.status); }

  const rows = db.prepare(`
    SELECT pi.id, p.product_name, p.sku, o.order_number, c.company_name as customer_name,
      pi.production_quantity as planned_quantity, (pi.completed_quantity + pi.rejected_quantity) as produced_quantity,
      pi.completed_quantity as accepted_quantity, pi.rejected_quantity, pi.status,
      MAX(0, pi.production_quantity - pi.completed_quantity - pi.rejected_quantity) as remaining_quantity
    FROM production_items pi
    JOIN production_orders po ON po.id = pi.production_order_id
    JOIN orders o ON o.id = po.order_id
    JOIN customers c ON c.id = o.customer_id
    LEFT JOIN products p ON p.id = pi.product_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY po.created_at DESC
  `).all(...args) as any[];

  const totals = rows.reduce((acc, r) => ({
    total_planned: acc.total_planned + r.planned_quantity,
    total_produced: acc.total_produced + r.produced_quantity,
    total_accepted: acc.total_accepted + r.accepted_quantity,
    total_rejected: acc.total_rejected + r.rejected_quantity,
    total_remaining: acc.total_remaining + r.remaining_quantity,
  }), { total_planned: 0, total_produced: 0, total_accepted: 0, total_rejected: 0, total_remaining: 0 });

  // Acceptance/Rejection rate — guarded against divide-by-zero (spec section 10).
  const acceptance_rate = totals.total_produced > 0 ? (totals.total_accepted / totals.total_produced) * 100 : 0;
  const rejection_rate = totals.total_produced > 0 ? (totals.total_rejected / totals.total_produced) * 100 : 0;

  return { items: rows, ...totals, acceptance_rate, rejection_rate };
}

// --- 8. Inventory Report + Movement Report ---

/**
 * DATE SOURCE: none — this is a live "as of now" snapshot (current_stock,
 * and cumulative produced/shipped/returned/adjusted totals), matching the
 * existing inventory ledger's own nature as a running balance rather than
 * a period transaction log. It intentionally ignores the dashboard's date
 * filter; the Inventory MOVEMENT report below is the date-filterable view
 * of individual ledger entries.
 */
export function getInventoryValueReport() {
  const db = getDb();
  const rows = db.prepare(`
    SELECT p.id, p.sku, p.product_name, p.currency, p.current_stock, p.minimum_stock, p.cost_price_cents,
      (p.current_stock * p.cost_price_cents) as stock_value_cents,
      COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id = p.id AND movement_type IN ('production_in','purchase','stock_in')), 0) as units_produced,
      COALESCE((SELECT SUM(-quantity) FROM inventory_movements WHERE product_id = p.id AND movement_type = 'shipment_out'), 0) as units_shipped,
      COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id = p.id AND movement_type = 'return_in'), 0) as units_returned,
      COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id = p.id AND movement_type IN ('adjustment_in','adjustment_out')), 0) as net_adjustments
    FROM products p WHERE p.is_archived = 0
    ORDER BY p.product_name
  `).all() as any[];

  return rows.map((r) => ({
    ...r,
    stock_status: r.current_stock <= 0 ? 'out_of_stock' : r.current_stock <= r.minimum_stock ? 'low_stock' : 'in_stock',
  }));
}

export function getInventoryMovementReport(params: DateFilterInput & { productId?: number; movementType?: string } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [];
  const args: any[] = [];
  if (from) { where.push('im.movement_date >= ?'); args.push(from); }
  if (to) { where.push('im.movement_date <= ?'); args.push(to); }
  if (params.productId) { where.push('im.product_id = ?'); args.push(params.productId); }
  if (params.movementType) { where.push('im.movement_type = ?'); args.push(params.movementType); }

  return db.prepare(`
    SELECT im.*, p.product_name, p.sku, u.full_name as user_name
    FROM inventory_movements im
    JOIN products p ON p.id = im.product_id
    LEFT JOIN users u ON u.id = im.created_by
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY im.movement_date DESC, im.id DESC
  `).all(...args);
}

// --- 9. Shipment Report ---

export function getShipmentReport(params: DateFilterInput & { customerId?: number; status?: string } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [];
  const args: any[] = [];
  if (from) { where.push('s.shipment_date >= ?'); args.push(from); }
  if (to) { where.push('s.shipment_date <= ?'); args.push(to); }
  if (params.customerId) { where.push('s.customer_id = ?'); args.push(params.customerId); }
  if (params.status) { where.push('s.status = ?'); args.push(params.status); }

  const rows = db.prepare(`
    SELECT s.id, s.shipment_number, s.shipment_date, s.destination_country, s.status, s.tracking_number,
      c.company_name as customer_name,
      (SELECT GROUP_CONCAT(DISTINCT o.order_number) FROM shipment_items si JOIN order_items oi ON oi.id = si.order_item_id JOIN orders o ON o.id = oi.order_id WHERE si.shipment_id = s.id) as order_numbers,
      COALESCE((SELECT SUM(si.quantity) FROM shipment_items si WHERE si.shipment_id = s.id), 0) as total_quantity,
      COALESCE((SELECT SUM(si.quantity * oi.unit_price_cents) FROM shipment_items si JOIN order_items oi ON oi.id = si.order_item_id WHERE si.shipment_id = s.id), 0) as value_cents,
      (SELECT oi2.currency FROM order_items oit JOIN orders oi2 ON oi2.id = oit.order_id JOIN shipment_items si2 ON si2.order_item_id = oit.id WHERE si2.shipment_id = s.id LIMIT 1) as currency
    FROM shipments s JOIN customers c ON c.id = s.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY s.created_at DESC
  `).all(...args) as any[];

  const summary = {
    total: rows.length,
    pending: rows.filter((r) => ['draft', 'ready', 'booked'].includes(r.status)).length,
    dispatched: rows.filter((r) => r.status === 'in_transit').length,
    in_transit: rows.filter((r) => r.status === 'in_transit').length,
    delivered: rows.filter((r) => r.status === 'delivered').length,
  };
  return { items: rows, summary };
}

// --- 10. Payments & Receivables Report ---

/**
 * The main "payments" list is scoped to payment_date within the filter
 * (its natural date source). "customer_summary" previously ran its own
 * unfiltered, un-scoped copy of the customer totals/paid/outstanding
 * calculation — the exact same class of bug as getCustomerSalesReport's
 * original defect, duplicated in a second place. Fixed by reusing the
 * now-corrected getCustomerSalesReport() (order-date scoped, paid_cents
 * tied to the same filtered orders) instead of maintaining a second,
 * parallel implementation that could drift out of sync.
 */
export function getPaymentsReport(params: DateFilterInput & { customerId?: number } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = [`p.direction = 'incoming'`];
  const args: any[] = [];
  if (from) { where.push('p.payment_date >= ?'); args.push(from); }
  if (to) { where.push('p.payment_date <= ?'); args.push(to); }
  if (params.customerId) { where.push('p.customer_id = ?'); args.push(params.customerId); }

  const payments = db.prepare(`
    SELECT p.id, p.payment_number, p.payment_date, p.amount_cents, p.currency, p.payment_method, p.reference,
      c.company_name as customer_name,
      COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE payment_id = p.id), 0) as allocated_cents
    FROM payments p LEFT JOIN customers c ON c.id = p.customer_id
    WHERE ${where.join(' AND ')}
    ORDER BY p.payment_date DESC
  `).all(...args);

  const customerSummary = getCustomerSalesReport(params);

  return { payments, customer_summary: customerSummary };
}

// --- 11. Expense Report ---

export function getExpenseReport(params: DateFilterInput & { category?: string } = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);
  const where: string[] = ['is_archived = 0'];
  const args: any[] = [];
  if (from) { where.push('expense_date >= ?'); args.push(from); }
  if (to) { where.push('expense_date <= ?'); args.push(to); }
  if (params.category) { where.push('category = ?'); args.push(params.category); }

  const total = db.prepare(`SELECT COALESCE(SUM(converted_amount_cents),0) as c FROM expenses WHERE ${where.join(' AND ')}`).get(...args) as any;
  const byCategory = db.prepare(`SELECT category, COALESCE(SUM(converted_amount_cents),0) as total_cents, COUNT(*) as count FROM expenses WHERE ${where.join(' AND ')} GROUP BY category ORDER BY total_cents DESC`).all(...args);
  const byMonth = db.prepare(`SELECT strftime('%Y-%m', expense_date) as month, COALESCE(SUM(converted_amount_cents),0) as total_cents FROM expenses WHERE ${where.join(' AND ')} GROUP BY month ORDER BY month`).all(...args);
  const byPaymentMethod = db.prepare(`SELECT COALESCE(payment_method,'Unspecified') as payment_method, COALESCE(SUM(converted_amount_cents),0) as total_cents FROM expenses WHERE ${where.join(' AND ')} GROUP BY payment_method`).all(...args);

  return { total_pkr_cents: total.c, by_category: byCategory, by_month: byMonth, by_payment_method: byPaymentMethod };
}

// --- 12. Profit Report ---

/**
 * "Estimated Profit" — spec section 17 requires this label and an
 * explanation whenever the cost basis is incomplete. Gross profit
 * (revenue minus order costing) comes from the existing, reliable
 * order/order_costs architecture, per currency. Operating expenses are
 * converted to PKR using the existing Phase 4 architecture but aren't
 * allocated per-order, so they're shown as one company-wide PKR total for
 * the period rather than folded into a single-currency "Net Profit" figure.
 */
export function getProfitReport(params: DateFilterInput = {}) {
  const db = getDb();
  const { from, to } = resolveDateRange(params);

  const odWhere: string[] = [nonCancelledOrderFilter()];
  const odArgs: any[] = [];
  if (from) { odWhere.push('o.order_date >= ?'); odArgs.push(from); }
  if (to) { odWhere.push('o.order_date <= ?'); odArgs.push(to); }

  const currencies = (db.prepare(`SELECT DISTINCT o.currency FROM orders o WHERE ${odWhere.join(' AND ')}`).all(...odArgs) as any[]).map((r) => r.currency);

  const revenueCostByCurrency = currencies.map((currency) => {
    const revRow = db.prepare(`SELECT COALESCE(SUM(o.total_cents),0) as revenue FROM orders o WHERE o.currency = ? AND ${odWhere.join(' AND ')}`)
      .get(currency, ...odArgs) as any;
    const costRow = db.prepare(`
      SELECT COALESCE(SUM(oc.converted_amount_cents),0) as cogs
      FROM order_costs oc JOIN orders o ON o.id = oc.order_id
      WHERE o.currency = ? AND ${odWhere.join(' AND ')}
    `).get(currency, ...odArgs) as any;
    return { currency, revenue_cents: revRow.revenue, cogs_cents: costRow.cogs, gross_profit_cents: revRow.revenue - costRow.cogs };
  });

  const edWhere: string[] = ['is_archived = 0'];
  const edArgs: any[] = [];
  if (from) { edWhere.push('expense_date >= ?'); edArgs.push(from); }
  if (to) { edWhere.push('expense_date <= ?'); edArgs.push(to); }
  const expensesPkr = db.prepare(`SELECT COALESCE(SUM(converted_amount_cents),0) as c FROM expenses WHERE ${edWhere.join(' AND ')}`).get(...edArgs) as any;

  return {
    label: 'Estimated Gross Profit',
    basis: 'Gross profit = order revenue minus order costing (per currency, from the existing Order Costing records). Operating expenses are converted to PKR using the historical rate stored at entry (existing Phase 4 architecture) and are not allocated per-order, so no single-currency "Net Profit" figure is shown — only company-wide gross profit per currency and total PKR-converted operating expenses for the period.',
    gross_profit_by_currency: revenueCostByCurrency,
    operating_expenses_pkr_cents: expensesPkr.c,
  };
}

// --- 13. Monthly Performance ---

export function getMonthlyPerformance(year?: number) {
  const db = getDb();
  const y = year ?? new Date().getFullYear();
  const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);

  const salesByMonthCurrency = db.prepare(`
    SELECT strftime('%Y-%m', order_date) as month, currency, COALESCE(SUM(total_cents),0) as total_cents, COUNT(*) as order_count
    FROM orders WHERE strftime('%Y', order_date) = ? AND status != 'cancelled'
    GROUP BY month, currency
  `).all(String(y));

  const paymentsByMonth = db.prepare(`
    SELECT strftime('%Y-%m', payment_date) as month, COALESCE(SUM(converted_amount_cents),0) as total_cents
    FROM payments WHERE strftime('%Y', payment_date) = ? AND direction = 'incoming'
    GROUP BY month
  `).all(String(y));

  const expensesByMonth = db.prepare(`
    SELECT strftime('%Y-%m', expense_date) as month, COALESCE(SUM(converted_amount_cents),0) as total_cents
    FROM expenses WHERE strftime('%Y', expense_date) = ? AND is_archived = 0
    GROUP BY month
  `).all(String(y));

  const shipmentsByMonth = db.prepare(`
    SELECT strftime('%Y-%m', shipment_date) as month, COUNT(*) as count
    FROM shipments WHERE strftime('%Y', shipment_date) = ?
    GROUP BY month
  `).all(String(y));

  return { year: y, months, sales_by_month_currency: salesByMonthCurrency, payments_by_month: paymentsByMonth, expenses_by_month: expensesByMonth, shipments_by_month: shipmentsByMonth };
}

// --- 14. Top Customers / Top Products ---

export function getTopCustomers(params: DateFilterInput & { metric?: 'sales' | 'orders' | 'outstanding'; limit?: number } = {}) {
  const rows = getCustomerSalesReport({ ...params, sortBy: params.metric === 'orders' ? 'orders' : params.metric === 'outstanding' ? 'outstanding' : 'sales' });
  return rows.slice(0, params.limit ?? 5);
}

export function getTopProducts(params: DateFilterInput & { metric?: 'quantity' | 'sales'; limit?: number } = {}) {
  const rows = getProductSalesReport(params) as any[];
  const sorted = [...rows].sort((a, b) => params.metric === 'quantity' ? b.quantity_sold - a.quantity_sold : b.sales_cents - a.sales_cents);
  return sorted.slice(0, params.limit ?? 5);
}
