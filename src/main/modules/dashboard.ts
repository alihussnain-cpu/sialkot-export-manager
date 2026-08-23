import { getDb } from '../../database/db';

const TOTAL_COST_SQL = `COALESCE((SELECT SUM(amount_cents) FROM order_costs WHERE order_id = o.id), 0)`;
const IS_OVERDUE_SQL = `CASE WHEN o.delivery_date IS NOT NULL AND o.delivery_date < date('now') AND o.status NOT IN ('completed','cancelled','shipped') THEN 1 ELSE 0 END`;

export function getDashboardSummary() {
  const db = getDb();
  const customers = db.prepare(`SELECT COUNT(*) as c FROM customers WHERE is_archived = 0`).get() as any;
  const suppliers = db.prepare(`SELECT COUNT(*) as c FROM suppliers WHERE is_archived = 0`).get() as any;
  const products = db.prepare(`SELECT COUNT(*) as c FROM products WHERE is_archived = 0`).get() as any;
  const lowStock = db.prepare(
    `SELECT COUNT(*) as c FROM products WHERE is_archived = 0 AND current_stock > 0 AND current_stock <= minimum_stock`
  ).get() as any;
  const outOfStock = db.prepare(
    `SELECT COUNT(*) as c FROM products WHERE is_archived = 0 AND current_stock <= 0`
  ).get() as any;

  const totalOrders = db.prepare(`SELECT COUNT(*) as c FROM orders`).get() as any;
  const activeOrders = db.prepare(`SELECT COUNT(*) as c FROM orders WHERE status NOT IN ('completed','cancelled')`).get() as any;
  const productionOrders = db.prepare(
    `SELECT COUNT(*) as c FROM orders WHERE status IN ('confirmed','production','qc','packed','ready_to_ship')`
  ).get() as any;
  const completedOrders = db.prepare(`SELECT COUNT(*) as c FROM orders WHERE status = 'completed'`).get() as any;
  const overdueOrders = db.prepare(
    `SELECT COUNT(*) as c FROM orders o WHERE (${IS_OVERDUE_SQL}) = 1`
  ).get() as any;

  // CURRENCY SAFETY: orders carry their own currency with no stored
  // PKR-equivalent (unlike payments/expenses below, which already have a
  // converted_amount_cents from the Phase 4 currency architecture). Sales
  // and profit are therefore ALWAYS returned as one row per currency —
  // never summed together — so a USD order and a EUR order can never
  // combine into one misleading number.
  const salesTodayByCurrency = db.prepare(
    `SELECT currency, COALESCE(SUM(total_cents),0) as amount_cents FROM orders
     WHERE order_date = date('now') AND status != 'cancelled' GROUP BY currency`
  ).all();
  const salesThisMonthByCurrency = db.prepare(
    `SELECT currency, COALESCE(SUM(total_cents),0) as amount_cents FROM orders
     WHERE strftime('%Y-%m', order_date) = strftime('%Y-%m','now') AND status != 'cancelled' GROUP BY currency`
  ).all();
  const salesThisYearByCurrency = db.prepare(
    `SELECT currency, COALESCE(SUM(total_cents),0) as amount_cents FROM orders
     WHERE strftime('%Y', order_date) = strftime('%Y','now') AND status != 'cancelled' GROUP BY currency`
  ).all();

  const monthProfitByCurrency = db.prepare(`
    SELECT o.currency, COALESCE(SUM(o.total_cents),0) as revenue, COALESCE(SUM(${TOTAL_COST_SQL}),0) as cost
    FROM orders o
    WHERE strftime('%Y-%m', o.order_date) = strftime('%Y-%m','now') AND o.status != 'cancelled'
    GROUP BY o.currency
  `).all() as any[];
  const estimatedProfitThisMonthByCurrency = monthProfitByCurrency.map((r) => ({
    currency: r.currency, amount_cents: r.revenue - r.cost,
  }));

  // --- Phase 4: Finance ---
  const expensesThisMonth = db.prepare(`
    SELECT COALESCE(SUM(converted_amount_cents),0) as c FROM expenses
    WHERE is_archived = 0 AND strftime('%Y-%m', expense_date) = strftime('%Y-%m','now')
  `).get() as any;

  const paymentsReceived = db.prepare(`
    SELECT COALESCE(SUM(converted_amount_cents),0) as c FROM payments
    WHERE direction = 'incoming' AND strftime('%Y-%m', payment_date) = strftime('%Y-%m','now')
  `).get() as any;
  const paymentsMade = db.prepare(`
    SELECT COALESCE(SUM(converted_amount_cents),0) as c FROM payments
    WHERE direction = 'outgoing' AND strftime('%Y-%m', payment_date) = strftime('%Y-%m','now')
  `).get() as any;

  // Receivables are also order-based (no PKR conversion stored on orders),
  // so they're grouped per currency too — the same reasoning as sales above.
  const receivableOrders = db.prepare(`
    SELECT o.currency, o.total_cents, o.delivery_date,
      COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE order_id = o.id), 0) as paid_cents
    FROM orders o WHERE o.status != 'cancelled'
  `).all() as any[];
  const receivablesByCurrency = new Map<string, { total_cents: number; overdue_cents: number }>();
  const todayStr = new Date().toISOString().slice(0, 10);
  for (const o of receivableOrders) {
    const outstanding = o.total_cents - o.paid_cents;
    if (outstanding <= 0) continue;
    const entry = receivablesByCurrency.get(o.currency) ?? { total_cents: 0, overdue_cents: 0 };
    entry.total_cents += outstanding;
    if (o.delivery_date && o.delivery_date < todayStr) entry.overdue_cents += outstanding;
    receivablesByCurrency.set(o.currency, entry);
  }

  // Payables are grouped per currency the same way, for the same reason —
  // expenses carry a converted_amount_cents (PKR) but the payable/paid
  // matching here is against the expense's own original-currency
  // amount_cents, so mixing currencies at this stage would be unsafe.
  const payableExpenses = db.prepare(`
    SELECT e.currency, e.amount_cents, e.due_date,
      COALESCE((SELECT SUM(amount_cents) FROM payment_allocations WHERE expense_id = e.id), 0) as paid_cents
    FROM expenses e WHERE e.is_archived = 0 AND e.supplier_id IS NOT NULL
  `).all() as any[];
  const payablesByCurrency = new Map<string, { total_cents: number; overdue_cents: number }>();
  for (const e of payableExpenses) {
    const outstanding = e.amount_cents - e.paid_cents;
    if (outstanding <= 0) continue;
    const entry = payablesByCurrency.get(e.currency) ?? { total_cents: 0, overdue_cents: 0 };
    entry.total_cents += outstanding;
    if (e.due_date && e.due_date < todayStr) entry.overdue_cents += outstanding;
    payablesByCurrency.set(e.currency, entry);
  }

  const recentOrders = db.prepare(`
    SELECT o.order_number, o.order_date, o.status, o.total_cents, o.currency, c.company_name as customer_name
    FROM orders o JOIN customers c ON c.id = o.customer_id
    ORDER BY o.created_at DESC LIMIT 5
  `).all();

  // Grouped by (customer, currency) — not just customer — so a customer
  // who has ordered in more than one currency never gets their totals
  // silently combined into one number.
  const topCustomers = db.prepare(`
    SELECT c.company_name, o.currency, SUM(o.total_cents) as total_sales_cents, COUNT(o.id) as order_count
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE o.status != 'cancelled'
    GROUP BY c.id, o.currency ORDER BY total_sales_cents DESC LIMIT 5
  `).all();

  // --- Phase 5: Production & Shipments ---
  const ordersInProduction = db.prepare(
    `SELECT COUNT(*) as c FROM production_orders WHERE status IN ('planned','in_production','partially_completed')`
  ).get() as any;
  const productionDueSoon = db.prepare(
    `SELECT COUNT(*) as c FROM production_orders WHERE status NOT IN ('completed','cancelled')
     AND expected_completion_date BETWEEN date('now') AND date('now','+7 days')`
  ).get() as any;
  const productionDelayed = db.prepare(
    `SELECT COUNT(*) as c FROM production_orders WHERE status NOT IN ('completed','cancelled')
     AND expected_completion_date IS NOT NULL AND expected_completion_date < date('now')`
  ).get() as any;
  const productionCompletedThisMonth = db.prepare(
    `SELECT COUNT(*) as c FROM production_orders WHERE status = 'completed'
     AND strftime('%Y-%m', actual_completion_date) = strftime('%Y-%m','now')`
  ).get() as any;

  const shipmentsReadyToShip = db.prepare(
    `SELECT COUNT(*) as c FROM shipments WHERE status IN ('draft','ready','booked')`
  ).get() as any;
  const shipmentsInTransit = db.prepare(`SELECT COUNT(*) as c FROM shipments WHERE status = 'in_transit'`).get() as any;
  const shipmentsDelivered = db.prepare(`SELECT COUNT(*) as c FROM shipments WHERE status = 'delivered'`).get() as any;
  const shipmentsThisMonth = db.prepare(
    `SELECT COUNT(*) as c FROM shipments WHERE strftime('%Y-%m', shipment_date) = strftime('%Y-%m','now')`
  ).get() as any;

  const approachingDelivery = db.prepare(`
    SELECT o.order_number, o.delivery_date, o.status, o.total_cents, o.currency, c.company_name as customer_name
    FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE o.delivery_date IS NOT NULL
      AND o.delivery_date BETWEEN date('now') AND date('now', '+7 days')
      AND o.status NOT IN ('completed','cancelled','shipped')
    ORDER BY o.delivery_date ASC LIMIT 5
  `).all();

  return {
    total_customers: customers.c,
    total_suppliers: suppliers.c,
    total_products: products.c,
    low_stock_items: lowStock.c,
    out_of_stock_items: outOfStock.c,
    total_orders: totalOrders.c,
    active_orders: activeOrders.c,
    pending_orders: activeOrders.c, // kept for backward compatibility with earlier phase's field name
    production_orders: productionOrders.c,
    completed_orders: completedOrders.c,
    overdue_orders: overdueOrders.c,
    sales_today_by_currency: salesTodayByCurrency,
    sales_this_month_by_currency: salesThisMonthByCurrency,
    sales_this_year_by_currency: salesThisYearByCurrency,
    estimated_profit_this_month_by_currency: estimatedProfitThisMonthByCurrency,
    expenses_this_month_cents: expensesThisMonth.c,
    payments_received_this_month_cents: paymentsReceived.c,
    payments_made_this_month_cents: paymentsMade.c,
    receivables_by_currency: Array.from(receivablesByCurrency.entries()).map(([currency, v]) => ({ currency, ...v })),
    payables_by_currency: Array.from(payablesByCurrency.entries()).map(([currency, v]) => ({ currency, ...v })),
    recent_orders: recentOrders,
    top_customers: topCustomers,
    approaching_delivery: approachingDelivery,
    orders_in_production: ordersInProduction.c,
    production_due_soon: productionDueSoon.c,
    production_delayed: productionDelayed.c,
    production_completed_this_month: productionCompletedThisMonth.c,
    shipments_ready_to_ship: shipmentsReadyToShip.c,
    shipments_in_transit: shipmentsInTransit.c,
    shipments_delivered: shipmentsDelivered.c,
    shipments_this_month: shipmentsThisMonth.c,
  };
}

