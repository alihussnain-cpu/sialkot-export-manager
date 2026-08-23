import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import type { QuotationRecord, OrderRecord } from '../../api';

export default function ProformaCreateModal({ onClose, onSaved }: { onClose: () => void; onSaved: (id: number) => void }) {
  const [source, setSource] = useState<'quotation' | 'order'>('order');
  const [quotations, setQuotations] = useState<QuotationRecord[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [sourceId, setSourceId] = useState('');
  const [proformaDate, setProformaDate] = useState(new Date().toISOString().slice(0, 10));
  const [incoterm, setIncoterm] = useState('FOB');
  const [bankName, setBankName] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.quotations.list({ status: 'accepted' }).then(setQuotations).catch(() => {});
    window.api.orders.list({ status: 'all' }).then(setOrders).catch(() => {});
    window.api.company.get().then((c) => { if (c) { setBankName(c.bank_name ?? ''); setBankAccount(c.bank_account ?? ''); } });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!sourceId) return setError(`Please select a ${source}.`);
    setSaving(true);
    try {
      const result = await window.api.proforma.create({
        [source === 'quotation' ? 'quotation_id' : 'order_id']: Number(sourceId),
        proforma_date: proformaDate, incoterm, bank_name: bankName, bank_account: bankAccount, notes,
      });
      onSaved(result.id);
    } catch (e: any) {
      setError(e.message || 'Failed to create proforma invoice.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="New Proforma Invoice" onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="flex gap-2">
          <button type="button" onClick={() => { setSource('order'); setSourceId(''); }} className={`flex-1 py-2 rounded-lg text-sm font-medium ${source === 'order' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600'}`}>From Order</button>
          <button type="button" onClick={() => { setSource('quotation'); setSourceId(''); }} className={`flex-1 py-2 rounded-lg text-sm font-medium ${source === 'quotation' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600'}`}>From Accepted Quotation</button>
        </div>
        <Field label={source === 'order' ? 'Order *' : 'Quotation *'}>
          <select className="input" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
            <option value="">Select…</option>
            {source === 'order'
              ? orders.map((o) => <option key={o.id} value={o.id}>{o.order_number} — {o.customer_name}</option>)
              : quotations.map((q) => <option key={q.id} value={q.id}>{q.quotation_number} — {q.customer_name}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Proforma Date"><input className="input" type="date" value={proformaDate} onChange={(e) => setProformaDate(e.target.value)} /></Field>
          <Field label="Incoterm"><input className="input" value={incoterm} onChange={(e) => setIncoterm(e.target.value)} /></Field>
          <Field label="Bank Name"><input className="input" value={bankName} onChange={(e) => setBankName(e.target.value)} /></Field>
          <Field label="Bank Account / IBAN"><input className="input" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} /></Field>
        </div>
        <Field label="Notes"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Creating…' : 'Create Proforma Invoice'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>{children}</label>;
}
