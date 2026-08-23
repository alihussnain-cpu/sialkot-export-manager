import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { PaymentRecord, ReceivableRow, PayableRow } from '../../api';
import EmptyState from '../../components/EmptyState';
import { centsToDisplay } from '../../lib/money';
import { ALLOCATION_STATUS_LABELS, FINANCE_STATUS_LABELS, FINANCE_STATUS_COLORS, DATE_FILTER_PRESETS, DATE_FILTER_LABELS } from '../../../shared/finance-constants';
import PaymentForm from './PaymentForm';
import PaymentDetail from './PaymentDetail';
import OrderDetail from '../Orders/OrderDetail';
import CustomerProfile from '../Customers/CustomerProfile';
import SupplierProfile from '../Suppliers/SupplierProfile';

type Tab = 'payments' | 'receivables' | 'payables';

export default function PaymentsList() {
  const [tab, setTab] = useState<Tab>('payments');
  const [formOpen, setFormOpen] = useState(false);
  const [formPreset, setFormPreset] = useState<{ direction: 'incoming' | 'outgoing'; customerId?: number; supplierId?: number } | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [viewOrderId, setViewOrderId] = useState<number | null>(null);
  const [viewCustomerId, setViewCustomerId] = useState<number | null>(null);
  const [viewSupplierId, setViewSupplierId] = useState<number | null>(null);

  if (viewOrderId !== null) return <OrderDetail id={viewOrderId} onBack={() => setViewOrderId(null)} />;
  if (viewCustomerId !== null) return <CustomerProfile id={viewCustomerId} onBack={() => setViewCustomerId(null)} />;
  if (viewSupplierId !== null) return <SupplierProfile id={viewSupplierId} onBack={() => setViewSupplierId(null)} />;
  if (detailId !== null) return <PaymentDetail id={detailId} onBack={() => setDetailId(null)} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Payments &amp; Accounts</h1>
          <p className="text-sm text-gray-500">Customer &amp; supplier payments, receivables and payables</p>
        </div>
        <button
          onClick={() => { setFormPreset({ direction: tab === 'payables' ? 'outgoing' : 'incoming' }); setFormOpen(true); }}
          className="btn-primary flex items-center gap-2"
        >
          <Plus size={16} /> Record Payment
        </button>
      </div>

      <div className="flex gap-1 border-b">
        {(['payments', 'receivables', 'payables'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize border-b-2 -mb-px ${tab === t ? 'border-brand-600 text-brand-700 font-medium' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
          >
            {t === 'payments' ? 'All Payments' : t === 'receivables' ? 'Accounts Receivable' : 'Accounts Payable'}
          </button>
        ))}
      </div>

      {tab === 'payments' && <PaymentsTab onOpen={setDetailId} />}
      {tab === 'receivables' && (
        <ReceivablesTab
          onOpenOrder={setViewOrderId}
          onOpenCustomer={setViewCustomerId}
          onRecordPayment={(customerId) => { setFormPreset({ direction: 'incoming', customerId }); setFormOpen(true); }}
        />
      )}
      {tab === 'payables' && (
        <PayablesTab
          onOpenSupplier={setViewSupplierId}
          onRecordPayment={(supplierId) => { setFormPreset({ direction: 'outgoing', supplierId }); setFormOpen(true); }}
        />
      )}

      {formOpen && formPreset && (
        <PaymentForm
          defaultDirection={formPreset.direction}
          presetCustomerId={formPreset.customerId}
          presetSupplierId={formPreset.supplierId}
          onClose={() => setFormOpen(false)}
          onSaved={() => { setFormOpen(false); setFormPreset(null); }}
        />
      )}
    </div>
  );
}

