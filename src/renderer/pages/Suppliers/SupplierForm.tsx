import { useState } from 'react';
import Modal from '../../components/Modal';
import type { SupplierRecord } from '../../api';

const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'AED'];

export default function SupplierForm({
  initial, onClose, onSaved,
}: { initial: SupplierRecord | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    company_name: initial?.company_name ?? '',
    contact_person: initial?.contact_person ?? '',
    phone: initial?.phone ?? '',
    whatsapp: initial?.whatsapp ?? '',
    email: initial?.email ?? '',
    website: initial?.website ?? '',
    address: initial?.address ?? '',
    city: initial?.city ?? '',
    country: initial?.country ?? 'Pakistan',
    material_type: initial?.material_type ?? '',
    payment_terms: initial?.payment_terms ?? '',
    currency: initial?.currency ?? 'PKR',
    notes: initial?.notes ?? '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!form.company_name.trim()) return setError('Company Name is required.');

    setSaving(true);
    try {
      if (initial) await window.api.suppliers.update(initial.id, form);
      else await window.api.suppliers.create(form);
      onSaved();
    } catch (e: any) {
      setError(e.message || 'Failed to save supplier.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit Supplier' : 'Add Supplier'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Company Name *">
            <input className="input" value={form.company_name} onChange={(e) => set('company_name', e.target.value)} autoFocus />
          </Field>
          <Field label="Contact Person">
            <input className="input" value={form.contact_person} onChange={(e) => set('contact_person', e.target.value)} />
          </Field>
          <Field label="Phone">
            <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <Field label="WhatsApp">
            <input className="input" value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} />
          </Field>
          <Field label="Email">
            <input className="input" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Website">
            <input className="input" value={form.website} onChange={(e) => set('website', e.target.value)} />
          </Field>
          <Field label="Address" full>
            <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} />
          </Field>
          <Field label="City">
            <input className="input" value={form.city} onChange={(e) => set('city', e.target.value)} />
          </Field>
          <Field label="Country">
            <input className="input" value={form.country} onChange={(e) => set('country', e.target.value)} />
          </Field>
          <Field label="Material / Product Type">
            <input className="input" placeholder="e.g. Leather, Textile, Packaging" value={form.material_type} onChange={(e) => set('material_type', e.target.value)} />
          </Field>
          <Field label="Currency">
            <select className="input" value={form.currency} onChange={(e) => set('currency', e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Payment Terms" full>
            <input className="input" value={form.payment_terms} onChange={(e) => set('payment_terms', e.target.value)} />
          </Field>
          <Field label="Notes" full>
            <textarea className="input" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">
            {saving ? 'Saving…' : initial ? 'Save Changes' : 'Add Supplier'}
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
