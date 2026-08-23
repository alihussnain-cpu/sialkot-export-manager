import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';
import { SHIPMENT_STATUSES, DISPATCHED_SHIPMENT_STATUSES } from '../../shared/production-constants';

export interface ShipmentItemInput {
  order_item_id: number;
  quantity: number;
  unit?: string;
  notes?: string;
}

export interface ShipmentInput {
  customer_id: number;
  shipment_date?: string;
  expected_arrival_date?: string;
  shipping_method?: string;
  carrier?: string;
  tracking_number?: string;
  container_number?: string;
  bill_of_lading?: string;
  air_waybill?: string;
  commercial_reference?: string;
  packing_list_reference?: string;
  purchase_order_reference?: string;
  port_of_loading?: string;
  port_of_discharge?: string;
  destination_country?: string;
  notes?: string;
  items: ShipmentItemInput[];
}

function nextShipmentNumber(): string {
  const db = getDb();
  return nextSequenceNumber(db, 'shipments', 'shipment_number', 'SHIP-');
}

/**
 * Reserved-so-far for an order item = sum of quantities across every
 * non-cancelled shipment that references it (draft included — a draft
 * shipment still represents a planning commitment, so two drafts can't
 * both claim more than what was ordered). Used only for the
 * over-booking guard at shipment create/edit time.
 */
function reservedQuantityForOrderItem(db: any, orderItemId: number, excludeShipmentId?: number): number {
  const row = db.prepare(`
    SELECT COALESCE(SUM(si.quantity),0) as c
    FROM shipment_items si
    JOIN shipments s ON s.id = si.shipment_id
    WHERE si.order_item_id = ? AND s.status != 'cancelled' ${excludeShipmentId ? 'AND s.id != ?' : ''}
  `).get(...(excludeShipmentId ? [orderItemId, excludeShipmentId] : [orderItemId])) as any;
  return row.c;
}

function validateItems(db: any, items: ShipmentItemInput[], excludeShipmentId?: number) {
  if (!items || items.length === 0) throw new Error('A shipment needs at least one item.');
  for (const [i, item] of items.entries()) {
    if (!item.order_item_id) throw new Error(`Item ${i + 1}: an order item is required.`);
    if (!item.quantity || item.quantity <= 0) throw new Error(`Item ${i + 1}: quantity must be greater than zero.`);
    const orderItem = db.prepare('SELECT * FROM order_items WHERE id = ?').get(item.order_item_id) as any;
    if (!orderItem) throw new Error(`Item ${i + 1}: order item not found.`);
    const alreadyReserved = reservedQuantityForOrderItem(db, item.order_item_id, excludeShipmentId);

    // Production-aware cap: if this order has formal production tracking,
    // never allow shipping more than has actually been accepted as
    // finished goods for this line item — you can't ship what hasn't been
    // produced yet, regardless of how much was ordered (spec section 15's
    // "Available to Ship" concept). Orders without production tracking
    // fall back to the simpler ordered-quantity cap so shipping still
    // works for businesses that skip formal production records.
    const productionItem = db.prepare('SELECT * FROM production_items WHERE order_item_id = ?').get(item.order_item_id) as any;
    let remaining: number;
    if (productionItem) {
      const accepted = productionItem.completed_quantity;
      remaining = accepted - alreadyReserved;
      if (item.quantity > remaining + 1e-9) {
        throw new Error(`Item ${i + 1}: only ${Math.max(0, remaining)} unit(s) are available to ship (${accepted} produced, ${alreadyReserved} already reserved by other shipments).`);
      }
    } else {
      remaining = orderItem.quantity - alreadyReserved;
      if (item.quantity > remaining + 1e-9) {
        throw new Error(`Item ${i + 1}: shipment quantity exceeds the remaining order quantity (${Math.max(0, remaining)} of ${orderItem.quantity} remain unshipped).`);
      }
    }
  }
}