function PaymentsTab({ onOpen }: { onOpen: (id: number) => void }) {
  const [rows, setRows] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState('all');
  const [datePreset, setDatePreset] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try {
      setRows(await window.api.payments.list({ search, direction, datePreset: datePreset || undefined }));
    } catch (e: any) {
      setError(e.message || 'Failed to load payments.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, [search, direction, datePreset]); // eslint-disable-line

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search #, reference…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-44" value={direction} onChange={(e) => setDirection(e.target.value)}>
          <option value="all">All Payments</option>
          <option value="incoming">Customer Payments</option>
          <option value="outgoing">Supplier Payments</option>
        </select>
        <select className="input w-40" value={datePreset} onChange={(e) => setDatePreset(e.target.value)}>
          <option value="">All Time</option>
          {DATE_FILTER_PRESETS.filter((p) => p !== 'custom').map((p) => <option key={p} value={p}>{DATE_FILTER_LABELS[p]}</option>)}
        </select>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No payments yet" description="Record a customer or supplier payment to see it here." />
        ) : (
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">#</th>
                <th className="text-left px-4 py-2.5">Date</th>
                <th className="text-left px-4 py-2.5">Type</th>
                <th className="text-left px-4 py-2.5">Party</th>
                <th className="text-right px-4 py-2.5">Amount</th>
                <th className="text-left px-4 py-2.5">Allocation</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => onOpen(p.id)}>
                  <td className="px-4 py-2.5 font-medium text-brand-700">{p.payment_number}</td>
                  <td className="px-4 py-2.5">{new Date(p.payment_date).toLocaleDateString()}</td>
                  <td className="px-4 py-2.5 capitalize">{p.direction === 'incoming' ? 'Received' : 'Paid'}</td>
                  <td className="px-4 py-2.5">{p.customer_name || p.supplier_name || '—'}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${p.direction === 'incoming' ? 'text-green-600' : 'text-red-600'}`}>
                    {p.direction === 'incoming' ? '+' : '-'}{centsToDisplay(p.amount_cents, p.currency)}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-500">{ALLOCATION_STATUS_LABELS[(p as any).allocation_status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function ReceivablesTab({
  onOpenOrder, onOpenCustomer, onRecordPayment,
}: { onOpenOrder: (id: number) => void; onOpenCustomer: (id: number) => void; onRecordPayment: (customerId: number) => void }) {
  const [rows, setRows] = useState<ReceivableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('all');

  async function load() {
    setLoading(true);
    setRows(await window.api.finance.receivables({ status }));
    setLoading(false);
  }
  useEffect(() => { load(); }, [status]); // eslint-disable-line

  const totalOutstanding = rows.reduce((s, r) => s + r.outstanding_cents, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <select className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="due">Due</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="overdue">Overdue</option>
          <option value="paid">Paid</option>
        </select>
        <div className="text-sm text-gray-500">Total Outstanding: <span className="font-semibold text-gray-800">{centsToDisplay(totalOutstanding)}</span></div>
      </div>
      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing outstanding" description="All customer orders are fully paid, or no orders exist yet." />
        ) : (
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Customer</th>
                <th className="text-left px-4 py-2.5">Order</th>
                <th className="text-right px-4 py-2.5">Total</th>
                <th className="text-right px-4 py-2.5">Paid</th>
                <th className="text-right px-4 py-2.5">Outstanding</th>
                <th className="text-left px-4 py-2.5">Due Date</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.order_id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5"><button className="hover:underline text-brand-700" onClick={() => onOpenCustomer(r.customer_id)}>{r.customer_name}</button></td>
                  <td className="px-4 py-2.5"><button className="hover:underline text-brand-700" onClick={() => onOpenOrder(r.order_id)}>{r.order_number}</button></td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(r.total_cents, r.currency)}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(r.paid_cents, r.currency)}</td>
                  <td className="px-4 py-2.5 text-right font-medium">{centsToDisplay(r.outstanding_cents, r.currency)}</td>
                  <td className="px-4 py-2.5">{r.due_date ? new Date(r.due_date).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-full ${FINANCE_STATUS_COLORS[r.status]}`}>{FINANCE_STATUS_LABELS[r.status]}</span></td>
                  <td className="px-4 py-2.5 text-right">
                    {r.outstanding_cents > 0 && (
                      <button onClick={() => onRecordPayment(r.customer_id)} className="text-xs text-brand-600 hover:underline">Record Payment</button>
                    )}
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

function PayablesTab({
  onOpenSupplier, onRecordPayment,
}: { onOpenSupplier: (id: number) => void; onRecordPayment: (supplierId: number) => void }) {
  const [rows, setRows] = useState<PayableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('all');

  async function load() {
    setLoading(true);
    setRows(await window.api.finance.payables({ status }));
    setLoading(false);
  }
  useEffect(() => { load(); }, [status]); // eslint-disable-line

  const totalOutstanding = rows.reduce((s, r) => s + r.outstanding_cents, 0);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <select className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="all">All Statuses</option>
          <option value="due">Due</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="overdue">Overdue</option>
          <option value="paid">Paid</option>
        </select>
        <div className="text-sm text-gray-500">Total Outstanding: <span className="font-semibold text-gray-800">{centsToDisplay(totalOutstanding)}</span></div>
      </div>
      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing outstanding" description="Link expenses to a supplier to track payables, or all payables are settled." />
        ) : (
          <table className="w-full text-sm min-w-[900px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Supplier</th>
                <th className="text-left px-4 py-2.5">Reference</th>
                <th className="text-right px-4 py-2.5">Total</th>
                <th className="text-right px-4 py-2.5">Paid</th>
                <th className="text-right px-4 py-2.5">Outstanding</th>
                <th className="text-left px-4 py-2.5">Due Date</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((r) => (
                <tr key={r.expense_id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5"><button className="hover:underline text-brand-700" onClick={() => onOpenSupplier(r.supplier_id)}>{r.supplier_name}</button></td>
                  <td className="px-4 py-2.5">{r.expense_number}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(r.total_cents, r.currency)}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(r.paid_cents, r.currency)}</td>
                  <td className="px-4 py-2.5 text-right font-medium">{centsToDisplay(r.outstanding_cents, r.currency)}</td>
                  <td className="px-4 py-2.5">{r.due_date ? new Date(r.due_date).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-full ${FINANCE_STATUS_COLORS[r.status]}`}>{FINANCE_STATUS_LABELS[r.status]}</span></td>
                  <td className="px-4 py-2.5 text-right">
                    {r.outstanding_cents > 0 && (
                      <button onClick={() => onRecordPayment(r.supplier_id)} className="text-xs text-brand-600 hover:underline">Record Payment</button>
                    )}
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
