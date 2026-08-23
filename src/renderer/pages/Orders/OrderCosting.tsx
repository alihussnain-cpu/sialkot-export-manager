import { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, X, Check } from 'lucide-react';
import type { OrderCostingSummary, SupplierRecord } from '../../api';
import { centsToDisplay, displayToCents } from '../../lib/money';
import { COST_TYPES, COST_TYPE_LABELS } from '../../../shared/order-constants';
import EmptyState from '../../components/EmptyState';

const CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP', 'AED'];

interface CostFormState {
  costType: string;
  customType: string;
  useCustomType: boolean;
  description: string;
  amount: string;
  currency: string;
  exchangeRate: string;
  expenseDate: string;
  supplierId: string;
  payee: string;
  notes: string;
}

function blankForm(orderCurrency: string): CostFormState {
  return {
    costType: COST_TYPES[0], customType: '', useCustomType: false, description: '', amount: '',
    currency: orderCurrency, exchangeRate: '1', expenseDate: new Date().toISOString().slice(0, 10),
    supplierId: '', payee: '', notes: '',
  };
}

export default function OrderCosting({ orderId, currency }: { orderId: number; currency: string }) {
  const [summary, setSummary] = useState<OrderCostingSummary | null>(null);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [error, setError] = useState('');
  const [form, setForm] = useState<CostFormState>(blankForm(currency));
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  async function load() {
    try {
      setSummary(await window.api.orderCosts.summary(orderId));
    } catch (e: any) {
      setError(e.message || 'Failed to load costing.');
    }
  }
  useEffect(() => {
    load();
    window.api.suppliers.list({ status: 'active' }).then(setSuppliers).catch(() => {});
  }, [orderId]); // eslint-disable-line

  function resetForm() { setForm(blankForm(currency)); setEditingId(null); }

  function startEdit(c: any) {
    const isStandard = (COST_TYPES as readonly string[]).includes(c.cost_type);
    setForm({
      costType: isStandard ? c.cost_type : COST_TYPES[COST_TYPES.length - 1],
      customType: isStandard ? '' : c.cost_type,
      useCustomType: !isStandard,
      description: c.description ?? '',
      amount: (c.amount_cents / 100).toString(),
      currency: c.currency,
      exchangeRate: String(c.exchange_rate ?? 1),
      expenseDate: c.expense_date,
      supplierId: c.supplier_id ? String(c.supplier_id) : '',
      payee: c.payee ?? '',
      notes: c.notes ?? '',
    });
    setEditingId(c.id);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const costType = form.useCustomType ? form.customType.trim() : form.costType;
    if (!costType) return setError('Enter a cost category.');
    if (!form.amount || Number(form.amount) <= 0) return setError('Enter a cost amount greater than zero.');
    if (form.currency !== currency && (!form.exchangeRate || Number(form.exchangeRate) <= 0)) {
      return setError(`Enter a valid exchange rate to convert ${form.currency} to ${currency}.`);
    }

    setSaving(true);
    const payload = {
      cost_type: costType,
      description: form.description || undefined,
      amount_cents: displayToCents(form.amount),
      currency: form.currency,
      exchange_rate: Number(form.exchangeRate) || 1,
      expense_date: form.expenseDate,
      supplier_id: form.supplierId ? Number(form.supplierId) : null,
      payee: form.payee || undefined,
      notes: form.notes || undefined,
    };
    try {
      if (editingId) await window.api.orderCosts.update(editingId, payload);
      else await window.api.orderCosts.add(orderId, payload);
      resetForm();
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to save cost.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(costId: number) {
    try {
      await window.api.orderCosts.delete(costId);
      if (editingId === costId) resetForm();
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to remove cost.');
    }
  }

  if (!summary) return <div className="text-gray-400 text-sm">Loading…</div>;

  const marginColor = summary.margin_percent >= 20 ? 'text-green-600' : summary.margin_percent >= 0 ? 'text-amber-600' : 'text-red-600';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-4 gap-4">
        <Stat label="Revenue" value={centsToDisplay(summary.revenue_cents, currency)} />
        <Stat label="Total Cost" value={centsToDisplay(summary.total_cost_cents, currency)} />
        <Stat label="Estimated Profit" value={centsToDisplay(summary.profit_cents, currency)} valueClass={summary.profit_cents >= 0 ? 'text-green-600' : 'text-red-600'} />
        <Stat label="Profit Margin" value={`${summary.margin_percent.toFixed(2)}%`} valueClass={marginColor} />
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Stat label={`Revenue / Unit (${summary.total_quantity} units)`} value={centsToDisplay(Math.round(summary.revenue_per_unit_cents), currency)} small />
        <Stat label="Cost / Unit" value={centsToDisplay(Math.round(summary.cost_per_unit_cents), currency)} small />
        <Stat label="Profit / Unit" value={centsToDisplay(Math.round(summary.profit_per_unit_cents), currency)} small valueClass={summary.profit_per_unit_cents >= 0 ? 'text-green-600' : 'text-red-600'} />
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <form onSubmit={handleSubmit} className="bg-white border rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-medium text-gray-700">{editingId ? 'Edit Cost' : 'Add Cost'}</span>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-xs text-gray-400 hover:text-gray-600 flex items-center gap-1">
              <X size={13} /> Cancel edit
            </button>
          )}
        </div>
        <div className="grid grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
            {form.useCustomType ? (
              <div className="flex gap-1">
                <input className="input" value={form.customType} onChange={(e) => setForm({ ...form, customType: e.target.value })} placeholder="Custom category" />
                <button type="button" onClick={() => setForm({ ...form, useCustomType: false })} className="text-xs text-brand-600 whitespace-nowrap">Standard</button>
              </div>
            ) : (
              <div className="flex gap-1">
                <select className="input" value={form.costType} onChange={(e) => setForm({ ...form, costType: e.target.value })}>
                  {COST_TYPES.map((t) => <option key={t} value={t}>{COST_TYPE_LABELS[t]}</option>)}
                </select>
                <button type="button" onClick={() => setForm({ ...form, useCustomType: true })} className="text-xs text-brand-600 whitespace-nowrap">Custom</button>
              </div>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
            <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Optional note" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Date</label>
            <input className="input" type="date" value={form.expenseDate} onChange={(e) => setForm({ ...form, expenseDate: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Supplier / Payee</label>
            <select className="input mb-1" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
              <option value="">No supplier link</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.company_name}</option>)}
            </select>
            <input className="input" placeholder="Or free-text payee" value={form.payee} onChange={(e) => setForm({ ...form, payee: e.target.value })} />
          </div>
        </div>
        <div className="grid grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Currency</label>
            <select className="input" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Amount ({form.currency})</label>
            <input className="input" type="number" min="0" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </div>
          {form.currency !== currency && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Exchange Rate to {currency}</label>
              <input className="input" type="number" min="0" step="0.0001" value={form.exchangeRate} onChange={(e) => setForm({ ...form, exchangeRate: e.target.value })} />
            </div>
          )}
          <div className="col-span-1">
            <button type="submit" disabled={saving} className="btn-primary w-full flex items-center justify-center gap-1">
              {editingId ? <Check size={15} /> : <Plus size={15} />} {saving ? 'Saving…' : editingId ? 'Save' : 'Add Cost'}
            </button>
          </div>
        </div>
      </form>

      {summary.costs.length === 0 ? (
        <EmptyState title="No costs recorded yet" description="Add raw material, labour, packaging, and other costs to calculate this order's real profit." />
      ) : (
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Type</th>
                <th className="text-left px-4 py-2">Description</th>
                <th className="text-left px-4 py-2">Date</th>
                <th className="text-left px-4 py-2">Payee</th>
                <th className="text-right px-4 py-2">Amount</th>
                <th className="text-right px-4 py-2">In {currency}</th>
                <th className="w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {summary.costs.map((c: any) => (
                <tr key={c.id}>
                  <td className="px-4 py-2">{COST_TYPE_LABELS[c.cost_type] ?? c.cost_type}</td>
                  <td className="px-4 py-2 text-gray-500">{c.description || '—'}</td>
                  <td className="px-4 py-2 text-gray-500">{c.expense_date ? new Date(c.expense_date).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-2 text-gray-500">{c.supplier_name || c.payee || '—'}</td>
                  <td className="px-4 py-2 text-right">
                    {centsToDisplay(c.amount_cents, c.currency)}
                    {c.currency !== currency && <span className="text-gray-400"> @{c.exchange_rate}</span>}
                  </td>
                  <td className="px-4 py-2 text-right font-medium">{centsToDisplay(c.converted_amount_cents, currency)}</td>
                  <td className="px-4 py-2">
                    <div className="flex gap-2 text-gray-300">
                      <button onClick={() => startEdit(c)} className="hover:text-brand-600"><Pencil size={14} /></button>
                      <button onClick={() => handleDelete(c.id)} className="hover:text-red-500"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t font-semibold">
                <td className="px-4 py-2" colSpan={5}>Total Cost (in {currency})</td>
                <td className="px-4 py-2 text-right">{centsToDisplay(summary.total_cost_cents, currency)}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, valueClass, small }: { label: string; value: string; valueClass?: string; small?: boolean }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`${small ? 'text-base' : 'text-lg'} font-bold mt-1 ${valueClass ?? 'text-gray-800'}`}>{value}</div>
    </div>
  );
}
