import { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Eye, Pencil, Archive, ArchiveRestore } from 'lucide-react';
import type { SupplierRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import ConfirmDialog from '../../components/ConfirmDialog';
import { centsToDisplay } from '../../lib/money';
import SupplierForm from './SupplierForm';
import SupplierProfile from './SupplierProfile';

export default function SuppliersList() {
  const [rows, setRows] = useState<SupplierRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [materialType, setMaterialType] = useState('');
  const [status, setStatus] = useState<'active' | 'archived' | 'all'>('active');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierRecord | null>(null);
  const [profileId, setProfileId] = useState<number | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<SupplierRecord | null>(null);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const data = await window.api.suppliers.list({ search, materialType: materialType || undefined, status });
      setRows(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load suppliers.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, [search, materialType, status]); // eslint-disable-line

  const materialTypes = useMemo(() => Array.from(new Set(rows.map((r) => r.material_type).filter(Boolean))), [rows]);

  async function handleArchiveConfirm() {
    if (!archiveTarget) return;
    try {
      await window.api.suppliers.archive(archiveTarget.id, !archiveTarget.is_archived);
      setArchiveTarget(null);
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to update supplier.');
      setArchiveTarget(null);
    }
  }

  if (profileId !== null) {
    return <SupplierProfile id={profileId} onBack={() => { setProfileId(null); load(); }} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Suppliers</h1>
          <p className="text-sm text-gray-500">Manage your raw material and service suppliers</p>
        </div>
        <button onClick={() => { setEditing(null); setFormOpen(true); }} className="btn-primary flex items-center gap-2">
          <Plus size={16} /> Add Supplier
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-2.5 text-gray-400" />
          <input className="input pl-9 w-72" placeholder="Search company, contact, phone, email, material…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="input w-48" value={materialType} onChange={(e) => setMaterialType(e.target.value)}>
          <option value="">All Material Types</option>
          {materialTypes.map((m) => <option key={m as string} value={m as string}>{m}</option>)}
        </select>
        <select className="input w-36" value={status} onChange={(e) => setStatus(e.target.value as any)}>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
          <option value="all">All</option>
        </select>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="bg-white border rounded-xl overflow-x-auto">
        {loading ? (
          <div className="p-10 text-center text-gray-400 text-sm">Loading…</div>
        ) : rows.length === 0 ? (
          <EmptyState title="No suppliers yet" description="Add your first supplier to start tracking purchases." actionLabel="+ Add Supplier" onAction={() => { setEditing(null); setFormOpen(true); }} />
        ) : (
          <table className="w-full text-sm min-w-[1000px]">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2.5">Company</th>
                <th className="text-left px-4 py-2.5">Contact</th>
                <th className="text-left px-4 py-2.5">Phone / WhatsApp</th>
                <th className="text-left px-4 py-2.5">City</th>
                <th className="text-left px-4 py-2.5">Material Type</th>
                <th className="text-left px-4 py-2.5">Payment Terms</th>
                <th className="text-right px-4 py-2.5">Outstanding</th>
                <th className="text-left px-4 py-2.5">Status</th>
                <th className="text-right px-4 py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((s) => (
                <tr key={s.id} className="hover:bg-gray-50">
                  <td className="px-4 py-2.5 font-medium text-gray-800">
                    <button className="hover:underline text-left" onClick={() => setProfileId(s.id)}>{s.company_name}</button>
                    <div className="text-xs text-gray-400">{s.supplier_code}</div>
                  </td>
                  <td className="px-4 py-2.5">{s.contact_person || '—'}</td>
                  <td className="px-4 py-2.5">{s.phone || s.whatsapp || '—'}</td>
                  <td className="px-4 py-2.5">{s.city || '—'}</td>
                  <td className="px-4 py-2.5">{s.material_type || '—'}</td>
                  <td className="px-4 py-2.5">{s.payment_terms || '—'}</td>
                  <td className="px-4 py-2.5 text-right">{centsToDisplay(s.outstanding_cents, s.currency)}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${s.is_archived ? 'bg-gray-100 text-gray-500' : 'bg-green-50 text-green-700'}`}>
                      {s.is_archived ? 'Archived' : 'Active'}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-2 text-gray-400">
                      <button title="View" onClick={() => setProfileId(s.id)} className="hover:text-brand-600"><Eye size={15} /></button>
                      <button title="Edit" onClick={() => { setEditing(s); setFormOpen(true); }} className="hover:text-brand-600"><Pencil size={15} /></button>
                      <button title={s.is_archived ? 'Restore' : 'Archive'} onClick={() => setArchiveTarget(s)} className="hover:text-red-600">
                        {s.is_archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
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
        <SupplierForm initial={editing} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); load(); }} />
      )}

      {archiveTarget && (
        <ConfirmDialog
          title={archiveTarget.is_archived ? 'Restore Supplier' : 'Archive Supplier'}
          message={archiveTarget.is_archived
            ? `Restore "${archiveTarget.company_name}" to active suppliers?`
            : `Are you sure you want to archive "${archiveTarget.company_name}"?`}
          confirmLabel={archiveTarget.is_archived ? 'Restore' : 'Archive'}
          danger={!archiveTarget.is_archived}
          onConfirm={handleArchiveConfirm}
          onCancel={() => setArchiveTarget(null)}
        />
      )}
    </div>
  );
}
