import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Eye, Pencil, Archive, ArchiveRestore } from 'lucide-react';
import type { CustomerRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { centsToDisplay } from '../../lib/money';
import CustomerForm from './CustomerForm';
import CustomerProfile from './CustomerProfile';

export default function CustomersList() {
  const [rows, setRows] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [status, setStatus] = useState<'active' | 'archived' | 'all'>('active');
  const [sortBy, setSortBy] = useState<'company_name' | 'created_at' | 'country' | 'outstanding'>('company_name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CustomerRecord | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CustomerRecord | null>(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await window.api.customers.list({ search, country: country || undefined, status, sortBy, sortDir });
      setRows(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load customers.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [search, country, status, sortBy, sortDir]); // eslint-disable-line

  const countries = useMemo(() => Array.from(new Set(rows.map((r) => r.country).filter(Boolean))), [rows]);

  async function handleArchiveConfirm() {
    if (!archiveTarget) return;
    const nextState = archiveTarget.is_archived ? false : true;
    try {
      await window.api.customers.archive(archiveTarget.id, nextState);
      setArchiveTarget(null);
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to update customer.');
      setArchiveTarget(null);
    }
  }

  if (profileId !== null) {
    return <CustomerProfile id={profileId} onBack={() => { setProfileId(null); load(); }} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Customers</h1>
          <p className="text-sm text-gray-500">Manage your buyers and export customers</p>
        </div>
        <button onClick={() => { setEditing(null); setFormOpen(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Add Customer
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input
            className="input pl-9 w-72"
            placeholder="Search company, contact, phone, email, country…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input w-40" value={country} onChange={(e) => setCountry(e.target.value)}>
          <option value="">All Countries</option>
          {countries.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value as any)}>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
        <select
          className="input w-48"
          value={`${sortBy}:${sortDir}`}
          onChange={(e) => { const [b, d] = e.target.value.split(':'); setSortBy(b as any); setSortDir(d as any); }}
        >
          <option value="company_name:asc">Company Name (A–Z)</option>
          <option value="company_name:desc">Company Name (Z–A)</option>
          <option value="created_at:desc">Newest First</option>
          <option value="outstanding:desc">Outstanding (High–Low)</option>
        </select>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState
            title="No customers yet"
            description="Add your first customer to start managing your buyers."
            actionLabel="+ Add Customer"
            onAction={() => { setEditing(null); setFormOpen(true); }}
          />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Company</th>
                <th className="text-left px-4 py-2.5">Contact</th>
                <th className="text-left px-4 py-2.5">Country / City</th>
                <th className="text-left px-4 py-2.5">Phone / WhatsApp</th>
                <th className="text-left px-4 py-2.5">Currency</th>
                <th className="text-left px-4 py-2.5">Payment Terms</th>
                <th className="text-right px-4 py-2.5">Outstanding</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th className="text-right px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-medium text-gray-800">
                    <button className="hover:underline text-left" onClick={() => setProfileId(c.id)}>{c.company_name}</button>
                    <div className="text-xs text-gray-400">{c.customer_code}</div>
                  </td>
                  <td className="px-4 py-2.5">{c.contact_person || '—'}</td>
                  <td className="px-4 py-2.5">{c.country}{c.city ? `, ${c.city}` : ''}</td>
                  <td className="px-4 py-2.5">{c.phone || c.whatsapp || '—'}</td>
                  <td className="px-4 py-2.5">{c.currency}</td>
                  <td className="px-4 py-2.5">{c.payment_terms || '—'}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(c.outstanding_cents, c.currency)}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${c.is_archived ? 'bg-gray-100 text-gray-500' : 'bg-green-50 text-green-700'}`}>
                      {c.is_archived ? 'Archived' : 'Active'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-2 text-gray-400">
                      <button title="View" onClick={() => setProfileId(c.id)} className="hover:text-brand-600"><Eye size={15} /></button>
                      <button title="Edit" onClick={() => { setEditing(c); setFormOpen(true); }} className="hover:text-brand-600"><Pencil size={15} /></button>
                      <button title={c.is_archived ? 'Restore' : 'Archive'} onClick={() => setArchiveTarget(c)} className="hover:text-red-600">
                        {c.is_archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {formOpen && (
        <CustomerForm
          initial={editing}
          onClose={() => setFormOpen(false)}
          onSaved={() => { setFormOpen(false); load(); }}
        />
      )}

      {archiveTarget && (
        <ConfirmDialog
          title={archiveTarget.is_archived ? 'Restore Customer' : 'Archive Customer'}
          message={
            archiveTarget.is_archived
              ? `Restore "${archiveTarget.company_name}" to active customers?`
              : `Are you sure you want to archive "${archiveTarget.company_name}"? Their records are kept, but they'll be hidden from active lists.`
          }
          confirmLabel={archiveTarget.is_archived ? 'Restore' : 'Archive'}
          danger={!archiveTarget.is_archived}
          onConfirm={handleArchiveConfirm}
          onCancel={() => setArchiveTarget(null)}
        />
      )}
    </div>
  );
}
