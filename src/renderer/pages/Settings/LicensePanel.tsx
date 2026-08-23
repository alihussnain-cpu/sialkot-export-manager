import { useEffect, useState } from 'react';
import { Copy, Search, Download, Info } from 'lucide-react';
import type { UserRecord, LicenseRecord, LicenseStatus } from '../../api';
import ConfirmDialog from '../../components/ConfirmDialog';
import { exportToCsv } from '../../lib/csv';

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-50 text-green-700', trial: 'bg-blue-50 text-blue-700',
  inactive: 'bg-gray-100 text-gray-500', suspended: 'bg-red-50 text-red-700',
  expired: 'bg-orange-50 text-orange-700', deactivated: 'bg-red-50 text-red-700',
  invalid: 'bg-red-50 text-red-700',
};

export default function LicensePanel({ currentUser }: { currentUser: UserRecord }) {
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setStatus(await window.api.license.getStatus());
  }
  useEffect(() => { load(); }, []);

  async function handleCopy() {
    if (!status?.license) return;
    await navigator.clipboard.writeText(String(status.license.id));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function handleDeactivateInstallation() {
    try {
      await window.api.license.deactivateInstallation();
      setConfirmDeactivate(false);
      load();
    } catch (e: any) {
      setError(e.message);
      setConfirmDeactivate(false);
    }
  }

  const l = status?.license;

  return (
    <>
      <section className="bg-white border rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-800">License</h2>
          {currentUser.role === 'admin' && l && (
            <button onClick={() => setConfirmDeactivate(true)} className="text-xs text-gray-400 hover:text-red-600 hover:underline">
              Deactivate This Installation
            </button>
          )}
        </div>
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</div>}
        {!l ? (
          <div className="text-sm text-gray-400">No license information available.</div>
        ) : (
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-xs text-gray-400 uppercase mb-1">License Status</div>
              <span className={`text-sm px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[l.effective_status]}`}>
                {l.effective_status === 'active' ? '✓ ' : ''}{l.effective_status.toUpperCase()}
              </span>
            </div>
            <div><div className="text-xs text-gray-400 uppercase mb-1">License Type</div>{l.license_type.toUpperCase()}</div>
            <div><div className="text-xs text-gray-400 uppercase mb-1">Licensed To</div>{l.company_name}</div>
            <div><div className="text-xs text-gray-400 uppercase mb-1">License Scope</div>ONE AUTHORIZED INSTALLATION</div>
            <div><div className="text-xs text-gray-400 uppercase mb-1">Activated</div>{l.activation_date ? new Date(l.activation_date).toLocaleDateString() : '—'}</div>
            {l.license_type === 'trial' && l.trial_end_date && (
              <div><div className="text-xs text-gray-400 uppercase mb-1">Trial Ends</div>{new Date(l.trial_end_date).toLocaleDateString()}</div>
            )}
            <div>
              <div className="text-xs text-gray-400 uppercase mb-1">License ID</div>
              <button onClick={handleCopy} className="flex items-center gap-1.5 text-brand-600 hover:underline text-sm">
                <Copy size={12} /> {copied ? 'Copied!' : `#${l.id} — Copy`}
              </button>
            </div>
          </div>
        )}
      </section>

      {currentUser.role === 'admin' && <AdminLicenseManagement onChanged={load} />}

      {confirmDeactivate && (
        <ConfirmDialog
          title="Deactivate This Installation"
          message="This releases this license from the current installation, as the first step of moving it to a different computer. The app will require re-activation afterward. Continue?"
          confirmLabel="Deactivate"
          danger
          onConfirm={handleDeactivateInstallation}
          onCancel={() => setConfirmDeactivate(false)}
        />
      )}
    </>
  );
}

