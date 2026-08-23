import { getDb } from '../../database/db';
import { INBOUND_MOVEMENT_TYPES, OUTBOUND_MOVEMENT_TYPES } from '../../shared/finance-constants';
import { resolveDateRange, DateFilterInput } from './date-range';

export interface MovementInput {
  product_id: number;
  movement_date?: string;
  movement_type: string;
  quantity: number; // always entered as a positive number; sign is derived from movement_type
  reference?: string;
  related_order_id?: number | null;
  notes?: string;
  created_by?: number | null;
}

export interface MovementListParams extends DateFilterInput {
  productId?: number;
  movementType?: string;
}

function signedQuantity(movementType: string, quantity: number): number {
  if (OUTBOUND_MOVEMENT_TYPES.includes(movementType)) return -Math.abs(quantity);
  if (INBOUND_MOVEMENT_TYPES.includes(movementType)) return Math.abs(quantity);
  throw new Error('Invalid movement type.');
}

function allowNegativeInventory(): boolean {
  const db = getDb();
  const row = db.prepare(`SELECT value FROM settings WHERE key = 'allow_negative_inventory'`).get() as any;
  return row?.value === 'true';
}

export function setAllowNegativeInventory(allow: boolean) {
  const db = getDb();
  db.prepare(`INSERT INTO settings (key, value) VALUES ('allow_negative_inventory', ?)
              ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(allow ? 'true' : 'false');
  return { allow_negative_inventory: allow };
}

export function getAllowNegativeInventory(): boolean {
  return allowNegativeInventory();
}

function validate(input: MovementInput) {
  const errors: string[] = [];
  if (!input.product_id) errors.push('Product is required.');
  if (!input.movement_type) errors.push('Movement type is required.');
  if (!input.quantity || input.quantity <= 0) errors.push('Quantity must be greater than zero.');
  if (errors.length) throw new Error(errors.join(' '));
}

/**
 * Records a movement AND updates the product's cached current_stock in the
 * same transaction, so the two can never drift apart. current_stock is a
 * read-optimization cache of "SUM of all movements for this product" — it
 * is never edited directly by any form; this function is the only writer.
 */
export function recordMovement(input: MovementInput) {
  validate(input);
  const db = getDb();
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(input.product_id) as any;
  if (!product) throw new Error('Product not found.');

  const delta = signedQuantity(input.movement_type, input.quantity);
  const resultingStock = product.current_stock + delta;
  if (resultingStock < 0 && !allowNegativeInventory()) {
    throw new Error(
      `This would take ${product.product_name} to a negative stock level (${resultingStock}). ` +
      `Enable "allow negative inventory" in Settings if this is intentional (e.g. correcting a past miscount).`
    );
  }

  const run = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO inventory_movements (product_id, movement_date, movement_type, quantity, reference, related_order_id, notes, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      input.product_id, input.movement_date ?? new Date().toISOString().slice(0, 10), input.movement_type,
      delta, input.reference ?? null, input.related_order_id ?? null, input.notes ?? null, input.created_by ?? null
    );
    db.prepare(`UPDATE products SET current_stock = ?, updated_at = datetime('now') WHERE id = ?`).run(resultingStock, input.product_id);
    return info.lastInsertRowid as number;
  });

  const movementId = run();
  return db.prepare('SELECT * FROM inventory_movements WHERE id = ?').get(movementId);
}

/** Full ledger for one product with a running balance, oldest first. */
export function getProductMovementHistory(productId: number) {
  const db = getDb();
  const rows = db.prepare(`
    SELECT im.*, o.order_number FROM inventory_movements im
    LEFT JOIN orders o ON o.id = im.related_order_id
    WHERE im.product_id = ? ORDER BY im.movement_date ASC, im.id ASC
  `).all(productId) as any[];

  let balance = 0;
  const withBalance = rows.map((r) => {
    balance += r.quantity;
    return { ...r, running_balance: balance };
  });
  return withBalance.reverse(); // newest first for display
}

export function listMovements(params: MovementListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];
  if (params.productId) { where.push('im.product_id = ?'); args.push(params.productId); }
  if (params.movementType) { where.push('im.movement_type = ?'); args.push(params.movementType); }
  const { from, to } = resolveDateRange(params);
  if (from) { where.push('im.movement_date >= ?'); args.push(from); }
  if (to) { where.push('im.movement_date <= ?'); args.push(to); }

  return db.prepare(`
    SELECT im.*, p.product_name, p.sku, o.order_number
    FROM inventory_movements im
    JOIN products p ON p.id = im.product_id
    LEFT JOIN orders o ON o.id = im.related_order_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY im.movement_date DESC, im.id DESC
  `).all(...args);
}

export function getInventorySummary() {
  const db = getDb();
  const products = db.prepare(`SELECT id, sku, product_name, current_stock, minimum_stock, unit FROM products WHERE is_archived = 0`).all() as any[];
  const inStock = products.filter((p) => p.current_stock > p.minimum_stock);
  const lowStock = products.filter((p) => p.current_stock > 0 && p.current_stock <= p.minimum_stock);
  const outOfStock = products.filter((p) => p.current_stock <= 0);
  return {
    total_products: products.length,
    in_stock_count: inStock.length,
    low_stock_count: lowStock.length,
    out_of_stock_count: outOfStock.length,
    low_stock_products: lowStock,
    out_of_stock_products: outOfStock,
  };
}

/**
 * Reconciliation check (Phase 4 audit section 9): products.current_stock is
 * a cached SUM of inventory_movements maintained transactionally by
 * recordMovement — it should always equal the ledger total exactly. This
 * function verifies that invariant across every product without changing
 * anything, so an administrator can spot (and investigate) any drift caused
 * by, say, a manual database edit outside the app. It never silently
 * "fixes" a mismatch — see reconcileProductStock for the explicit,
 * opt-in correction.
 */
export function getInventoryDiscrepancies() {
  const db = getDb();
  const rows = db.prepare(`
    SELECT p.id as product_id, p.sku, p.product_name, p.current_stock as cached_stock,
      COALESCE((SELECT SUM(quantity) FROM inventory_movements WHERE product_id = p.id), 0) as ledger_stock
    FROM products p
  `).all() as any[];
  return rows
    .filter((r) => r.cached_stock !== r.ledger_stock)
    .map((r) => ({ ...r, difference: r.cached_stock - r.ledger_stock }));
}

/**
 * Explicitly corrects products.current_stock to match the movement ledger
 * for one product. Never called automatically — an administrator must
 * invoke this deliberately (via IPC) after reviewing getInventoryDiscrepancies.
 */
export function reconcileProductStock(productId: number) {
  const db = getDb();
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId) as any;
  if (!product) throw new Error('Product not found.');
  const ledgerRow = db.prepare(`SELECT COALESCE(SUM(quantity),0) as c FROM inventory_movements WHERE product_id = ?`).get(productId) as any;
  db.prepare(`UPDATE products SET current_stock = ?, updated_at = datetime('now') WHERE id = ?`).run(ledgerRow.c, productId);
  return { product_id: productId, previous_cached_stock: product.current_stock, corrected_stock: ledgerRow.c };
}
