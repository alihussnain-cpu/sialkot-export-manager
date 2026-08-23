import { useState } from 'react';
import Modal from '../../components/Modal';
import type { CustomerRecord } from '../../api';
import { displayToCents } from '../../lib/money';

const CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP', 'AED'];

export default function CustomerForm({
  initial, onClose, onSaved,
}: { initial: CustomerRecord | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    company_name: initial?.company_name ?? '',
    contact_person: initial?.contact_person ?? '',
    country: initial?.country ?? 'Pakistan',
    city: initial?.city ?? '',
    address: initial?.address ?? '',
    phone: initial?.phone ?? '',
    whatsapp: initial?.whatsapp ?? '',
    email: initial?.email ?? '',
    website: initial?.website ?? '',
    currency: initial?.currency ?? 'USD',
    payment_terms: initial?.payment_terms ?? '',
    credit_limit: initial ? ((initial.credit_limit_cents ?? 0) / 100).toString() : '',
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
    if (!form.country.trim()) return setError('Country is required.');

    setSaving(true);
    const payload = {
      ...form,
      credit_limit_cents: form.credit_limit ? displayToCents(form.credit_limit) : 0,
    };
    try {
      if (initial) {
        await window.api.customers.update(initial.id, payload);
      } else {
        await window.api.customers.create(payload);
      }
      onSaved();
    } catch (e: any) {
      setError(e.message || 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? 'Edit Customer' : 'Add Customer'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Company Name *">
            <input className="input" value={form.company_name} onChange={(e) => set('company_name', e.target.value)} autoFocus />
          </Field>
          <Field label="Contact Person">
            <input className="input" value={form.contact_person} onChange={(e) => set('contact_person', e.target.value)} />
          </Field>
          <Field label="Country *">
            <input className="input" value={form.country} onChange={(e) => set('country', e.target.value)} />
          </Field>
          <Field label="City">
            <input className="input" value={form.city} onChange={(e) => set('city', e.target.value)} />
          </Field>
          <Field label="Address" full>
            <input className="input" value={form.address} onChange={(e) => set('address', e.target.value)} />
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
          <Field label="Currency">
            <select className="input" value={form.currency} onChange={(e) => set('currency', e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Payment Terms">
            <input className="input" placeholder="e.g. 30% advance, 70% on shipment" value={form.payment_terms} onChange={(e) => set('payment_terms', e.target.value)} />
          </Field>
          <Field label={`Credit Limit (${form.currency})`}>
            <input className="input" type="number" min="0" step="0.01" value={form.credit_limit} onChange={(e) => set('credit_limit', e.target.value)} />
          </Field>
          <Field label="Notes" full>
            <textarea className="input" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">
            {saving ? 'Saving…' : initial ? 'Save Changes' : 'Add Customer'}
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
