import { useEffect, useState } from 'react';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import ConfirmDialog from '../../components/ConfirmDialog';
import {
  SHIPMENT_STATUSES, SHIPMENT_STATUS_LABELS, SHIPMENT_STATUS_COLORS,
  SHIPPING_METHOD_LABELS, DISPATCHED_SHIPMENT_STATUSES,
} from '../../../shared/production-constants';

export default function ShipmentDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [shipment, setShipment] = useState<any>(null);
  const [error, setError] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [confirmDispatch, setConfirmDispatch] = useState<string | null>(null);
  const [confirmReturn, setConfirmReturn] = useState(false);

  async function load() {
    try {
      setShipment(await window.api.shipments.get(id));
    } catch (e: any) {
      setError(e.message || 'Failed to load shipment.');
    }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleStatusChange(newStatus: string) {
    if (!shipment) return;
    const wasDispatched = DISPATCHED_SHIPMENT_STATUSES.includes(shipment.status);
    const willDispatch = DISPATCHED_SHIPMENT_STATUSES.includes(newStatus);
    if (!wasDispatched && willDispatch) {
      setConfirmDispatch(newStatus);
      return;
    }
    await applyStatusChange(newStatus);
  }

  async function applyStatusChange(newStatus: string) {
    setStatusSaving(true);
    setError('');
    try {
      const updated = await window.api.shipments.updateStatus(shipment.id, newStatus);
      setShipment(updated);
    } catch (e: any) {
      setError(e.message || 'Failed to update status.');
    } finally {
      setStatusSaving(false);
      setConfirmDispatch(null);
    }
  }

  async function handleReturn() {
    try {
      await window.api.shipments.recordReturn(shipment.id, 'Return recorded from Shipment Detail.');
      setConfirmReturn(false);
      load();
    } catch (e: any) {
      setError(e.message);
      setConfirmReturn(false);
    }
  }

  if (error && !shipment) return <div className="text-sm text-red-600">{error}</div>;
  if (!shipment) return <div className="text-gray-400 text-sm">Loading…</div>;

  const isDispatched = DISPATCHED_SHIPMENT_STATUSES.includes(shipment.status);

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft size={15} /> Back to Shipments
      </button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">{shipment.shipment_number}</h1>
          <p className="text-sm text-gray-500">{shipment.customer_name} · {shipment.order_numbers?.join(', ')}</p>
        </div>
        <div className="flex items-center gap-2">
          {isDispatched && (
            <button onClick={() => setConfirmReturn(true)} className="btn-secondary text-sm">Record Return</button>
          )}
          <select
            className={`text-sm px-3 py-1.5 rounded-lg border-0 font-medium ${SHIPMENT_STATUS_COLORS[shipment.status]}`}
            value={shipment.status} disabled={statusSaving}
            onChange={(e) => handleStatusChange(e.target.value)}
          >
            {SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_STATUS_LABELS[s]}</option>)}
          </select>
        </div>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="grid grid-cols-3 gap-4">
        <Stat label="Total Units" value={String(shipment.total_units)} />
        <Stat label="Total Products" value={String(shipment.total_products)} />
        <Stat label="Total Orders" value={String(shipment.total_orders)} />
      </div>

      <div className="grid grid-cols-4 gap-3 text-xs bg-gray-50 border rounded-lg p-3">
        <div><span className="text-gray-400 block">Shipping Method</span>{shipment.shipping_method ? SHIPPING_METHOD_LABELS[shipment.shipping_method] : '—'}</div>
        <div><span className="text-gray-400 block">Carrier</span>{shipment.carrier || '—'}</div>
        <div><span className="text-gray-400 block">Tracking Number</span>{shipment.tracking_number || '—'}</div>
        <div><span className="text-gray-400 block">Container Number</span>{shipment.container_number || '—'}</div>
        <div><span className="text-gray-400 block">Destination</span>{shipment.destination_country || '—'}</div>
        <div><span className="text-gray-400 block">Port of Loading</span>{shipment.port_of_loading || '—'}</div>
        <div><span className="text-gray-400 block">Port of Discharge</span>{shipment.port_of_discharge || '—'}</div>
        <div>
          <span className="text-gray-400 block">Expected Arrival</span>
          {shipment.expected_arrival_date ? new Date(shipment.expected_arrival_date).toLocaleDateString() : '—'}
          {shipment.arrival_overdue && (
            <span className="ml-1 text-red-600 inline-flex items-center gap-0.5"><AlertTriangle size={11} /> overdue</span>
          )}
        </div>
      </div>

      <div className="bg-white border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-2">Order</th>
              <th className="text-left px-4 py-2">Product</th>
              <th className="text-right px-4 py-2">Quantity</th>
              <th className="text-left px-4 py-2">Unit</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {(shipment.items ?? []).map((it: any) => (
              <tr key={it.id}>
                <td className="px-4 py-2">{it.order_number}</td>
                <td className="px-4 py-2">{it.product_name || '—'}</td>
                <td className="px-4 py-2 text-right font-medium">{it.quantity}</td>
                <td className="px-4 py-2 text-gray-500">{it.unit || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shipment.notes && (
          <div className="border-t px-4 py-3 text-sm text-gray-600"><span className="text-xs text-gray-400 block mb-1">Notes</span>{shipment.notes}</div>
        )}
      </div>

      <div className="bg-white border rounded-xl p-4">
        <div className="text-xs font-medium text-gray-500 uppercase mb-2">Status History</div>
        <div className="space-y-1.5">
          {(shipment.status_history ?? []).map((h: any) => (
            <div key={h.id} className="flex items-center justify-between text-sm">
              <span>{h.from_status ? `${SHIPMENT_STATUS_LABELS[h.from_status]} → ` : ''}{SHIPMENT_STATUS_LABELS[h.to_status]}</span>
              <span className="text-xs text-gray-400">{new Date(h.changed_at).toLocaleString()}{h.changed_by_name ? ` · ${h.changed_by_name}` : ''}</span>
            </div>
          ))}
        </div>
      </div>

      {confirmDispatch && (
        <ConfirmDialog
          title="Dispatch Shipment"
          message={`This will deduct finished inventory for every item in this shipment and mark it "${SHIPMENT_STATUS_LABELS[confirmDispatch]}". This cannot be casually undone. Continue?`}
          confirmLabel="Dispatch"
          onConfirm={() => applyStatusChange(confirmDispatch)}
          onCancel={() => setConfirmDispatch(null)}
        />
      )}
      {confirmReturn && (
        <ConfirmDialog
          title="Record Return"
          message="This will add the shipped quantities back to finished inventory and mark the shipment Cancelled. Use this only if the goods are physically coming back. Continue?"
          confirmLabel="Record Return"
          danger
          onConfirm={handleReturn}
          onCancel={() => setConfirmReturn(false)}
        />
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-lg font-bold mt-1 text-gray-800">{value}</div>
    </div>
  );
}