export function createShipment(input: ShipmentInput) {
  if (!input.customer_id) throw new Error('Customer is required.');
  const db = getDb();
  validateItems(db, input.items);

  const run = db.transaction(() => {
    const shipmentNumber = nextShipmentNumber();
    const info = db.prepare(`
      INSERT INTO shipments
        (shipment_number, customer_id, shipment_date, expected_arrival_date, shipping_method, carrier,
         tracking_number, container_number, bill_of_lading, air_waybill, commercial_reference,
         packing_list_reference, purchase_order_reference, port_of_loading, port_of_discharge,
         destination_country, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)
    `).run(
      shipmentNumber, input.customer_id, input.shipment_date ?? null, input.expected_arrival_date ?? null,
      input.shipping_method ?? null, input.carrier ?? null, input.tracking_number ?? null,
      input.container_number ?? null, input.bill_of_lading ?? null, input.air_waybill ?? null,
      input.commercial_reference ?? null, input.packing_list_reference ?? null, input.purchase_order_reference ?? null,
      input.port_of_loading ?? null, input.port_of_discharge ?? null, input.destination_country ?? null, input.notes ?? null
    );
    const shipmentId = info.lastInsertRowid as number;
    insertItems(db, shipmentId, input.items);
    recordStatusChange(db, shipmentId, null, 'draft', null);
    return shipmentId;
  });

  return getShipment(run());
}

