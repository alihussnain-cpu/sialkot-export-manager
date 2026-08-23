import { useEffect, useState } from 'react';
import { Plus, Search, AlertTriangle } from 'lucide-react';
import type { OrderRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import { centsToDisplay } from '../../lib/money';
import {
  ORDER_STATUSES, ORDER_STATUS_LABELS, ORDER_STATUS_COLORS,
  PAYMENT_STATUS_LABELS, PAYMENT_STATUS_COLORS, PRODUCTION_STATUS_LABELS,
} from '../../../shared/order-constants';
import OrderForm from './OrderForm';
import OrderDetail from './OrderDetail';

const CURRENCIES = ['USD', 'PKR', 'EUR', 'GBP', 'AED'];

export default function OrdersList() {
  const [rows, setRows] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [currency, setCurrency] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState<string>('order_date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await window.api.orders.list({ search, status, currency: currency || undefined, paymentStatus, overdueOnly, sortBy, sortDir });
      setRows(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [search, status, currency, paymentStatus, overdueOnly, sortBy, sortDir]); // eslint-disable-line

  if (detailId !== null) {
    return <OrderDetail id={detailId} onBack={() => { setDetailId(null); load(); }} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Orders</h1>
          <p className="text-sm text-gray-500">Track export orders from inquiry to shipment</p>
        </div>
        <button onClick={() => setFormOpen(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> New Order
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search order #, customer, SKU…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>)}
        </select>
        <select className="input w-32" value={currency} onChange={(e) => setCurrency(e.target.value)}>
          <option value="">All Currencies</option>
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select className="input w-40" value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value)}>
          <option value="all">All Payment Status</option>
          <option value="unpaid">Unpaid</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm text-gray-600 px-2">
          <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} />
          Overdue only
        </label>
        <select
          className="input w-52"
          value={`${sortBy}:${sortDir}`}
          onChange={(e) => { const [b, d] = e.target.value.split(':'); setSortBy(b); setSortDir(d as any); }}
        >
          <option value="order_date:desc">Order Date (Newest)</option>
          <option value="order_date:asc">Order Date (Oldest)</option>
          <option value="delivery_date:asc">Delivery Date (Soonest)</option>
          <option value="total_cents:desc">Grand Total (High–Low)</option>
          <option value="profit:desc">Profit (High–Low)</option>
          <option value="margin:desc">Margin % (High–Low)</option>
          <option value="order_number:asc">Order Number</option>
        </select>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No orders yet" description="Create your first order to start tracking business with your buyers." actionLabel="+ New Order" onAction={() => setFormOpen(true)} />
        ) : (
          <table className="w-full text-sm min-w-[1300px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Order #</th>
                <th className="text-left px-4 py-2.5">Customer</th>
                <th className="text-left px-4 py-2.5">Order Date</th>
                <th className="text-left px-4 py-2.5">Delivery Date</th>
                <th className="text-right px-4 py-2.5">Total</th>
                <th className="text-right px-4 py-2.5">Cost</th>
                <th className="text-right px-4 py-2.5">Profit</th>
                <th className="text-right px-4 py-2.5">Margin</th>
                <th className="text-left px-4 py-2.5">Payment</th>
                <th className="text-left px-4 py-2.5">Production</th>
                <th className="text-left px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((o) => (
                <tr key={o.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setDetailId(o.id)}>
                  <td className="px-4 py-2.5 font-medium text-brand-700">
                    <div className="flex items-center gap-1.5">
                      {o.order_number}
                      {o.is_overdue && <AlertTriangle size={13} className="text-red-500" aria-label="Overdue" />}
                      {o.is_demo ? <span className="text-[10px] uppercase text-gray-400 border rounded px-1">Demo</span> : null}
                    </div>
                  </td>
                  <td className="px-4 py-2.5">{o.customer_name}</td>
                  <td className="px-4 py-2.5">{new Date(o.order_date).toLocaleDateString()}</td>
                  <td className={`px-4 py-2.5 ${o.is_overdue ? 'text-red-600 font-medium' : ''}`}>
                    {o.delivery_date ? new Date(o.delivery_date).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-medium">{centsToDisplay(o.total_cents, o.currency)}</td>
                  <td className="px-4 py-2.5 text-right text-gray-500">{centsToDisplay(o.total_cost_cents, o.currency)}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${o.profit_cents >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {centsToDisplay(o.profit_cents, o.currency)}
                  </td>
                  <td className="px-4 py-2.5 text-right">{o.margin_percent.toFixed(1)}%</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${PAYMENT_STATUS_COLORS[o.payment_status]}`}>
                      {PAYMENT_STATUS_LABELS[o.payment_status]}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-gray-500">{PRODUCTION_STATUS_LABELS[o.production_status]}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${ORDER_STATUS_COLORS[o.status]}`}>
                      {ORDER_STATUS_LABELS[o.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <OrderForm onClose={() => setFormOpen(false)} onSaved={(id) => { setFormOpen(false); setDetailId(id); }} />
      )}
    </div>
  );
}
