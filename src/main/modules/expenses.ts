import { getDb } from '../../database/db';
import { resolveDateRange, DateFilterInput } from './date-range';
import { nextSequenceNumber } from './sequence';

export interface ExpenseInput {
  expense_date: string;
  category: string;
  description?: string;
  amount_cents: number;
  currency?: string;
  exchange_rate?: number;
  payment_method?: string;
  payee?: string;
  supplier_id?: number | null;
  order_id?: number | null;
  due_date?: string | null;
  notes?: string;
}

export interface ExpenseListParams extends DateFilterInput {
  search?: string;
  category?: string;
  currency?: string;
  orderId?: number;
  supplierId?: number;
  status?: 'active' | 'archived' | 'all';
  sortBy?: 'expense_date' | 'amount_cents' | 'created_at';
  sortDir?: 'asc' | 'desc';
}

function validate(input: ExpenseInput) {
  const errors: string[] = [];
  if (!input.category || !input.category.trim()) errors.push('Category is required.');
  if (!input.expense_date) errors.push('Date is required.');
  if (input.amount_cents === undefined || input.amount_cents <= 0) errors.push('Amount must be greater than zero.');
  if (!input.currency || !input.currency.trim()) errors.push('Currency is required.');
  if (input.exchange_rate !== undefined && input.exchange_rate <= 0) errors.push('Exchange rate must be greater than zero.');
  if (errors.length) throw new Error(errors.join(' '));
}

function nextExpenseNumber(): string {
  const db = getDb();
  return nextSequenceNumber(db, 'expenses', 'expense_number', 'EXP-');
}

// Base currency for the business is PKR (Sialkot exporters' home currency),
// matching the exchange_rates table's rate_to_pkr convention from Phase 1.
const BASE_CURRENCY = 'PKR';

function computeConvertedAmount(amountCents: number, currency: string, exchangeRate?: number): number {
  if (currency === BASE_CURRENCY) return amountCents;
  const rate = exchangeRate ?? 1;
  return Math.round(amountCents * rate);
}

export function listExpenseCategories(includeArchived = false) {
  const db = getDb();
  return db.prepare(
    `SELECT * FROM expense_categories ${includeArchived ? '' : 'WHERE is_archived = 0'} ORDER BY name`
  ).all();
}

export function createExpenseCategory(name: string) {
  if (!name || !name.trim()) throw new Error('Category name is required.');
  const db = getDb();
  try {
    const info = db.prepare('INSERT INTO expense_categories (name) VALUES (?)').run(name.trim());
    return db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(info.lastInsertRowid);
  } catch (e: any) {
    if (e.message?.includes('UNIQUE constraint failed')) throw new Error(`Category "${name}" already exists.`);
    throw e;
  }
}

export function archiveExpenseCategory(id: number, archived: boolean) {
  const db = getDb();
  db.prepare('UPDATE expense_categories SET is_archived = ? WHERE id = ?').run(archived ? 1 : 0, id);
  return db.prepare('SELECT * FROM expense_categories WHERE id = ?').get(id);
}

export function listExpenses(params: ExpenseListParams = {}) {
  const db = getDb();
  const where: string[] = [];
  const args: any[] = [];

  if (!params.status || params.status === 'active') where.push('e.is_archived = 0');
  else if (params.status === 'archived') where.push('e.is_archived = 1');

  if (params.search) {
    where.push('(e.expense_number LIKE ? OR e.description LIKE ? OR e.category LIKE ? OR e.payee LIKE ?)');
    const like = `%${params.search}%`;
    args.push(like, like, like, like);
  }
  if (params.category) { where.push('e.category = ?'); args.push(params.category); }
  if (params.currency) { where.push('e.currency = ?'); args.push(params.currency); }
  if (params.orderId) { where.push('e.order_id = ?'); args.push(params.orderId); }
  if (params.supplierId) { where.push('e.supplier_id = ?'); args.push(params.supplierId); }

  const { from, to } = resolveDateRange(params);
  if (from) { where.push('e.expense_date >= ?'); args.push(from); }
  if (to) { where.push('e.expense_date <= ?'); args.push(to); }

  const sortColMap: Record<string, string> = {
    expense_date: 'e.expense_date', amount_cents: 'e.amount_cents', created_at: 'e.created_at',
  };
  const sortCol = sortColMap[params.sortBy ?? 'expense_date'] ?? 'e.expense_date';
  const sortDir = params.sortDir === 'asc' ? 'ASC' : 'DESC';

  return db.prepare(`
    SELECT e.*, o.order_number, s.company_name as supplier_name
    FROM expenses e
    LEFT JOIN orders o ON o.id = e.order_id
    LEFT JOIN suppliers s ON s.id = e.supplier_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${sortCol} ${sortDir}
  `).all(...args);
}

export function getExpense(id: number) {
  const row = getDb().prepare(`
    SELECT e.*, o.order_number, s.company_name as supplier_name
    FROM expenses e
    LEFT JOIN orders o ON o.id = e.order_id
    LEFT JOIN suppliers s ON s.id = e.supplier_id
    WHERE e.id = ?
  `).get(id);
  if (!row) throw new Error('Expense not found.');
  return row;
}

export function createExpense(input: ExpenseInput) {
  validate(input);
  const db = getDb();
  const currency = input.currency ?? BASE_CURRENCY;
  const convertedAmountCents = computeConvertedAmount(input.amount_cents, currency, input.exchange_rate);

  const info = db.prepare(`
    INSERT INTO expenses
      (expense_number, expense_date, category, description, amount_cents, currency, exchange_rate,
       converted_amount_cents, payment_method, payee, supplier_id, order_id, due_date, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    nextExpenseNumber(), input.expense_date, input.category.trim(), input.description ?? null,
    input.amount_cents, currency, input.exchange_rate ?? 1, convertedAmountCents,
    input.payment_method ?? null, input.payee ?? null, input.supplier_id ?? null, input.order_id ?? null,
    input.due_date ?? null, input.notes ?? null
  );
  return getExpense(info.lastInsertRowid as number);
}

export function updateExpense(id: number, input: ExpenseInput) {
  validate(input);
  const db = getDb();
  getExpense(id);
  const currency = input.currency ?? BASE_CURRENCY;
  const convertedAmountCents = computeConvertedAmount(input.amount_cents, currency, input.exchange_rate);

  db.prepare(`
    UPDATE expenses SET expense_date=?, category=?, description=?, amount_cents=?, currency=?,
      exchange_rate=?, converted_amount_cents=?, payment_method=?, payee=?, supplier_id=?, order_id=?,
      due_date=?, notes=?
    WHERE id = ?
  `).run(
    input.expense_date, input.category.trim(), input.description ?? null, input.amount_cents, currency,
    input.exchange_rate ?? 1, convertedAmountCents, input.payment_method ?? null, input.payee ?? null,
    input.supplier_id ?? null, input.order_id ?? null, input.due_date ?? null, input.notes ?? null, id
  );
  return getExpense(id);
}

export function archiveExpense(id: number, archived: boolean) {
  const db = getDb();
  getExpense(id);
  db.prepare(`UPDATE expenses SET is_archived = ? WHERE id = ?`).run(archived ? 1 : 0, id);
  return getExpense(id);
}
