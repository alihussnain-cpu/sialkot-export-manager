import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import type { ShipmentRecord } from '../../api';
import { centsToDisplay, displayToCents } from '../../lib/money';

export default function CommercialInvoiceCreateModal({ onClose, onSaved }: { onClose: () => void; onSaved: (id: number) => void }) {
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [shipmentId, setShipmentId] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [incoterm, setIncoterm] = useState('FOB');
  const [freight, setFreight] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [notes, setNotes] = useState('');
  const [preview, setPreview] = useState<ShipmentRecord | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.shipments.list({}).then((all) => setShipments(all.filter((s) => ['in_transit', 'arrived', 'delivered'].includes(s.status)))).catch(() => {});
  }, []);

  useEffect(() => {
    if (!shipmentId) { setPreview(null); return; }
    window.api.shipments.get(Number(shipmentId)).then(setPreview).catch(() => {});
  }, [shipmentId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!shipmentId) return setError('Please select a shipment.');
    setSaving(true);
    try {
      const result = await window.api.commercialInvoices.create({
        shipment_id: Number(shipmentId), invoice_date: invoiceDate, incoterm,
        freight_cents: displayToCents(freight), other_charges_cents: displayToCents(otherCharges), notes,
      });
      onSaved(result.id);
    } catch (e: any) {
      setError(e.message || 'Failed to create commercial invoice.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="New Commercial Invoice" onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <Field label="Shipment (dispatched shipments only) *">
          <select className="input" value={shipmentId} onChange={(e) => setShipmentId(e.target.value)}>
            <option value="">Select a dispatched shipment…</option>
            {shipments.map((s) => <option key={s.id} value={s.id}>{s.shipment_number} — {s.customer_name} ({s.total_units} units)</option>)}
          </select>
          {shipments.length === 0 && <p className="text-xs text-gray-400 mt-1">No dispatched shipments available yet — a commercial invoice can only be generated once a shipment has actually shipped.</p>}
        </Field>

        {preview && (
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 text-gray-500 uppercase"><tr><th className="text-left px-3 py-1.5">Product</th><th className="text-left px-3 py-1.5">Order</th><th className="text-right px-3 py-1.5">Qty (from shipment)</th></tr></thead>
              <tbody className="divide-y">
                {(preview.items ?? []).map((it: any) => (
                  <tr key={it.id}><td className="px-3 py-1.5">{it.product_name}</td><td className="px-3 py-1.5">{it.order_number}</td><td className="px-3 py-1.5 text-right font-medium">{it.quantity}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="text-[11px] text-gray-400 px-3 py-1.5 bg-gray-50 border-t">Quantities are taken directly from this shipment and cannot be edited here.</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Field label="Invoice Date"><input className="input" type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} /></Field>
          <Field label="Incoterm"><input className="input" value={incoterm} onChange={(e) => setIncoterm(e.target.value)} /></Field>
          <Field label="Freight"><input className="input" type="number" min="0" step="0.01" value={freight} onChange={(e) => setFreight(e.target.value)} /></Field>
          <Field label="Other Charges"><input className="input" type="number" min="0" step="0.01" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} /></Field>
        </div>
        <Field label="Notes"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Creating…' : 'Create Commercial Invoice'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>{children}</label>;
}
