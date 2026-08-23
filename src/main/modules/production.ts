import { getDb } from '../../database/db';
import { nextSequenceNumber } from './sequence';
import { PRODUCTION_STATUSES, REJECTION_REASONS, STAGE_STATUSES } from '../../shared/production-constants';

export interface ProductionOrderInput {
  order_id: number;
  start_date?: string;
  expected_completion_date?: string;
  priority?: string;
  notes?: string;
  /** Optional: only produce a subset of the order's items. Defaults to ALL order items. */
  orderItemIds?: number[];
}

export interface ProductionCompletionInput {
  completed_quantity: number;
  rejected_quantity?: number;
  completion_date?: string;
  rejection_reason?: string;
  notes?: string;
  created_by?: number | null;
}

function nextProductionNumber(): string {
  const db = getDb();
  return nextSequenceNumber(db, 'production_orders', 'production_number', 'PROD-');
}

function itemStatusFor(productionQty: number, completed: number, rejected: number, currentStatus: string): string {
  if (currentStatus === 'cancelled' || currentStatus === 'on_hold') return currentStatus;
  const processed = completed + rejected;
  if (processed <= 0) return 'not_started';
  if (processed >= productionQty) return 'completed';
  return 'partially_completed';
}

function deriveOrderStatus(itemStatuses: string[]): string {
  if (itemStatuses.every((s) => s === 'completed')) return 'completed';
  if (itemStatuses.some((s) => s === 'cancelled') && itemStatuses.every((s) => s === 'cancelled' || s === 'completed')) return 'completed';
  if (itemStatuses.some((s) => s === 'in_production' || s === 'partially_completed')) return 'in_production';
  if (itemStatuses.every((s) => s === 'not_started')) return 'not_started';
  return 'planned';
}

/** Creates a production order for a customer order, one production_item per order_item (or a chosen subset), and pre-populates stage-progress rows for every active stage. Fully transactional. */
export function createProductionOrder(input: ProductionOrderInput) {
  if (!input.order_id) throw new Error('An order is required.');
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(input.order_id) as any;
  if (!order) throw new Error('Order not found.');

  const existing = db.prepare('SELECT id FROM production_orders WHERE order_id = ?').get(input.order_id);
  if (existing) throw new Error('A production order already exists for this order.');

  let orderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(input.order_id) as any[];
  if (input.orderItemIds && input.orderItemIds.length > 0) {
    orderItems = orderItems.filter((it) => input.orderItemIds!.includes(it.id));
  }
  if (orderItems.length === 0) throw new Error('This order has no items to produce.');

  const activeStages = db.prepare('SELECT id FROM production_stages WHERE is_active = 1 ORDER BY sort_order').all() as any[];

  const run = db.transaction(() => {
    const productionNumber = nextProductionNumber();
    const info = db.prepare(`
      INSERT INTO production_orders (production_number, order_id, status, priority, start_date, expected_completion_date, notes)
      VALUES (?, ?, 'not_started', ?, ?, ?, ?)
    `).run(
      productionNumber, input.order_id, input.priority ?? 'normal',
      input.start_date ?? null, input.expected_completion_date ?? null, input.notes ?? null
    );
    const productionOrderId = info.lastInsertRowid as number;

    for (const item of orderItems) {
      const itemInfo = db.prepare(`
        INSERT INTO production_items (production_order_id, order_item_id, product_id, ordered_quantity, production_quantity, status)
        VALUES (?, ?, ?, ?, ?, 'not_started')
      `).run(productionOrderId, item.id, item.product_id, item.quantity, item.quantity);
      const productionItemId = itemInfo.lastInsertRowid as number;

      for (const stage of activeStages) {
        db.prepare(`INSERT INTO production_stage_progress (production_item_id, stage_id) VALUES (?, ?)`)
          .run(productionItemId, stage.id);
      }
    }
    return productionOrderId;
  });

  return getProductionOrder(run());
}

export function getProductionOrder(id: number) {
  const db = getDb();
  const po = db.prepare(`
    SELECT po.*, o.order_number, o.customer_id, c.company_name as customer_name
    FROM production_orders po
    JOIN orders o ON o.id = po.order_id
    JOIN customers c ON c.id = o.customer_id
    WHERE po.id = ?
  `).get(id) as any;
  if (!po) throw new Error('Production order not found.');

  const items = db.prepare(`
    SELECT pi.*, p.product_name, p.sku, p.unit, oi.description as order_item_description
    FROM production_items pi
    LEFT JOIN products p ON p.id = pi.product_id
    LEFT JOIN order_items oi ON oi.id = pi.order_item_id
    WHERE pi.production_order_id = ?
    ORDER BY pi.id
  `).all(id) as any[];

  const itemsWithDetail = items.map((item) => {
    const remaining = Math.max(0, item.production_quantity - item.completed_quantity - item.rejected_quantity);
    const progress_percent = item.production_quantity > 0 ? (item.completed_quantity / item.production_quantity) * 100 : 0;
    const stages = db.prepare(`
      SELECT sp.*, s.name as stage_name, s.sort_order
      FROM production_stage_progress sp
      JOIN production_stages s ON s.id = sp.stage_id
      WHERE sp.production_item_id = ?
      ORDER BY s.sort_order
    `).all(item.id);
    return { ...item, remaining_quantity: remaining, progress_percent, stages };
  });

  return { ...po, items: itemsWithDetail };
}

