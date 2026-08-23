import { useEffect, useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import type { ProductRecord, InventoryMovementRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import { MOVEMENT_TYPE_LABELS, INBOUND_MOVEMENT_TYPES } from '../../../shared/finance-constants';
import MovementForm from './MovementForm';

export default function ProductInventoryProfile({ productId, onBack }: { productId: number; onBack: () => void }) {
  const [product, setProduct] = useState<ProductRecord | null>(null);
  const [history, setHistory] = useState<InventoryMovementRecord[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    try {
      const [p, h] = await Promise.all([
        window.api.products.get(productId),
        window.api.inventory.productHistory(productId),
      ]);
      setProduct(p);
      setHistory(h);
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, [productId]); // eslint-disable-line

  if (error) return <div className="text-sm text-red-600">{error}</div>;
  if (!product) return <div className="text-gray-400 text-sm">Loading…</div>;

  const totalIn = history.filter((h) => INBOUND_MOVEMENT_TYPES.includes(h.movement_type)).reduce((s, h) => s + h.quantity, 0);
  const totalOut = history.filter((h) => !INBOUND_MOVEMENT_TYPES.includes(h.movement_type)).reduce((s, h) => s + Math.abs(h.quantity), 0);

  const stockLabel = product.current_stock <= 0 ? 'Out of Stock' : product.current_stock <= product.minimum_stock ? 'Low Stock' : 'In Stock';
  const stockColor = product.current_stock <= 0 ? 'text-red-600' : product.current_stock <= product.minimum_stock ? 'text-amber-600' : 'text-green-600';

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft size={15} /> Back to Inventory
      </button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">{product.product_name}</h1>
          <p className="text-sm text-gray-500 font-mono">{product.sku}</p>
        </div>
        <button onClick={() => setFormOpen(true)} className="btn-primary flex items-center gap-2 text-sm">
          <Plus size={15} /> Record Movement
        </button>
      </div>

      <div className="grid grid-cols-5 gap-4">
        <Stat label="Current Stock" value={`${product.current_stock} ${product.unit}`} valueClass={stockColor} />
        <Stat label="Minimum Stock" value={`${product.minimum_stock} ${product.unit}`} />
        <Stat label="Status" value={stockLabel} valueClass={stockColor} />
        <Stat label="Total Stock In" value={`${totalIn} ${product.unit}`} valueClass="text-green-600" />
        <Stat label="Total Stock Out" value={`${totalOut} ${product.unit}`} valueClass="text-red-600" />
      </div>

      <div className="bg-white border rounded-xl overflow-x-auto">
        {history.length === 0 ? (
          <EmptyState title="No movement history yet" description="Record an opening balance or stock-in movement to get started." actionLabel="+ Record Movement" onAction={() => setFormOpen(true)} />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Date</th>
                <th className="text-left px-4 py-2">Movement</th>
                <th className="text-right px-4 py-2">Quantity</th>
                <th className="text-left px-4 py-2">Reference</th>
                <th className="text-left px-4 py-2">Order</th>
                <th className="text-right px-4 py-2">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {history.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-2">{new Date(h.movement_date).toLocaleDateString()}</td>
                  <td className="px-4 py-2">{MOVEMENT_TYPE_LABELS[h.movement_type] ?? h.movement_type}</td>
                  <td className={`px-4 py-2 text-right font-medium ${h.quantity >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {h.quantity >= 0 ? '+' : ''}{h.quantity}
                  </td>
                  <td className="px-4 py-2 text-gray-500">{h.reference || '—'}</td>
                  <td className="px-4 py-2 text-gray-500">{h.order_number || '—'}</td>
                  <td className="px-4 py-2 text-right font-medium">{h.running_balance}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <MovementForm presetProductId={product.id} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load(); }} />
      )}
    </div>
  );
}

function Stat({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-lg font-bold mt-1 ${valueClass ?? 'text-gray-800'}`}>{value}</div>
    </div>
  );
}