function AdminLicenseManagement({ onChanged }: { onChanged: () => void }) {
  const [licenses, setLicenses] = useState<LicenseRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<LicenseRecord | null>(null);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    try {
      setLicenses(await window.api.license.list({ search }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, [search]); // eslint-disable-line

  async function handleStatusChange(id: number, newStatus: string) {
    try {
      await window.api.license.updateStatus(id, newStatus);
      load(); onChanged();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function handleDelete() {
    if (!confirmDelete) return;
    try {
      await window.api.license.delete(confirmDelete.id);
      setConfirmDelete(null);
      load(); onChanged();
    } catch (e: any) {
      setError(e.message);
      setConfirmDelete(null);
    }
  }

  async function handleExport() {
    const rows = await window.api.license.export();
    exportToCsv('licenses', [
      { key: 'license_id', label: 'License ID' }, { key: 'company_name', label: 'Customer' },
      { key: 'license_type', label: 'Type' }, { key: 'status', label: 'Status' },
      { key: 'activation_date', label: 'Activated' }, { key: 'installation_id', label: 'Installation' },
      { key: 'notes', label: 'Notes' },
    ], rows);
  }

  return (
    <section className="bg-white border rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="font-semibold text-gray-800">Manage Licenses</h2>
          <p className="text-xs text-gray-500">View and administer licenses activated on this installation (Admin only)</p>
        </div>
        <button onClick={handleExport} className="btn-secondary text-sm flex items-center gap-1.5"><Download size={14} /> Export</button>
      </div>

      <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 text-blue-700 rounded-lg px-3 py-2 text-xs mb-3">
        <Info size={14} className="shrink-0 mt-0.5" />
        <span>
          New license keys are generated exclusively by your software provider (outside this application, using a
          private signing key this app never has access to). This screen manages licenses already activated here —
          it cannot create new ones.
        </span>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</div>}

      <div className="relative mb-3">
        <Search size={14} className="absolute left-3 top-2.5 text-gray-400" />
        <input className="input pl-8 w-64 py-1.5" placeholder="Search key or customer…" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="border rounded-lg overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-sm text-gray-400">Loading…</div>
        ) : licenses.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-400">No licenses have been activated on this installation yet.</div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-gray-50 text-gray-500 uppercase">
              <tr>
                <th className="text-left px-3 py-2">License ID</th><th className="text-left px-3 py-2">Customer</th>
                <th className="text-left px-3 py-2">Type</th><th className="text-left px-3 py-2">Status</th>
                <th className="text-left px-3 py-2">Activated</th><th className="text-left px-3 py-2">Installation</th>
                <th className="text-left px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {licenses.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 font-mono text-[10px]">{l.license_id ? l.license_id.slice(0, 8) + '…' : `#${l.id}`}</td>
                  <td className="px-3 py-2">{l.company_name}</td>
                  <td className="px-3 py-2">{l.license_type}</td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full ${STATUS_COLORS[l.effective_status]}`}>{l.effective_status}</span></td>
                  <td className="px-3 py-2">{l.activation_date ? new Date(l.activation_date).toLocaleDateString() : '—'}</td>
                  <td className="px-3 py-2 font-mono text-[10px]">{l.installation_id ? l.installation_id.slice(0, 8) + '…' : '—'}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      {l.effective_status !== 'suspended'
                        ? <button onClick={() => handleStatusChange(l.id, 'suspended')} className="text-amber-600 hover:underline">Suspend</button>
                        : <button onClick={() => handleStatusChange(l.id, 'active')} className="text-green-600 hover:underline">Reactivate</button>}
                      {l.effective_status !== 'deactivated'
                        ? <button onClick={() => handleStatusChange(l.id, 'deactivated')} className="text-red-600 hover:underline">Deactivate</button>
                        : <button onClick={() => handleStatusChange(l.id, 'active')} className="text-green-600 hover:underline">Reactivate</button>}
                      <button onClick={() => setConfirmDelete(l)} className="text-gray-400 hover:text-red-600 hover:underline">Delete</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="Delete License"
          message={`Delete the local license record for ${confirmDelete.company_name}? This cannot be undone. It will not affect any business data.`}
          confirmLabel="Delete" danger
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(null)}
        />
      )}
    </section>
  );
}