export interface ProductionListParams {
  search?: string;
  status?: string;
  customerId?: number;
  priority?: string;
  overdueOnly?: boolean;
}

const IS_OVERDUE_SQL = `CASE WHEN po.expected_completion_date IS NOT NULL AND po.expected_completion_date < date('now') AND po.status NOT IN ('completed','cancelled') THEN 1 ELSE 0 END`;

export function listProductionOrders(params: ProductionListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.status) { where.push('po.status = ?'); args.push(params.status); }
  if (params.customerId) { where.push('o.customer_id = ?'); args.push(params.customerId); }
  if (params.priority) { where.push('po.priority = ?'); args.push(params.priority); }
  if (params.overdueOnly) { where.push(`(${IS_OVERDUE_SQL}) = 1`); }
  if (params.search) {
    where.push(`(po.production_number LIKE ? OR o.order_number LIKE ? OR c.company_name LIKE ? OR EXISTS (
      SELECT 1 FROM production_items pi JOIN products p ON p.id = pi.product_id
      WHERE pi.production_order_id = po.id AND p.product_name LIKE ?
    ))`);
    const like = `%${params.search}%`;
    args.push(like, like, like, like);
  }

  return db.prepare(`
    SELECT po.*, o.order_number, c.company_name as customer_name, (${IS_OVERDUE_SQL}) as is_overdue,
      (SELECT COUNT(*) FROM production_items pi WHERE pi.production_order_id = po.id) as item_count,
      COALESCE((SELECT SUM(pi.production_quantity) FROM production_items pi WHERE pi.production_order_id = po.id), 0) as total_production_quantity,
      COALESCE((SELECT SUM(pi.completed_quantity) FROM production_items pi WHERE pi.production_order_id = po.id), 0) as total_completed_quantity,
      COALESCE((SELECT SUM(pi.rejected_quantity) FROM production_items pi WHERE pi.production_order_id = po.id), 0) as total_rejected_quantity
    FROM production_orders po
    JOIN orders o ON o.id = po.order_id
    JOIN customers c ON c.id = o.customer_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY po.created_at DESC
  `).all(...args).map((r: any) => ({
    ...r,
    is_overdue: !!r.is_overdue,
    progress_percent: r.total_production_quantity > 0 ? (r.total_completed_quantity / r.total_production_quantity) * 100 : 0,
  }));
}

