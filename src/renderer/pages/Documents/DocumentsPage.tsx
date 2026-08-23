import { useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { ProformaRecord, CommercialInvoiceRecord, PackingListRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import { centsToDisplay } from '../../lib/money';
import { PROFORMA_STATUS_LABELS, PROFORMA_STATUS_COLORS, CI_STATUS_LABELS, CI_STATUS_COLORS, PL_STATUS_LABELS, PL_STATUS_COLORS } from '../../../shared/document-constants';
import ProformaCreateModal from './ProformaCreateModal';
import ProformaDetail from './ProformaDetail';
import CommercialInvoiceCreateModal from './CommercialInvoiceCreateModal';
import CommercialInvoiceDetail from './CommercialInvoiceDetail';
import PackingListCreateModal from './PackingListCreateModal';
import PackingListDetail from './PackingListDetail';

type Tab = 'proforma' | 'commercial' | 'packing';

export default function DocumentsPage() {
  const [tab, setTab] = useState<Tab>('proforma');

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold">Invoices &amp; Export Documents</h1>
        <p className="text-sm text-gray-500">Proforma invoices, commercial invoices, and packing lists</p>
      </div>
      <div className="flex gap-1 border-b">
        {(['proforma', 'commercial', 'packing'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm border-b-2 -mb-px ${tab === t ? 'border-brand-600 text-brand-700 font-medium' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
            {t === 'proforma' ? 'Proforma Invoices' : t === 'commercial' ? 'Commercial Invoices' : 'Packing Lists'}
          </button>
        ))}
      </div>
      {tab === 'proforma' && <ProformaTab />}
      {tab === 'commercial' && <CommercialTab />}
      {tab === 'packing' && <PackingTab />}
    </div>
  );
}

function ProformaTab() {
  const [rows, setRows] = useState<ProformaRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() { setLoading(true); setRows(await window.api.proforma.list({ search })); setLoading(false); }
  useEffect(() => { load(); }, [search]); // eslint-disable-line

  if (detailId !== null) return <ProformaDetail id={detailId} onBack={() => { setDetailId(null); load(); }} />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search proforma #, customer…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button onClick={() => setFormOpen(true)} className="btn-primary flex items-center gap-2 text-sm"><Plus size={16} /> New Proforma</button>
      </div>
      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
          : rows.length === 0 ? <EmptyState title="No proforma invoices yet" description="Generate one from an accepted quotation or a confirmed order." actionLabel="+ New Proforma" onAction={() => setFormOpen(true)} />
          : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr><th className="text-left px-4 py-2.5">Number</th><th className="text-left px-4 py-2.5">Customer</th><th className="text-left px-4 py-2.5">Date</th><th className="text-right px-4 py-2.5">Total</th><th className="text-left px-4 py-2.5">Status</th></tr></thead>
              <tbody className="divide-y">
                {rows.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setDetailId(p.id)}>
                    <td className="px-4 py-2.5 font-medium text-brand-700">{p.proforma_number}</td>
                    <td className="px-4 py-2.5">{p.customer_name}</td>
                    <td className="px-4 py-2.5">{new Date(p.proforma_date).toLocaleDateString()}</td>
                    <td className="px-4 py-2.5 text-right font-medium">{centsToDisplay(p.total_cents, p.currency)}</td>
                    <td className="px-4 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-full ${PROFORMA_STATUS_COLORS[p.status]}`}>{PROFORMA_STATUS_LABELS[p.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {formOpen && <ProformaCreateModal onClose={() => setFormOpen(false)} onSaved={(id) => { setFormOpen(false); setDetailId(id); }} />}
    </div>
  );
}

function CommercialTab() {
  const [rows, setRows] = useState<CommercialInvoiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() { setLoading(true); setRows(await window.api.commercialInvoices.list({ search })); setLoading(false); }
  useEffect(() => { load(); }, [search]); // eslint-disable-line

  if (detailId !== null) return <CommercialInvoiceDetail id={detailId} onBack={() => { setDetailId(null); load(); }} />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search invoice #, customer, shipment…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button onClick={() => setFormOpen(true)} className="btn-primary flex items-center gap-2 text-sm"><Plus size={16} /> New Commercial Invoice</button>
      </div>
      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
          : rows.length === 0 ? <EmptyState title="No commercial invoices yet" description="Generate one from a dispatched shipment." actionLabel="+ New Commercial Invoice" onAction={() => setFormOpen(true)} />
          : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr><th className="text-left px-4 py-2.5">Number</th><th className="text-left px-4 py-2.5">Customer</th><th className="text-left px-4 py-2.5">Shipment</th><th className="text-right px-4 py-2.5">Total</th><th className="text-left px-4 py-2.5">Status</th></tr></thead>
              <tbody className="divide-y">
                {rows.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setDetailId(c.id)}>
                    <td className="px-4 py-2.5 font-medium text-brand-700">{c.invoice_number}</td>
                    <td className="px-4 py-2.5">{c.customer_name}</td>
                    <td className="px-4 py-2.5">{c.shipment_number}</td>
                    <td className="px-4 py-2.5 text-right font-medium">{centsToDisplay(c.total_cents, c.currency)}</td>
                    <td className="px-4 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-full ${CI_STATUS_COLORS[c.status]}`}>{CI_STATUS_LABELS[c.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {formOpen && <CommercialInvoiceCreateModal onClose={() => setFormOpen(false)} onSaved={(id) => { setFormOpen(false); setDetailId(id); }} />}
    </div>
  );
}

function PackingTab() {
  const [rows, setRows] = useState<PackingListRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<number | null>(null);

  async function load() { setLoading(true); setRows(await window.api.packingLists.list({ search })); setLoading(false); }
  useEffect(() => { load(); }, [search]); // eslint-disable-line

  if (detailId !== null) return <PackingListDetail id={detailId} onBack={() => { setDetailId(null); load(); }} />;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-64" placeholder="Search packing list #, shipment…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <button onClick={() => setFormOpen(true)} className="btn-primary flex items-center gap-2 text-sm"><Plus size={16} /> New Packing List</button>
      </div>
      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
          : rows.length === 0 ? <EmptyState title="No packing lists yet" description="Generate one from a shipment." actionLabel="+ New Packing List" onAction={() => setFormOpen(true)} />
          : (
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase"><tr><th className="text-left px-4 py-2.5">Number</th><th className="text-left px-4 py-2.5">Customer</th><th className="text-left px-4 py-2.5">Shipment</th><th className="text-right px-4 py-2.5">Packages</th><th className="text-right px-4 py-2.5">Units</th><th className="text-left px-4 py-2.5">Status</th></tr></thead>
              <tbody className="divide-y">
                {rows.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setDetailId(p.id)}>
                    <td className="px-4 py-2.5 font-medium text-brand-700">{p.packing_list_number}</td>
                    <td className="px-4 py-2.5">{p.customer_name}</td>
                    <td className="px-4 py-2.5">{p.shipment_number}</td>
                    <td className="px-4 py-2.5 text-right">{p.package_count}</td>
                    <td className="px-4 py-2.5 text-right">{p.total_quantity}</td>
                    <td className="px-4 py-2.5"><span className={`text-xs px-2 py-0.5 rounded-full ${PL_STATUS_COLORS[p.status]}`}>{PL_STATUS_LABELS[p.status]}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
      </div>
      {formOpen && <PackingListCreateModal onClose={() => setFormOpen(false)} onSaved={(id) => { setFormOpen(false); setDetailId(id); }} />}
    </div>
  );
}
