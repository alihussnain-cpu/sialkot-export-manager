import { getDb } from '../../database/db';

export interface ProductInput {
  product_name: string;
  sku: string;
  category_id?: number | null;
  description?: string;
  unit: string;
  cost_price_cents?: number;
  selling_price_cents?: number;
  currency?: string;
  minimum_stock?: number;
  supplier_id?: number | null;
  notes?: string;
}

export interface ProductListParams {
  search?: string;
  categoryId?: number;
  supplierId?: number;
  stockStatus?: 'in_stock' | 'low_stock' | 'out_of_stock';
  status?: 'active' | 'archived' | 'all';
  sortBy?: 'product_name' | 'sku' | 'current_stock' | 'created_at';
  sortDir?: 'asc' | 'desc';
}

const STANDARD_UNITS = ['Piece', 'Pair', 'Set', 'Dozen', 'KG', 'Meter', 'Box', 'Carton'];

function validate(input: ProductInput) {
  const errors: string[] = [];
  if (!input.product_name || !input.product_name.trim()) errors.push('Product name is required.');
  if (!input.sku || !input.sku.trim()) errors.push('SKU is required.');
  if (!input.unit || !input.unit.trim()) errors.push('Unit is required.');
  if (input.cost_price_cents !== undefined && input.cost_price_cents < 0) errors.push('Cost price cannot be negative.');
  if (input.selling_price_cents !== undefined && input.selling_price_cents < 0) errors.push('Selling price cannot be negative.');
  if (input.minimum_stock !== undefined && input.minimum_stock < 0) errors.push('Minimum stock cannot be negative.');
  if (errors.length) throw new Error(errors.join(' '));
}

function friendlySqliteError(e: any, sku: string): Error {
  if (typeof e?.message === 'string' && e.message.includes('UNIQUE constraint failed') && e.message.includes('products.sku')) {
    return new Error(`SKU "${sku}" already exists. Please use a different SKU.`);
  }
  return e instanceof Error ? e : new Error('An unexpected database error occurred.');
}

export function listUnits(): string[] {
  const db = getDb();
  const custom = db.prepare(`SELECT DISTINCT unit FROM products WHERE unit IS NOT NULL`).all().map((r: any) => r.unit);
  return Array.from(new Set([...STANDARD_UNITS, ...custom]));
}

export function listProducts(params: ProductListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];

  if (!params.status || params.status === 'active') where.push('p.is_archived = 0');
  else if (params.status === 'archived') where.push('p.is_archived = 1');

  if (params.search) {
    where.push('(p.product_name LIKE ? OR p.sku LIKE ? OR c.name LIKE ?)');
    const like = `%${params.search}%`;
    args.push(like, like, like);
  }
  if (params.categoryId) { where.push('p.category_id = ?'); args.push(params.categoryId); }
  if (params.supplierId) { where.push('p.supplier_id = ?'); args.push(params.supplierId); }
  if (params.stockStatus === 'out_of_stock') where.push('p.current_stock <= 0');
  else if (params.stockStatus === 'low_stock') where.push('p.current_stock > 0 AND p.current_stock <= p.minimum_stock');
  else if (params.stockStatus === 'in_stock') where.push('p.current_stock > p.minimum_stock');

  const sortColMap: Record<string, string> = {
    product_name: 'p.product_name', sku: 'p.sku', current_stock: 'p.current_stock', created_at: 'p.created_at',
  };
  const sortCol = sortColMap[params.sortBy ?? 'product_name'] ?? 'p.product_name';
  const sortDir = params.sortDir === 'desc' ? 'DESC' : 'ASC';

  const sql = `
    SELECT p.*, c.name as category_name, s.company_name as supplier_name
    FROM products p
    LEFT JOIN product_categories c ON c.id = p.category_id
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${sortCol} ${sortDir}
  `;
  return db.prepare(sql).all(...args);
}

export function getProduct(id: number) {
  const row = getDb().prepare(`
    SELECT p.*, c.name as category_name, s.company_name as supplier_name
    FROM products p
    LEFT JOIN product_categories c ON c.id = p.category_id
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    WHERE p.id = ?
  `).get(id);
  if (!row) throw new Error('Product not found.');
  return row;
}

export function createProduct(input: ProductInput) {
  validate(input);
  const db = getDb();
  try {
    const info = db.prepare(`
      INSERT INTO products
        (sku, product_name, category_id, description, unit, selling_price_cents, cost_price_cents,
         currency, minimum_stock, current_stock, supplier_id, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      input.sku.trim(), input.product_name.trim(), input.category_id ?? null, input.description ?? null,
      input.unit.trim(), input.selling_price_cents ?? 0, input.cost_price_cents ?? 0,
      input.currency ?? 'USD', input.minimum_stock ?? 0, input.supplier_id ?? null, input.notes ?? null
    );
    return getProduct(info.lastInsertRowid as number);
  } catch (e) {
    throw friendlySqliteError(e, input.sku);
  }
}

export function updateProduct(id: number, input: ProductInput) {
  validate(input);
  const db = getDb();
  getProduct(id);
  try {
    db.prepare(`
      UPDATE products SET sku=?, product_name=?, category_id=?, description=?, unit=?,
        selling_price_cents=?, cost_price_cents=?, currency=?, minimum_stock=?, supplier_id=?,
        notes=?, updated_at=datetime('now')
      WHERE id = ?
    `).run(
      input.sku.trim(), input.product_name.trim(), input.category_id ?? null, input.description ?? null,
      input.unit.trim(), input.selling_price_cents ?? 0, input.cost_price_cents ?? 0,
      input.currency ?? 'USD', input.minimum_stock ?? 0, input.supplier_id ?? null, input.notes ?? null, id
    );
    return getProduct(id);
  } catch (e) {
    throw friendlySqliteError(e, input.sku);
  }
}

export function archiveProduct(id: number, archived: boolean) {
  const db = getDb();
  getProduct(id);
  db.prepare(`UPDATE products SET is_archived = ?, updated_at = datetime('now') WHERE id = ?`)
    .run(archived ? 1 : 0, id);
  return getProduct(id);
}

// --- Categories ---

export function listCategories(includeArchived = false) {
  const db = getDb();
  return db.prepare(
    `SELECT * FROM product_categories ${includeArchived ? '' : 'WHERE is_archived = 0'} ORDER BY name`
  ).all();
}

export function createCategory(name: string) {
  if (!name || !name.trim()) throw new Error('Category name is required.');
  const db = getDb();
  try {
    const info = db.prepare('INSERT INTO product_categories (name) VALUES (?)').run(name.trim());
    return db.prepare('SELECT * FROM product_categories WHERE id = ?').get(info.lastInsertRowid);
  } catch (e: any) {
    if (e.message?.includes('UNIQUE constraint failed')) {
      throw new Error(`Category "${name}" already exists.`);
    }
    throw e;
  }
}

export function updateCategory(id: number, name: string) {
  if (!name || !name.trim()) throw new Error('Category name is required.');
  const db = getDb();
  db.prepare('UPDATE product_categories SET name = ? WHERE id = ?').run(name.trim(), id);
  return db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id);
}

export function archiveCategory(id: number, archived: boolean) {
  const db = getDb();
  db.prepare('UPDATE product_categories SET is_archived = ? WHERE id = ?').run(archived ? 1 : 0, id);
  return db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id);
}
