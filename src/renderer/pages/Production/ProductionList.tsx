import { useEffect, useState } from 'react';
import { Search, AlertTriangle } from 'lucide-react';
import type { ProductionOrderRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import { PRODUCTION_STATUSES, PRODUCTION_STATUS_LABELS, PRODUCTION_STATUS_COLORS, PRIORITY_LABELS, PRIORITY_COLORS } from '../../../shared/production-constants';
import ProductionDetail from './ProductionDetail';

export default function ProductionList() {
  const [rows, setRows] = useState<ProductionOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    setRows(await window.api.production.list({ search, status: status || undefined, overdueOnly }));
    setLoading(false);
  }
  useEffect(() => { load(); }, [search, status, overdueOnly]); // eslint-disable-line

  if (detailId !== null) {
    return <ProductionDetail id={detailId} onBack={() => { setDetailId(null); load(); }} />;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Production</h1>
        <p className="text-sm text-gray-500">Track what's being manufactured for each order</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search production #, order, customer, product…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          {PRODUCTION_STATUSES.map((s) => <option key={s} value={s}>{PRODUCTION_STATUS_LABELS[s]}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-sm text-gray-600 px-2">
          <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
          Overdue only
        </label>
      </div>

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No production orders yet" description="Start production from an order's detail page once it's confirmed." />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Production #</th>
                <th className="text-left px-4 py-2.5">Order</th>
                <th className="text-left px-4 py-2.5">Customer</th>
                <th className="text-left px-4 py-2.5">Expected Completion</th>
                <th className="text-left px-4 py-2.5">Progress</th>
                <th className="text-left px-4 py-2.5">Priority</th>
                <th className="text-left px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setDetailId(p.id)}>
                  <td className="px-4 py-2.5 font-medium text-brand-700">
                    <div className="flex items-center gap-1.5">
                      {p.production_number}
                      {p.is_overdue && <AlertTriangle size={13} className="text-red-500" />}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">{p.order_number}</td>
                  <td className="px-4 py-2.5">{p.customer_name}</td>
                  <td className={`px-4 py-2.5 ${p.is_overdue ? 'text-red-600 font-medium' : ''}`}>
                    {p.expected_completion_date ? new Date(p.expected_completion_date).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-2.5 w-40">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                        <div className="h-full bg-brand-600" style={{ width: `${Math.min(100, p.progress_percent ?? 0)}%` }} />
                      </div>
                      <span className="text-xs text-gray-500 w-9 text-right">{Math.round(p.progress_percent ?? 0)}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${PRIORITY_COLORS[p.priority]}`}>{PRIORITY_LABELS[p.priority]}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${PRODUCTION_STATUS_COLORS[p.status]}`}>{PRODUCTION_STATUS_LABELS[p.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
