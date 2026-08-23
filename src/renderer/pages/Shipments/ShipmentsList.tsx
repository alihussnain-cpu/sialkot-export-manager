import { useEffect, useState } from 'react';
import { Plus, Search, AlertTriangle } from 'lucide-react';
import type { ShipmentRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import { SHIPMENT_STATUSES, SHIPMENT_STATUS_LABELS, SHIPMENT_STATUS_COLORS, SHIPPING_METHOD_LABELS } from '../../../shared/production-constants';
import ShipmentForm from './ShipmentForm';
import ShipmentDetail from './ShipmentDetail';

export default function ShipmentsList() {
  const [rows, setRows] = useState<ShipmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    setRows(await window.api.shipments.list({ search, status: status || undefined }));
    setLoading(false);
  }
  useEffect(() => { load(); }, [search, status]); // eslint-disable-line

  if (detailId !== null) {
    return <ShipmentDetail id={detailId} onBack={() => { setDetailId(null); load(); }} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Shipments</h1>
          <p className="text-sm text-gray-500">Track goods leaving the factory, from booking through delivery</p>
        </div>
        <button onClick={() => setFormOpen(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> New Shipment
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search shipment #, customer, order, tracking…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          {SHIPMENT_STATUSES.map((s) => <option key={s} value={s}>{SHIPMENT_STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No shipments yet" description="Create a shipment to send products to your customers." actionLabel="+ New Shipment" onAction={() => setFormOpen(true)} />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Shipment #</th>
                <th className="text-left px-4 py-2.5">Customer</th>
                <th className="text-left px-4 py-2.5">Method</th>
                <th className="text-left px-4 py-2.5">Destination</th>
                <th className="text-left px-4 py-2.5">Expected Arrival</th>
                <th className="text-right px-4 py-2.5">Units</th>
                <th className="text-left px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setDetailId(s.id)}>
                  <td className="px-4 py-2.5 font-medium text-brand-700">
                    <div className="flex items-center gap-1.5">
                      {s.shipment_number}
                      {s.arrival_overdue && <AlertTriangle size={13} className="text-red-500" />}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">{s.customer_name}</td>
                  <td className="px-4 py-2.5">{s.shipping_method ? SHIPPING_METHOD_LABELS[s.shipping_method] : '—'}</td>
                  <td className="px-4 py-2.5">{s.destination_country || '—'}</td>
                  <td className={`px-4 py-2.5 ${s.arrival_overdue ? 'text-red-600 font-medium' : ''}`}>
                    {s.expected_arrival_date ? new Date(s.expected_arrival_date).toLocaleDateString() : '—'}
                    {s.arrival_overdue && <span className="text-xs ml-1">(overdue)</span>}
                  </td>
                  <td className="px-4 py-2.5 text-right">{s.total_units}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${SHIPMENT_STATUS_COLORS[s.status]}`}>{SHIPMENT_STATUS_LABELS[s.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <ShipmentForm onClose={() => setFormOpen(false)} onSaved={(id) => { setFormOpen(false); setDetailId(id); }} />
      )}
    </div>
  );
}