function insertItems(db: any, shipmentId: number, items: ShipmentItemInput[]) {
  const stmt = db.prepare(`
    INSERT INTO shipment_items (shipment_id, order_item_id, product_id, quantity, unit, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const item of items) {
    const orderItem = db.prepare('SELECT product_id, unit FROM order_items WHERE id = ?').get(item.order_item_id) as any;
    stmt.run(shipmentId, item.order_item_id, orderItem?.product_id ?? null, item.quantity, item.unit ?? orderItem?.unit ?? null, item.notes ?? null);
  }
}

function recordStatusChange(db: any, shipmentId: number, fromStatus: string | null, toStatus: string, changedBy: number | null, notes?: string) {
  db.prepare(`INSERT INTO shipment_status_history (shipment_id, from_status, to_status, changed_by, notes) VALUES (?, ?, ?, ?, ?)`)
    .run(shipmentId, fromStatus, toStatus, changedBy, notes ?? null);
}

export function updateShipment(id: number, input: ShipmentInput) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM shipments WHERE id = ?').get(id) as any;
  if (!existing) throw new Error('Shipment not found.');
  if (DISPATCHED_SHIPMENT_STATUSES.includes(existing.status)) {
    throw new Error('This shipment has already been dispatched and its items can no longer be edited.');
  }
  validateItems(db, input.items, id);

  const run = db.transaction(() => {
    db.prepare(`
      UPDATE shipments SET customer_id=?, shipment_date=?, expected_arrival_date=?, shipping_method=?, carrier=?,
        tracking_number=?, container_number=?, bill_of_lading=?, air_waybill=?, commercial_reference=?,
        packing_list_reference=?, purchase_order_reference=?, port_of_loading=?, port_of_discharge=?,
        destination_country=?, notes=?, updated_at=datetime('now')
      WHERE id = ?
    `).run(
      input.customer_id, input.shipment_date ?? null, input.expected_arrival_date ?? null, input.shipping_method ?? null,
      input.carrier ?? null, input.tracking_number ?? null, input.container_number ?? null, input.bill_of_lading ?? null,
      input.air_waybill ?? null, input.commercial_reference ?? null, input.packing_list_reference ?? null,
      input.purchase_order_reference ?? null, input.port_of_loading ?? null, input.port_of_discharge ?? null,
      input.destination_country ?? null, input.notes ?? null, id
    );
    db.prepare('DELETE FROM shipment_items WHERE shipment_id = ?').run(id);
    insertItems(db, id, input.items);
  });
  run();
  return getShipment(id);
}

export function getShipment(id: number) {
  const db = getDb();
  const shipment = db.prepare(`
    SELECT s.*, c.company_name as customer_name, c.currency as customer_currency
    FROM shipments s JOIN customers c ON c.id = s.customer_id
    WHERE s.id = ?
  `).get(id) as any;
  if (!shipment) throw new Error('Shipment not found.');

  const items = db.prepare(`
    SELECT si.*, p.product_name, p.sku, oi.order_id, o.order_number
    FROM shipment_items si
    LEFT JOIN products p ON p.id = si.product_id
    JOIN order_items oi ON oi.id = si.order_item_id
    JOIN orders o ON o.id = oi.order_id
    WHERE si.shipment_id = ?
    ORDER BY si.id
  `).all(id);

  const orderNumbers = Array.from(new Set((items as any[]).map((i) => i.order_number)));
  const totalUnits = (items as any[]).reduce((s, i) => s + i.quantity, 0);

  const statusHistory = db.prepare(`
    SELECT h.*, u.full_name as changed_by_name FROM shipment_status_history h
    LEFT JOIN users u ON u.id = h.changed_by
    WHERE h.shipment_id = ? ORDER BY h.changed_at ASC, h.id ASC
  `).all(id);

  return {
    ...shipment, items, order_numbers: orderNumbers, total_units: totalUnits,
    total_products: new Set((items as any[]).map((i) => i.product_id)).size,
    total_orders: orderNumbers.length, status_history: statusHistory,
  };
}

export interface ShipmentListParams {
  search?: string;
  status?: string;
  customerId?: number;
  destinationCountry?: string;
  shippingMethod?: string;
  dateFrom?: string;
  dateTo?: string;
}

export function listShipments(params: ShipmentListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.status) { where.push('s.status = ?'); args.push(params.status); }
  if (params.customerId) { where.push('s.customer_id = ?'); args.push(params.customerId); }
  if (params.destinationCountry) { where.push('s.destination_country = ?'); args.push(params.destinationCountry); }
  if (params.shippingMethod) { where.push('s.shipping_method = ?'); args.push(params.shippingMethod); }
  if (params.dateFrom) { where.push('s.shipment_date >= ?'); args.push(params.dateFrom); }
  if (params.dateTo) { where.push('s.shipment_date <= ?'); args.push(params.dateTo); }
  if (params.search) {
    where.push(`(s.shipment_number LIKE ? OR c.company_name LIKE ? OR s.tracking_number LIKE ? OR s.container_number LIKE ? OR EXISTS (
      SELECT 1 FROM shipment_items si JOIN order_items oi ON oi.id = si.order_item_id JOIN orders o ON o.id = oi.order_id
      WHERE si.shipment_id = s.id AND o.order_number LIKE ?
    ))`);
    const like = `%${params.search}%`;
    args.push(like, like, like, like, like);
  }

  return db.prepare(`
    SELECT s.*, c.company_name as customer_name,
      (SELECT COUNT(*) FROM shipment_items si WHERE si.shipment_id = s.id) as item_count,
      COALESCE((SELECT SUM(si.quantity) FROM shipment_items si WHERE si.shipment_id = s.id), 0) as total_units,
      CASE WHEN s.expected_arrival_date IS NOT NULL AND s.expected_arrival_date < date('now')
        AND s.status NOT IN ('delivered','cancelled') THEN 1 ELSE 0 END as arrival_overdue
    FROM shipments s JOIN customers c ON c.id = s.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY s.created_at DESC
  `).all(...args).map((r: any) => ({ ...r, arrival_overdue: !!r.arrival_overdue }));
}

/**
 * Moves a shipment to a new status. Dispatching (transitioning INTO an
 * in-transit-or-later status FROM a not-yet-dispatched one) is the single
 * critical inventory-integration point:
 *  - validates sufficient finished-goods stock for every item first
 *  - creates exactly one SHIPMENT_OUT movement per shipment item, inside
 *    the same transaction as the status change
 *  - the UNIQUE index on (related_shipment_item_id, movement_type) makes a
 *    second dispatch of the same items impossible even under a race —
 *    this function also checks explicitly first, for a clean error message
 *    instead of a raw constraint failure
 * Status changes that don't cross the dispatch boundary (e.g.
 * in_transit -> arrived -> delivered, or draft -> ready -> booked) never
 * touch inventory at all.
 */
export function updateShipmentStatus(id: number, newStatus: string, changedBy?: number | null, notes?: string) {
  if (!SHIPMENT_STATUSES.includes(newStatus as any)) throw new Error('Invalid shipment status.');
  const db = getDb();
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(id) as any;
  if (!shipment) throw new Error('Shipment not found.');

  const wasDispatched = DISPATCHED_SHIPMENT_STATUSES.includes(shipment.status);
  const willBeDispatched = DISPATCHED_SHIPMENT_STATUSES.includes(newStatus);
  const isDispatchTransition = !wasDispatched && willBeDispatched;

  if (isDispatchTransition) {
    const items = db.prepare('SELECT * FROM shipment_items WHERE shipment_id = ?').all(id) as any[];
    if (items.length === 0) throw new Error('Cannot dispatch a shipment with no items.');

    // Explicit pre-check for a clean error (the UNIQUE index is the hard backstop).
    const alreadyDispatched = db.prepare(`
      SELECT COUNT(*) as c FROM inventory_movements
      WHERE movement_type = 'shipment_out' AND related_shipment_item_id IN (${items.map(() => '?').join(',')})
    `).get(...items.map((i) => i.id)) as any;
    if (alreadyDispatched.c > 0) throw new Error('This shipment has already been dispatched.');

    const allowNegative = (db.prepare(`SELECT value FROM settings WHERE key = 'allow_negative_inventory'`).get() as any)?.value === 'true';
    for (const item of items) {
      if (!item.product_id) continue;
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id) as any;
      if (product.current_stock - item.quantity < 0 && !allowNegative) {
        throw new Error(`Insufficient finished inventory for ${product.product_name}: available ${product.current_stock}, shipment needs ${item.quantity}.`);
      }
    }

    const run = db.transaction(() => {
      for (const item of items) {
        if (!item.product_id) continue;
        const product = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id) as any;
        const resultingStock = product.current_stock - item.quantity;
        db.prepare(`
          INSERT INTO inventory_movements (product_id, movement_date, movement_type, quantity, reference, related_shipment_item_id, notes)
          VALUES (?, date('now'), 'shipment_out', ?, ?, ?, ?)
        `).run(item.product_id, -Math.abs(item.quantity), shipment.shipment_number, item.id, notes ?? null);
        db.prepare(`UPDATE products SET current_stock = ?, updated_at = datetime('now') WHERE id = ?`).run(resultingStock, item.product_id);
      }
      db.prepare(`UPDATE shipments SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(newStatus, id);
      recordStatusChange(db, id, shipment.status, newStatus, changedBy ?? null, notes);
    });
    run();
  } else {
    const run = db.transaction(() => {
      db.prepare(`UPDATE shipments SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(newStatus, id);
      recordStatusChange(db, id, shipment.status, newStatus, changedBy ?? null, notes);
    });
    run();
  }

  return getShipment(id);
}

/**
 * Records a physical return of previously-dispatched goods (e.g. a
 * cancelled-after-dispatch shipment). Creates RETURN_IN movements mirroring
 * the shipment's items — never deletes or edits the original SHIPMENT_OUT
 * movements, keeping the full history auditable (spec section 36). Guarded
 * by the same (related_shipment_item_id, movement_type) UNIQUE index so a
 * return can only be recorded once per shipment item.
 */
export function recordShipmentReturn(shipmentId: number, changedBy?: number | null, notes?: string) {
  const db = getDb();
  const shipment = db.prepare('SELECT * FROM shipments WHERE id = ?').get(shipmentId) as any;
  if (!shipment) throw new Error('Shipment not found.');
  if (!DISPATCHED_SHIPMENT_STATUSES.includes(shipment.status)) {
    throw new Error('Only a dispatched shipment can have a return recorded against it.');
  }
  const items = db.prepare('SELECT * FROM shipment_items WHERE shipment_id = ?').all(shipmentId) as any[];

  const already = db.prepare(`
    SELECT COUNT(*) as c FROM inventory_movements
    WHERE movement_type = 'return_in' AND related_shipment_item_id IN (${items.map(() => '?').join(',') || 'NULL'})
  `).get(...items.map((i) => i.id)) as any;
  if (already.c > 0) throw new Error('A return has already been recorded for this shipment.');

  const run = db.transaction(() => {
    for (const item of items) {
      if (!item.product_id) continue;
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id) as any;
      const resultingStock = product.current_stock + item.quantity;
      db.prepare(`
        INSERT INTO inventory_movements (product_id, movement_date, movement_type, quantity, reference, related_shipment_item_id, notes)
        VALUES (?, date('now'), 'return_in', ?, ?, ?, ?)
      `).run(item.product_id, Math.abs(item.quantity), shipment.shipment_number, item.id, notes ?? 'Return of dispatched shipment.');
      db.prepare(`UPDATE products SET current_stock = ?, updated_at = datetime('now') WHERE id = ?`).run(resultingStock, item.product_id);
    }
    db.prepare(`UPDATE shipments SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?`).run(shipmentId);
    recordStatusChange(db, shipmentId, shipment.status, 'cancelled', changedBy ?? null, notes ?? 'Goods returned.');
  });
  run();
  return getShipment(shipmentId);
}

/**
 * Order-level shipment summary (spec section 15/23): ordered/produced/
 * rejected/available-to-ship/shipped/remaining per order item, plus an
 * aggregate. "Shipped" counts only DISPATCHED shipments (in_transit or
 * later) — a draft/ready/booked shipment reserves quantity (see
 * reservedQuantityForOrderItem) but hasn't physically shipped.
 * "Available to Ship" is production-aware when a production order exists
 * for this order: accepted units minus already-reserved shipment quantity.
 * If no production order exists yet, it falls back to the ordered-quantity
 * based figure so shipping still works for orders that skip formal
 * production tracking.
 */
export function getOrderShipmentSummary(orderId: number) {
  const db = getDb();
  const hasProductionOrder = !!db.prepare('SELECT id FROM production_orders WHERE order_id = ?').get(orderId);

  const items = db.prepare(`
    SELECT oi.id as order_item_id, oi.quantity as ordered_quantity, oi.description, p.product_name, p.sku,
      pi.completed_quantity as produced_quantity, pi.rejected_quantity,
      COALESCE((
        SELECT SUM(si.quantity) FROM shipment_items si JOIN shipments s ON s.id = si.shipment_id
        WHERE si.order_item_id = oi.id AND s.status IN ('in_transit','arrived','delivered')
      ), 0) as shipped_quantity,
      COALESCE((
        SELECT SUM(si.quantity) FROM shipment_items si JOIN shipments s ON s.id = si.shipment_id
        WHERE si.order_item_id = oi.id AND s.status != 'cancelled'
      ), 0) as reserved_quantity
    FROM order_items oi LEFT JOIN products p ON p.id = oi.product_id
    LEFT JOIN production_items pi ON pi.order_item_id = oi.id
    WHERE oi.order_id = ?
  `).all(orderId) as any[];

  const withRemaining = items.map((it) => {
    const produced = it.produced_quantity ?? 0;
    const rejected = it.rejected_quantity ?? 0;
    const availableToShip = hasProductionOrder
      ? Math.max(0, produced - it.reserved_quantity)
      : Math.max(0, it.ordered_quantity - it.reserved_quantity);
    return {
      ...it, produced_quantity: produced, rejected_quantity: rejected,
      available_to_ship: availableToShip, remaining_quantity: Math.max(0, it.ordered_quantity - it.shipped_quantity),
    };
  });
  const totals = withRemaining.reduce((acc, it) => ({
    ordered: acc.ordered + it.ordered_quantity, shipped: acc.shipped + it.shipped_quantity, remaining: acc.remaining + it.remaining_quantity,
  }), { ordered: 0, shipped: 0, remaining: 0 });

  return { items: withRemaining, has_production_order: hasProductionOrder, ...totals };
}

/** Customer Profile shipment history (spec section 24). */
export function getCustomerShipments(customerId: number) {
  return getDb().prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM shipment_items si WHERE si.shipment_id = s.id) as item_count,
      COALESCE((SELECT SUM(si.quantity) FROM shipment_items si WHERE si.shipment_id = s.id), 0) as total_units
    FROM shipments s WHERE s.customer_id = ? ORDER BY s.created_at DESC LIMIT 50
  `).all(customerId);
}
