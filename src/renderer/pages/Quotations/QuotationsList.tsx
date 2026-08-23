import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { QuotationRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import { centsToDisplay } from '../../lib/money';
import { QUOTATION_STATUSES, QUOTATION_STATUS_LABELS, QUOTATION_STATUS_COLORS } from '../../../shared/document-constants';
import QuotationForm from './QuotationForm';
import QuotationDetail from './QuotationDetail';

export default function QuotationsList() {
  const [rows, setRows] = useState<QuotationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    setRows(await window.api.quotations.list({ search, status: status || undefined }));
    setLoading(false);
  }
  useEffect(() => { load(); }, [search, status]); // eslint-disable-line

  if (detailId !== null) {
    return <QuotationDetail id={detailId} onBack={() => { setDetailId(null); load(); }} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Quotations</h1>
          <p className="text-sm text-gray-500">Send price quotes to buyers, then convert accepted ones to orders</p>
        </div>
        <button onClick={() => setFormOpen(true)} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> New Quotation
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search quotation #, customer…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All Statuses</option>
          {QUOTATION_STATUSES.map((s) => <option key={s} value={s}>{QUOTATION_STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No quotations yet" description="Create your first quotation for a buyer." actionLabel="+ New Quotation" onAction={() => setFormOpen(true)} />
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Quotation #</th>
                <th className="text-left px-4 py-2.5">Customer</th>
                <th className="text-left px-4 py-2.5">Date</th>
                <th className="text-left px-4 py-2.5">Valid Until</th>
                <th className="text-right px-4 py-2.5">Total</th>
                <th className="text-left px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((q) => (
                <tr key={q.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setDetailId(q.id)}>
                  <td className="px-4 py-2.5 font-medium text-brand-700">{q.quotation_number}</td>
                  <td className="px-4 py-2.5">{q.customer_name}</td>
                  <td className="px-4 py-2.5">{new Date(q.quotation_date).toLocaleDateString()}</td>
                  <td className="px-4 py-2.5">{q.valid_until ? new Date(q.valid_until).toLocaleDateString() : '—'}</td>
                  <td className="px-4 py-2.5 text-right font-medium">{centsToDisplay(q.total_cents, q.currency)}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${QUOTATION_STATUS_COLORS[q.status]}`}>{QUOTATION_STATUS_LABELS[q.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <QuotationForm onClose={() => setFormOpen(false)} onSaved={(id) => { setFormOpen(false); setDetailId(id); }} />
      )}
    </div>
  );
}
