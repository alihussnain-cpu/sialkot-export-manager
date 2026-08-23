import { useEffect, useState } from 'react';
import Modal from '../../components/Modal';
import type { ProductRecord } from '../../api';
import { MOVEMENT_TYPES, MOVEMENT_TYPE_LABELS } from '../../../shared/finance-constants';

export default function MovementForm({
  presetProductId, onClose, onSaved,
}: { presetProductId?: number; onClose: () => void; onSaved: () => void }) {
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [productId, setProductId] = useState(presetProductId ? String(presetProductId) : '');
  const [movementType, setMovementType] = useState('stock_in');
  const [movementDate, setMovementDate] = useState(new Date().toISOString().slice(0, 10));
  const [quantity, setQuantity] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.products.list({ status: 'active' }).then(setProducts).catch(() => {});
  }, []);

  const selectedProduct = products.find((p) => p.id === Number(productId));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!productId) return setError('Please select a product.');
    if (!quantity || Number(quantity) <= 0) return setError('Quantity must be greater than zero.');

    setSaving(true);
    try {
      await window.api.inventory.recordMovement({
        product_id: Number(productId),
        movement_date: movementDate,
        movement_type: movementType,
        quantity: Number(quantity),
        reference,
        notes,
      });
      onSaved();
    } catch (e: any) {
      setError(e.message || 'Failed to record movement.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Record Inventory Movement" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <Field label="Product *">
          <select className="input" value={productId} onChange={(e) => setProductId(e.target.value)}>
            <option value="">Select product…</option>
            {products.map((p) => <option key={p.id} value={p.id}>{p.product_name} ({p.sku})</option>)}
          </select>
        </Field>
        {selectedProduct && (
          <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
            Current stock: <span className="font-medium text-gray-700">{selectedProduct.current_stock} {selectedProduct.unit}</span>
          </div>
        )}
        <Field label="Movement Type *">
          <select className="input" value={movementType} onChange={(e) => setMovementType(e.target.value)}>
            {MOVEMENT_TYPES.map((t) => <option key={t} value={t}>{MOVEMENT_TYPE_LABELS[t]}</option>)}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Date">
            <input className="input" type="date" value={movementDate} onChange={(e) => setMovementDate(e.target.value)} />
          </Field>
          <Field label={`Quantity ${selectedProduct ? `(${selectedProduct.unit})` : ''} *`}>
            <input className="input" type="number" min="0" step="any" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </Field>
        </div>
        <Field label="Reference">
          <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="PO number, GRN, reason…" />
        </Field>
        <Field label="Notes">
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Saving…' : 'Record Movement'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