export function updateProductionOrder(id: number, patch: { start_date?: string; expected_completion_date?: string; actual_completion_date?: string; priority?: string; status?: string; notes?: string }) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM production_orders WHERE id = ?').get(id) as any;
  if (!existing) throw new Error('Production order not found.');
  if (patch.status && !PRODUCTION_STATUSES.includes(patch.status as any)) throw new Error('Invalid production status.');

  db.prepare(`
    UPDATE production_orders SET
      start_date = COALESCE(?, start_date),
      expected_completion_date = COALESCE(?, expected_completion_date),
      actual_completion_date = COALESCE(?, actual_completion_date),
      priority = COALESCE(?, priority),
      status = COALESCE(?, status),
      notes = COALESCE(?, notes),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(patch.start_date ?? null, patch.expected_completion_date ?? null, patch.actual_completion_date ?? null,
    patch.priority ?? null, patch.status ?? null, patch.notes ?? null, id);
  return getProductionOrder(id);
}

// --- Stage progress ---

export function updateStageProgress(stageProgressId: number, patch: {
  status?: string; started_at?: string; completed_at?: string;
  quantity_entered?: number; quantity_completed?: number; rejected_quantity?: number; notes?: string;
}) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM production_stage_progress WHERE id = ?').get(stageProgressId) as any;
  if (!existing) throw new Error('Stage progress record not found.');

  if (patch.status && !STAGE_STATUSES.includes(patch.status as any)) throw new Error('Invalid stage status.');

  // Numeric consistency, enforced server-side rather than trusted from the
  // renderer: quantities can't go negative, and a stage can't be recorded
  // as having completed or rejected more units than actually entered it.
  const quantityEntered = patch.quantity_entered ?? existing.quantity_entered;
  const quantityCompleted = patch.quantity_completed ?? existing.quantity_completed;
  const rejectedQuantity = patch.rejected_quantity ?? existing.rejected_quantity;
  if ([quantityEntered, quantityCompleted, rejectedQuantity].some((q) => q < 0)) {
    throw new Error('Quantities cannot be negative.');
  }
  if (quantityCompleted + rejectedQuantity > quantityEntered + 1e-9) {
    throw new Error('Completed and rejected quantities cannot exceed the quantity entered into this stage.');
  }

  // Timestamps are managed here, not trusted from the renderer, so a stage
  // reliably records when it actually started/completed even if the UI
  // forgets to send a date. Never overwrites an already-set timestamp —
  // historical stage events stay accurate (spec: never overwrite history).
  let startedAt = patch.started_at ?? null;
  if (patch.status === 'in_progress' && !existing.started_at && !startedAt) {
    startedAt = new Date().toISOString().slice(0, 10);
  }
  let completedAt = patch.completed_at ?? null;
  if (patch.status === 'completed' && !existing.completed_at && !completedAt) {
    completedAt = new Date().toISOString().slice(0, 10);
  }

  db.prepare(`
    UPDATE production_stage_progress SET
      status = COALESCE(?, status), started_at = COALESCE(?, started_at), completed_at = COALESCE(?, completed_at),
      quantity_entered = COALESCE(?, quantity_entered), quantity_completed = COALESCE(?, quantity_completed),
      rejected_quantity = COALESCE(?, rejected_quantity), notes = COALESCE(?, notes)
    WHERE id = ?
  `).run(patch.status ?? null, startedAt, completedAt,
    patch.quantity_entered ?? null, patch.quantity_completed ?? null, patch.rejected_quantity ?? null,
    patch.notes ?? null, stageProgressId);
  return db.prepare('SELECT * FROM production_stage_progress WHERE id = ?').get(stageProgressId);
}

// --- Production stages (admin-configurable) ---

export function listProductionStages(includeInactive = true) {
  const db = getDb();
  return db.prepare(`SELECT * FROM production_stages ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order`).all();
}

export function createProductionStage(name: string) {
  if (!name || !name.trim()) throw new Error('Stage name is required.');
  const db = getDb();
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order),0) as m FROM production_stages').get() as any;
  try {
    const info = db.prepare('INSERT INTO production_stages (name, sort_order) VALUES (?, ?)').run(name.trim(), maxOrder.m + 1);
    return db.prepare('SELECT * FROM production_stages WHERE id = ?').get(info.lastInsertRowid);
  } catch (e: any) {
    if (e.message?.includes('UNIQUE constraint failed')) throw new Error(`Stage "${name}" already exists.`);
    throw e;
  }
}

export function updateProductionStage(id: number, patch: { name?: string; is_active?: boolean }) {
  const db = getDb();
  db.prepare(`UPDATE production_stages SET name = COALESCE(?, name), is_active = COALESCE(?, is_active) WHERE id = ?`)
    .run(patch.name ?? null, patch.is_active === undefined ? null : (patch.is_active ? 1 : 0), id);
  return db.prepare('SELECT * FROM production_stages WHERE id = ?').get(id);
}

export function reorderProductionStages(orderedIds: number[]) {
  const db = getDb();
  const run = db.transaction(() => {
    orderedIds.forEach((id, idx) => {
      db.prepare('UPDATE production_stages SET sort_order = ? WHERE id = ?').run(idx + 1, id);
    });
  });
  run();
  return listProductionStages();
}

// --- Completions (the critical inventory-integration point) ---

/**
 * Records one completion/rejection batch for a production item. This is
 * the ONLY place PRODUCTION_IN inventory movements are created — never
 * automatically from a stage-progress change (spec section 8). Accepted
 * units (completed_quantity) become a PRODUCTION_IN movement; rejected
 * units never enter finished inventory at all.
 *
 * Fully transactional: the completion record, the cumulative item totals,
 * the item's derived status, and the inventory movement are all written
 * together or not at all. A UNIQUE index on
 * inventory_movements.related_production_completion_id makes duplicate
 * movements for the same completion impossible even if this were somehow
 * called twice for the same row (spec section 35).
 */
export function recordProductionCompletion(productionItemId: number, input: ProductionCompletionInput) {
  const db = getDb();
  const item = db.prepare('SELECT * FROM production_items WHERE id = ?').get(productionItemId) as any;
  if (!item) throw new Error('Production item not found.');

  const completedQty = input.completed_quantity ?? 0;
  const rejectedQty = input.rejected_quantity ?? 0;
  if (completedQty < 0 || rejectedQty < 0) throw new Error('Quantities cannot be negative.');
  if (completedQty === 0 && rejectedQty === 0) throw new Error('Enter a completed or rejected quantity greater than zero.');
  if (input.rejection_reason && !REJECTION_REASONS.includes(input.rejection_reason as any)) {
    throw new Error('Invalid rejection reason.');
  }

  // Spec section 10: cumulative Completed + Rejected must never exceed Production Quantity.
  const newCompletedTotal = item.completed_quantity + completedQty;
  const newRejectedTotal = item.rejected_quantity + rejectedQty;
  if (newCompletedTotal + newRejectedTotal > item.production_quantity + 1e-9) {
    throw new Error(
      `Completed (${newCompletedTotal}) + Rejected (${newRejectedTotal}) would exceed the production quantity of ${item.production_quantity}.`
    );
  }

  const run = db.transaction(() => {
    const completionInfo = db.prepare(`
      INSERT INTO production_completions (production_item_id, completion_date, completed_quantity, rejected_quantity, rejection_reason, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(productionItemId, input.completion_date ?? new Date().toISOString().slice(0, 10), completedQty, rejectedQty,
      input.rejection_reason ?? null, input.notes ?? null, input.created_by ?? null);
    const completionId = completionInfo.lastInsertRowid as number;

    const newStatus = itemStatusFor(item.production_quantity, newCompletedTotal, newRejectedTotal, item.status);
    db.prepare(`UPDATE production_items SET completed_quantity = ?, rejected_quantity = ?, status = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(newCompletedTotal, newRejectedTotal, newStatus, productionItemId);

    // Accepted units only — rejected units never touch finished inventory.
    if (completedQty > 0 && item.product_id) {
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id) as any;
      const resultingStock = product.current_stock + completedQty;
      db.prepare(`
        INSERT INTO inventory_movements (product_id, movement_date, movement_type, quantity, reference, related_production_completion_id, notes)
        VALUES (?, ?, 'production_in', ?, ?, ?, ?)
      `).run(item.product_id, input.completion_date ?? new Date().toISOString().slice(0, 10), completedQty,
        `Production completion #${completionId}`, completionId, input.notes ?? null);
      db.prepare(`UPDATE products SET current_stock = ?, updated_at = datetime('now') WHERE id = ?`).run(resultingStock, item.product_id);
    }

    // Roll the item-level statuses up into the parent production order.
    const siblingStatuses = (db.prepare('SELECT status FROM production_items WHERE production_order_id = ?').all(item.production_order_id) as any[]).map((r) => r.status);
    const orderStatus = deriveOrderStatus(siblingStatuses);
    const actualCompletionDate = orderStatus === 'completed' ? new Date().toISOString().slice(0, 10) : null;
    db.prepare(`UPDATE production_orders SET status = ?, actual_completion_date = COALESCE(?, actual_completion_date), updated_at = datetime('now') WHERE id = ?`)
      .run(orderStatus, actualCompletionDate, item.production_order_id);

    return completionId;
  });

  run();
  return getProductionOrder(item.production_order_id);
}

