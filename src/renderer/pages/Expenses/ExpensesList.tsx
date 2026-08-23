import { useEffect, useState } from 'react';
import { Plus, Search, Pencil, Archive, ArchiveRestore } from 'lucide-react';
import type { ExpenseRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { centsToDisplay } from '../../lib/money';
import { DATE_FILTER_PRESETS, DATE_FILTER_LABELS } from '../../../shared/finance-constants';
import ExpenseForm from './ExpenseForm';

const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'AED'];

export default function ExpensesList() {
  const [rows, setRows] = useState<ExpenseRecord[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [currency, setCurrency] = useState('');
  const [datePreset, setDatePreset] = useState('');
  const [status, setStatus] = useState<'active' | 'archived' | 'all'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ExpenseRecord | null>(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await window.api.expenses.list({
        search, category: category || undefined, currency: currency || undefined,
        datePreset: datePreset || undefined, status,
      });
      setRows(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load expenses.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    window.api.expenseCategories.list().then((cats) => setCategories(cats.map((c) => c.name))).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [search, category, currency, datePreset, status]); // eslint-disable-line

  async function handleArchiveConfirm() {
    if (!archiveTarget) return;
    try {
      await window.api.expenses.archive(archiveTarget.id, !archiveTarget.is_archived);
      setArchiveTarget(null);
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to update expense.');
      setArchiveTarget(null);
    }
  }

  const totalConverted = rows.reduce((s, r) => s + r.converted_amount_cents, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Expenses</h1>
          <p className="text-sm text-gray-500">Operational business expenses — separate from per-order costing</p>
        </div>
        <button onClick={() => { setEditing(null); setFormOpen(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Add Expense
        </button>
      </div>

      <div className="bg-blue-50 border border-blue-100 text-blue-800 rounded-lg px-3 py-2 text-xs">
        Expenses linked to an order are for record-keeping only — they do <strong>not</strong> affect that
        order's profit calculation. Order profit only ever uses costs entered on the order's own Costing tab.
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search #, description, category, payee…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-40" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="input w-32" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="">All Currencies</option>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select className="input w-40" value={datePreset} onChange={(e) => setDatePreset(e.target.value)}>
          <option value="">All Time</option>
          {DATE_FILTER_PRESETS.filter((p) => p !== 'custom').map((p) => <option key={p} value={p}>{DATE_FILTER_LABELS[p]}</option>)}
        </select>
        <select className="input w-32" value={status} onChange={(e) => setStatus(e.target.value as any)}>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No expenses yet" description="Record your first business expense." actionLabel="+ Add Expense" onAction={() => { setEditing(null); setFormOpen(true); }} />
        ) : (
          <table className="w-full text-sm min-w-[1100px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">#</th>
                <th className="text-left px-4 py-2.5">Date</th>
                <th className="text-left px-4 py-2.5">Category</th>
                <th className="text-left px-4 py-2.5">Description</th>
                <th className="text-left px-4 py-2.5">Payee / Supplier</th>
                <th className="text-left px-4 py-2.5">Order</th>
                <th className="text-right px-4 py-2.5">Amount</th>
                <th className="text-right px-4 py-2.5">In PKR</th>
                <th className="w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((e) => (
                <tr key={e.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-medium text-gray-700">{e.expense_number}</td>
                  <td className="px-4 py-2.5">{new Date(e.expense_date).toLocaleDateString()}</td>
                  <td className="px-4 py-2.5">{e.category}</td>
                  <td className="px-4 py-2.5 text-gray-500">{e.description || '—'}</td>
                  <td className="px-4 py-2.5">{e.supplier_name || e.payee || '—'}</td>
                  <td className="px-4 py-2.5">{e.order_number || '—'}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(e.amount_cents, e.currency)}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{centsToDisplay(e.converted_amount_cents, 'PKR')}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-2 text-gray-400">
                      <button title="Edit" onClick={() => { setEditing(e); setFormOpen(true); }} className="hover:text-brand-600"><Pencil size={14} /></button>
                      <button title={e.is_archived ? 'Restore' : 'Archive'} onClick={() => setArchiveTarget(e)} className="hover:text-red-600">
                        {e.is_archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t font-semibold bg-gray-50">
                <td className="px-4 py-2.5" colSpan={7}>Total (converted to PKR)</td>
                <td className="px-4 py-2.5 text-right">{centsToDisplay(totalConverted, 'PKR')}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {formOpen && (
        <ExpenseForm
          initial={editing}
          onClose={() => setFormOpen(false)}
          onSaved={() => { setFormOpen(false); load(); }}
        />
      )}

      {archiveTarget && (
        <ConfirmDialog
          title={archiveTarget.is_archived ? 'Restore Expense' : 'Archive Expense'}
          message={archiveTarget.is_archived
            ? `Restore expense "${archiveTarget.expense_number}"?`
            : `Are you sure you want to archive expense "${archiveTarget.expense_number}"?`}
          confirmLabel={archiveTarget.is_archived ? 'Restore' : 'Archive'}
          danger={!archiveTarget.is_archived}
          onConfirm={handleArchiveConfirm}
          onCancel={() => setArchiveTarget(null)}
        />
      )}
    </div>
  );
}
