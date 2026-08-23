import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import type { ShipmentRecord } from '../../api';

interface PkgItemRow { shipment_item_id: string; quantity: string }
interface PkgRow { package_type: string; dimensions: string; net_weight: string; gross_weight: string; items: PkgItemRow[] }
const emptyPkg = (): PkgRow => ({ package_type: 'Carton', dimensions: '', net_weight: '', gross_weight: '', items: [{ shipment_item_id: '', quantity: '' }] });

export default function PackingListCreateModal({ onClose, onSaved }: { onClose: () => void; onSaved: (id: number) => void }) {
  const [shipments, setShipments] = useState<ShipmentRecord[]>([]);
  const [shipmentId, setShipmentId] = useState('');
  const [preview, setPreview] = useState<ShipmentRecord | null>(null);
  const [packingDate, setPackingDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [packages, setPackages] = useState<PkgRow[]>([emptyPkg()]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.shipments.list({}).then((all) => setShipments(all.filter((s) => ['in_transit', 'arrived', 'delivered', 'booked', 'ready'].includes(s.status)))).catch(() => {});
  }, []);
  useEffect(() => {
    if (!shipmentId) { setPreview(null); return; }
    window.api.shipments.get(Number(shipmentId)).then(setPreview).catch(() => {});
  }, [shipmentId]);

  function addPackage() { setPackages((prev) => [...prev, emptyPkg()]); }
  function removePackage(idx: number) { setPackages((prev) => prev.filter((_, i) => i !== idx)); }
  function addItemRow(pkgIdx: number) {
    setPackages((prev) => prev.map((p, i) => i === pkgIdx ? { ...p, items: [...p.items, { shipment_item_id: '', quantity: '' }] } : p));
  }
  function updatePkg(pkgIdx: number, patch: Partial<PkgRow>) { setPackages((prev) => prev.map((p, i) => i === pkgIdx ? { ...p, ...patch } : p)); }
  function updateItem(pkgIdx: number, itemIdx: number, patch: Partial<PkgItemRow>) {
    setPackages((prev) => prev.map((p, i) => i === pkgIdx ? { ...p, items: p.items.map((it, j) => j === itemIdx ? { ...it, ...patch } : it) } : p));
  }
  function removeItemRow(pkgIdx: number, itemIdx: number) {
    setPackages((prev) => prev.map((p, i) => i === pkgIdx ? { ...p, items: p.items.filter((_, j) => j !== itemIdx) } : p));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!shipmentId) return setError('Please select a shipment.');
    setSaving(true);
    try {
      const result = await window.api.packingLists.create({
        shipment_id: Number(shipmentId), packing_date: packingDate, notes,
        packages: packages.map((p) => ({
          package_type: p.package_type, dimensions: p.dimensions,
          net_weight: p.net_weight ? Number(p.net_weight) : undefined, gross_weight: p.gross_weight ? Number(p.gross_weight) : undefined,
          items: p.items.filter((it) => it.shipment_item_id && it.quantity).map((it) => ({ shipment_item_id: Number(it.shipment_item_id), quantity: Number(it.quantity) })),
        })).filter((p) => p.items.length > 0),
      });
      onSaved(result.id);
    } catch (e: any) {
      setError(e.message || 'Failed to create packing list.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="New Packing List" onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="grid grid-cols-2 gap-4">
          <Field label="Shipment *">
            <select className="input" value={shipmentId} onChange={(e) => setShipmentId(e.target.value)}>
              <option value="">Select shipment…</option>
              {shipments.map((s) => <option key={s.id} value={s.id}>{s.shipment_number} — {s.customer_name}</option>)}
            </select>
          </Field>
          <Field label="Packing Date"><input className="input" type="date" value={packingDate} onChange={(e) => setPackingDate(e.target.value)} /></Field>
        </div>

        {preview && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">Cartons / Packages</span>
              <button type="button" onClick={addPackage} className="text-xs text-brand-600 flex items-center gap-1"><Plus size={14} /> Add Package</button>
            </div>
            {packages.map((pkg, pkgIdx) => (
              <div key={pkgIdx} className="border rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-gray-500">Package {pkgIdx + 1}</span>
                  {packages.length > 1 && <button type="button" onClick={() => removePackage(pkgIdx)} className="text-gray-300 hover:text-red-500"><Trash2 size={14} /></button>}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <input className="input py-1" placeholder="Type (Carton)" value={pkg.package_type} onChange={(e) => updatePkg(pkgIdx, { package_type: e.target.value })} />
                  <input className="input py-1" placeholder="Dimensions" value={pkg.dimensions} onChange={(e) => updatePkg(pkgIdx, { dimensions: e.target.value })} />
                  <input className="input py-1" type="number" min="0" step="0.01" placeholder="Net wt (kg)" value={pkg.net_weight} onChange={(e) => updatePkg(pkgIdx, { net_weight: e.target.value })} />
                  <input className="input py-1" type="number" min="0" step="0.01" placeholder="Gross wt (kg)" value={pkg.gross_weight} onChange={(e) => updatePkg(pkgIdx, { gross_weight: e.target.value })} />
                </div>
                {pkg.items.map((it, itemIdx) => (
                  <div key={itemIdx} className="flex gap-2">
                    <select className="input py-1 flex-1" value={it.shipment_item_id} onChange={(e) => updateItem(pkgIdx, itemIdx, { shipment_item_id: e.target.value })}>
                      <option value="">Select product…</option>
                      {(preview.items ?? []).map((si: any) => <option key={si.id} value={si.id}>{si.product_name} (shipped {si.quantity})</option>)}
                    </select>
                    <input className="input py-1 w-24 text-right" type="number" min="0" step="any" placeholder="Qty" value={it.quantity} onChange={(e) => updateItem(pkgIdx, itemIdx, { quantity: e.target.value })} />
                    <button type="button" onClick={() => removeItemRow(pkgIdx, itemIdx)} className="text-gray-300 hover:text-red-500"><Trash2 size={14} /></button>
                  </div>
                ))}
                <button type="button" onClick={() => addItemRow(pkgIdx)} className="text-xs text-brand-600">+ Add product to this package</button>
              </div>
            ))}
          </div>
        )}

        <Field label="Notes"><textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Creating…' : 'Create Packing List'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>{children}</label>;
}
