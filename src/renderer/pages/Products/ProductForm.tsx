import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import type { ProductRecord, ProductCategoryRecord, SupplierRecord } from '../../api';
import { displayToCents } from '../../lib/money';

const STANDARD_UNITS = ['Piece', 'Pair', 'Set', 'Dozen', 'KG', 'Meter', 'Box', 'Carton'];
const CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP', 'AED'];

export default function ProductForm({
  initial, categories, onClose, onSaved,
}: { initial: ProductRecord | null; categories: ProductCategoryRecord[]; onClose: () => void; onSaved: () => void }) {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [useCustomUnit, setUseCustomUnit] = useState(!!initial?.unit && !STANDARD_UNITS.includes(initial.unit));

  const [form, setForm] = useState({
    product_name: initial?.product_name ?? '',
    sku: initial?.sku ?? '',
    category_id: initial?.category_id ? String(initial.category_id) : '',
    description: initial?.description ?? '',
    unit: initial?.unit ?? 'Piece',
    cost_price: initial ? ((initial.cost_price_cents ?? 0) / 100).toString() : '',
    selling_price: initial ? ((initial.selling_price_cents ?? 0) / 100).toString() : '',
    currency: initial?.currency ?? 'USD',
    minimum_stock: initial ? String(initial.minimum_stock ?? 0) : '0',
    supplier_id: initial?.supplier_id ? String(initial.supplier_id) : '',
    notes: initial?.notes ?? '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.suppliers.list({ status: 'active' }).then(setSuppliers).catch(() => {});
  }, []);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.product_name.trim()) return setError('Product Name is required.');
    if (!form.sku.trim()) return setError('SKU is required.');
    if (!form.unit.trim()) return setError('Unit is required.');

    setSaving(true);
    const payload = {
      product_name: form.product_name,
      sku: form.sku,
      category_id: form.category_id ? Number(form.category_id) : null,
      description: form.description,
      unit: form.unit,
      cost_price_cents: displayToCents(form.cost_price || '0'),
      selling_price_cents: displayToCents(form.selling_price || '0'),
      currency: form.currency,
      minimum_stock: Number(form.minimum_stock) || 0,
      supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
      notes: form.notes,
    };
    try {
      if (initial) await window.api.products.update(initial.id, payload);
      else await window.api.products.create(payload);
      onSaved();
    } catch (e: any) {
      // Surfaces the friendly "SKU already exists" message from the main process directly.
      setError(e.message || 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit Product' : 'Add Product'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Product Name *">
            <input className="input" value={form.product_name} onChange={(e) => set('product_name', e.target.value)} autoFocus />
          </Field>
          <Field label="SKU *">
            <input className="input font-mono" value={form.sku} onChange={(e) => set('sku', e.target.value.toUpperCase())} placeholder="e.g. BOX-GLV-012" />
          </Field>
          <Field label="Category *">
            <select className="input" value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
              <option value="">Select category…</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Unit *">
            {useCustomUnit ? (
              <div className="flex gap-2">
                <input className="input" value={form.unit} onChange={(e) => set('unit', e.target.value)} />
                <button type="button" onClick={() => { setUseCustomUnit(false); set('unit', 'Piece'); }} className="text-xs text-brand-600 whitespace-nowrap">Use standard</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <select className="input" value={form.unit} onChange={(e) => set('unit', e.target.value)}>
                  {STANDARD_UNITS.map((u) => <option key={u}>{u}</option>)}
                </select>
                <button type="button" onClick={() => { setUseCustomUnit(true); set('unit', ''); }} className="text-xs text-brand-600 whitespace-nowrap">Custom</button>
              </div>
            )}
          </Field>
          <Field label="Currency">
            <select className="input" value={form.currency} onChange={(e) => set('currency', e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Cost Price">
            <input className="input" type="number" min="0" step="0.01" value={form.cost_price} onChange={(e) => set('cost_price', e.target.value)} />
          </Field>
          <Field label="Selling Price">
            <input className="input" type="number" min="0" step="0.01" value={form.selling_price} onChange={(e) => set('selling_price', e.target.value)} />
          </Field>
          <Field label="Minimum Stock">
            <input className="input" type="number" min="0" value={form.minimum_stock} onChange={(e) => set('minimum_stock', e.target.value)} />
          </Field>
          <Field label="Supplier">
            <select className="input" value={form.supplier_id} onChange={(e) => set('supplier_id', e.target.value)}>
              <option value="">None</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.company_name}</option>)}
            </select>
          </Field>
          <Field label="Description" full>
            <textarea className="input" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} />
          </Field>
          <Field label="Notes" full>
            <textarea className="input" rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">
            {saving ? 'Saving…' : initial ? 'Save Changes' : 'Add Product'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`block ${full ? 'col-span-2' : ''}`}>
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
