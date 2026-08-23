import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import type { ExpenseRecord, SupplierRecord, OrderRecord } from '../../api';
import { displayToCents } from '../../lib/money';

const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'AED'];
const PAYMENT_METHODS = ['cash', 'bank_transfer', 'cheque', 'card', 'other'];

export default function ExpenseForm({
  initial, onClose, onSaved,
}: { initial: ExpenseRecord | null; onClose: () => void; onSaved: () => void }) {
  const [categories, setCategories] = useState<string[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    expense_date: initial?.expense_date ?? new Date().toISOString().slice(0, 10),
    category: initial?.category ?? '',
    description: initial?.description ?? '',
    amount: initial ? (initial.amount_cents / 100).toString() : '',
    currency: initial?.currency ?? 'PKR',
    exchange_rate: initial ? String(initial.exchange_rate) : '1',
    payment_method: initial?.payment_method ?? 'cash',
    payee: initial?.payee ?? '',
    supplier_id: initial?.supplier_id ? String(initial.supplier_id) : '',
    order_id: initial?.order_id ? String(initial.order_id) : '',
    due_date: initial?.due_date ?? '',
    notes: initial?.notes ?? '',
  });

  useEffect(() => {
    window.api.expenseCategories.list().then((cats) => {
      const names = cats.map((c) => c.name);
      setCategories(names);
      if (initial && !names.includes(initial.category)) setUseCustomCategory(true);
    }).catch(() => {});
    window.api.suppliers.list({ status: 'active' }).then(setSuppliers).catch(() => {});
    window.api.orders.list({ status: 'all' }).then(setOrders).catch(() => {});
  }, []); // eslint-disable-line

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleCurrencyChange(currency: string) {
    set('currency', currency);
    if (currency === 'PKR') { set('exchange_rate', '1'); return; }
    try {
      const latest = await window.api.exchangeRates.latest(currency);
      if (latest) set('exchange_rate', String(latest));
    } catch { /* no rate on file yet — user enters manually */ }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.category.trim()) return setError('Category is required.');
    if (!form.expense_date) return setError('Date is required.');
    if (!form.amount || Number(form.amount) <= 0) return setError('Amount must be greater than zero.');

    setSaving(true);
    const payload = {
      expense_date: form.expense_date,
      category: form.category.trim(),
      description: form.description,
      amount_cents: displayToCents(form.amount),
      currency: form.currency,
      exchange_rate: Number(form.exchange_rate) || 1,
      payment_method: form.payment_method,
      payee: form.payee,
      supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
      order_id: form.order_id ? Number(form.order_id) : null,
      due_date: form.due_date || null,
      notes: form.notes,
    };
    try {
      if (initial) await window.api.expenses.update(initial.id, payload);
      else await window.api.expenses.create(payload);
      onSaved();
    } catch (e: any) {
      setError(e.message || 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit Expense' : 'Add Expense'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="grid grid-cols-3 gap-4">
          <Field label="Date *">
            <input className="input" type="date" value={form.expense_date} onChange={(e) => set('expense_date', e.target.value)} />
          </Field>
          <Field label="Category *">
            {useCustomCategory ? (
              <div className="flex gap-1">
                <input className="input" value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="Custom category" />
                <button type="button" onClick={() => setUseCustomCategory(false)} className="text-xs text-brand-600 whitespace-nowrap">Standard</button>
              </div>
            ) : (
              <div className="flex gap-1">
                <select className="input" value={form.category} onChange={(e) => set('category', e.target.value)}>
                  <option value="">Select…</option>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <button type="button" onClick={() => setUseCustomCategory(true)} className="text-xs text-brand-600 whitespace-nowrap">Custom</button>
              </div>
            )}
          </Field>
          <Field label="Payment Method">
            <select className="input" value={form.payment_method} onChange={(e) => set('payment_method', e.target.value)}>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m.replace('_', ' ')}</option>)}
            </select>
          </Field>
          <Field label="Description" >
            <input className="input" value={form.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <Field label="Payee (free text)">
            <input className="input" value={form.payee} onChange={(e) => set('payee', e.target.value)} placeholder="Only if not linking a supplier" />
          </Field>
          <Field label="Supplier">
            <select className="input" value={form.supplier_id} onChange={(e) => set('supplier_id', e.target.value)}>
              <option value="">No supplier link</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.company_name}</option>)}
            </select>
          </Field>
          <Field label="Currency">
            <select className="input" value={form.currency} onChange={(e) => handleCurrencyChange(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label={`Amount (${form.currency})`}>
            <input className="input" type="number" min="0" step="0.01" value={form.amount} onChange={(e) => set('amount', e.target.value)} />
          </Field>
          {form.currency !== 'PKR' && (
            <Field label="Exchange Rate to PKR">
              <input className="input" type="number" min="0" step="0.0001" value={form.exchange_rate} onChange={(e) => set('exchange_rate', e.target.value)} />
            </Field>
          )}
          <Field label="Related Order (optional)">
            <select className="input" value={form.order_id} onChange={(e) => set('order_id', e.target.value)}>
              <option value="">No order link</option>
              {orders.map((o) => <option key={o.id} value={o.id}>{o.order_number} — {o.customer_name}</option>)}
            </select>
          </Field>
          <Field label="Due Date (for payables tracking)">
            <input className="input" type="date" value={form.due_date} onChange={(e) => set('due_date', e.target.value)} />
          </Field>
          <Field label="Notes" full>
            <textarea className="input" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
        {form.order_id && (
          <div className="text-xs bg-amber-50 border border-amber-100 text-amber-800 rounded-lg px-3 py-2">
            This expense references an order for record-keeping only. It will not be added to that order's
            Costing tab or affect its profit — enter it there separately if it should count toward that
            order's cost.
          </div>
        )}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">
            {saving ? 'Saving…' : initial ? 'Save Changes' : 'Add Expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`block ${full ? 'col-span-3' : ''}`}>
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
