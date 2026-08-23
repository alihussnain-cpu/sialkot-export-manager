import bcrypt from 'bcryptjs';
import { getDb } from '../../database/db';

export type Role = 'admin' | 'accountant' | 'staff';

export interface UserRecord {
  id: number;
  username: string;
  full_name: string;
  role: Role;
  is_active: number;
}

const SALT_ROUNDS = 10;

export function hasAnyUser(): boolean {
  const row = getDb().prepare('SELECT COUNT(*) as c FROM users').get() as { c: number };
  return row.c > 0;
}

export function createUser(username: string, fullName: string, password: string, role: Role): UserRecord {
  if (!username.trim() || !password || password.length < 4) {
    throw new Error('Username and a password of at least 4 characters are required.');
  }
  const hash = bcrypt.hashSync(password, SALT_ROUNDS);
  const info = getDb()
    .prepare('INSERT INTO users (username, full_name, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(username.trim(), fullName.trim(), hash, role);
  return getUserById(info.lastInsertRowid as number)!;
}

export function getUserById(id: number): UserRecord | undefined {
  return getDb()
    .prepare('SELECT id, username, full_name, role, is_active FROM users WHERE id = ?')
    .get(id) as UserRecord | undefined;
}

export function listUsers(): UserRecord[] {
  return getDb()
    .prepare('SELECT id, username, full_name, role, is_active FROM users ORDER BY id')
    .all() as UserRecord[];
}

export function login(username: string, password: string): UserRecord {
  const row = getDb()
    .prepare('SELECT * FROM users WHERE username = ? AND is_active = 1')
    .get(username.trim()) as any;

  if (!row) throw new Error('Invalid username or password.');
  const ok = bcrypt.compareSync(password, row.password_hash);
  if (!ok) throw new Error('Invalid username or password.');

  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name,
    role: row.role,
    is_active: row.is_active,
  };
}

// Simple permission map referenced by both main-process guards and the
// renderer UI (to hide buttons the current role can't use).
export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  admin: ['*'],
  accountant: ['accounts', 'expenses', 'payments', 'reports', 'invoices', 'quotations'],
  staff: ['orders', 'customers', 'production', 'inventory'],
};

export function canAccess(role: Role, area: string): boolean {
  const perms = ROLE_PERMISSIONS[role];
  return perms.includes('*') || perms.includes(area);
}

// --- Session tracking ---
// The renderer has no persistent "who's logged in" concept on the main-
// process side by default (each IPC call is otherwise anonymous), so we
// track the current session here, set on successful login and cleared on
// logout. This lets IPC handlers enforce role permissions server-side
// rather than trusting the renderer to hide buttons.
let currentSession: UserRecord | null = null;

export function setSession(user: UserRecord) {
  currentSession = user;
}

export function clearSession() {
  currentSession = null;
}

export function getSession(): UserRecord | null {
  return currentSession;
}

function requireSession(): UserRecord {
  if (!currentSession) throw new Error('You must be signed in to perform this action.');
  return currentSession;
}

/**
 * Minimal "must be signed in" guard, exported for reuse by handlers that
 * don't need a specific role — just proof someone is logged in. Found
 * during the Phase 8 final security audit: Customers/Suppliers/Products/
 * Categories create+update had NO guard at all (not even this one),
 * meaning any IPC call to those channels would succeed regardless of
 * session state. Fixed by wiring this into all 8 of those handlers.
 */
export function requireAuthenticated() {
  requireSession();
}

/** Admin and Staff can create/edit orders (operational fields). Accountant is view-only on orders. */
export function requireOrderEdit() {
  const user = requireSession();
  if (user.role !== 'admin' && user.role !== 'staff') {
    throw new Error('Your role does not have permission to create or edit orders.');
  }
}

/** Admin and Accountant can add/edit/delete order costs (financial data). Staff cannot. */
export function requireCostingEdit() {
  const user = requireSession();
  if (user.role !== 'admin' && user.role !== 'accountant') {
    throw new Error('Your role does not have permission to edit order costing.');
  }
}

/**
 * Admin and Accountant own financial records (expenses, payments,
 * allocations, receivables/payables). Same rule as order costing — kept as
 * a distinctly-named export so Phase 4 call sites read clearly even though
 * the underlying rule is identical today.
 */
export const requireFinanceEdit = requireCostingEdit;

/**
 * Inventory movements are physical stock records, not money — Admin, Staff,
 * and Accountant can all record them (matches "Staff: limited inventory
 * access" meaning Staff DOES have inventory access, just not full admin
 * rights elsewhere). Any signed-in role may record a movement; only having
 * no session at all is rejected.
 */
export function requireInventoryEdit() {
  requireSession();
}

/**
 * Production and Shipment operational actions (create, edit, stage
 * updates, completions, dispatch, cancel-dispatched) follow the same rule
 * as Order edits — Admin or Staff. Viewing is open to any signed-in role.
 */
export function requireProductionEdit() {
  const user = requireSession();
  if (user.role !== 'admin' && user.role !== 'staff') {
    throw new Error('Your role does not have permission to modify production records.');
  }
}

export function requireShipmentEdit() {
  const user = requireSession();
  if (user.role !== 'admin' && user.role !== 'staff') {
    throw new Error('Your role does not have permission to modify shipments.');
  }
}

/**
 * Quotations, Proforma/Commercial Invoices, and Packing Lists are
 * customer-facing commercial documents — same operational rule as Orders/
 * Production/Shipments (Admin or Staff). Viewing is open to any signed-in
 * role.
 */
export function requireDocumentEdit() {
  const user = requireSession();
  if (user.role !== 'admin' && user.role !== 'staff') {
    throw new Error('Your role does not have permission to create or edit this document.');
  }
}

/**
 * Dashboard + operational reports (Orders/Production/Inventory/Shipment)
 * are open to any signed-in role — same visibility as the underlying
 * screens they summarize.
 */
export function requireReportView() {
  requireSession();
}

/**
 * Sales/Payments/Receivables/Expense/Profit reports expose financial
 * figures — restricted to Admin/Accountant, matching the existing
 * Phase 4 precedent that accountants (not general Staff) are the
 * finance-data owners. This is a new READ-level restriction scoped only
 * to these new report endpoints — it does not retroactively lock down
 * the existing Orders/Payments list/get screens.
 */
export function requireFinancialReportView() {
  const user = requireSession();
  if (user.role !== 'admin' && user.role !== 'accountant') {
    throw new Error('Your role does not have permission to view financial reports.');
  }
}

export function requireReportExport() {
  const user = requireSession();
  if (user.role !== 'admin' && user.role !== 'accountant') {
    throw new Error('Your role does not have permission to export reports.');
  }
}

/** License management (create/activate/suspend/delete license records) is Admin-only — the most privileged operation in the app, since it controls whether the software runs at all. */
export function requireAdmin() {
  const user = requireSession();
  if (user.role !== 'admin') {
    throw new Error('Only an administrator can perform this action.');
  }
}