export function listProductionCompletions(productionItemId: number) {
  return getDb().prepare(`
    SELECT pc.*, u.full_name as created_by_name
    FROM production_completions pc
    LEFT JOIN users u ON u.id = pc.created_by
    WHERE pc.production_item_id = ? ORDER BY pc.completion_date ASC, pc.id ASC
  `).all(productionItemId);
}

/** Summary shown on Order Detail (spec section 13): ordered/produced/rejected/remaining/progress, aggregated across all of an order's production items. */
export function getOrderProductionSummary(orderId: number) {
  const db = getDb();
  const po = db.prepare('SELECT * FROM production_orders WHERE order_id = ?').get(orderId) as any;
  if (!po) return null;
  const totals = db.prepare(`
    SELECT COALESCE(SUM(ordered_quantity),0) as ordered, COALESCE(SUM(production_quantity),0) as production_qty,
      COALESCE(SUM(completed_quantity),0) as completed, COALESCE(SUM(rejected_quantity),0) as rejected
    FROM production_items WHERE production_order_id = ?
  `).get(po.id) as any;
  const remaining = Math.max(0, totals.production_qty - totals.completed - totals.rejected);
  const progress_percent = totals.production_qty > 0 ? (totals.completed / totals.production_qty) * 100 : 0;
  return {
    production_order_id: po.id, production_number: po.production_number, status: po.status,
    ordered_quantity: totals.ordered, production_quantity: totals.production_qty,
    completed_quantity: totals.completed, rejected_quantity: totals.rejected,
    remaining_quantity: remaining, progress_percent,
  };
}
