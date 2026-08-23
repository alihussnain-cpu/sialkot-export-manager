import { useEffect, useState } from 'react';
import { ArrowLeft, Printer } from 'lucide-react';
import ConfirmDialog from '../../components/ConfirmDialog';
import { PL_STATUSES, PL_STATUS_LABELS, PL_STATUS_COLORS } from '../../../shared/document-constants';

export default function PackingListDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [doc, setDoc] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [error, setError] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function load() {
    try {
      setDoc(await window.api.packingLists.get(id));
      setCompany(await window.api.company.get());
    } catch (e: any) { setError(e.message); }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleStatus(status: string) {
    setStatusSaving(true);
    try { setDoc(await window.api.packingLists.updateStatus(id, status)); }
    catch (e: any) { setError(e.message); }
    finally { setStatusSaving(false); }
  }
  async function handleDelete() {
    try { await window.api.packingLists.delete(id); onBack(); }
    catch (e: any) { setError(e.message); setConfirmDelete(false); }
  }

  if (error && !doc) return <div className="text-sm text-red-600">{error}</div>;
  if (!doc || !company) return <div className="text-gray-400 text-sm">Loading…</div>;

  return (
    <div>
      <div className="no-print flex items-center justify-between mb-4">
        <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"><ArrowLeft size={15} /> Back</button>
        <div className="flex items-center gap-2">
          {doc.status === 'draft' && <button onClick={() => setConfirmDelete(true)} className="text-sm text-red-600 hover:underline">Delete</button>}
          <select className={`text-sm px-3 py-1.5 rounded-lg border-0 font-medium ${PL_STATUS_COLORS[doc.status]}`} value={doc.status} disabled={statusSaving} onChange={(e) => handleStatus(e.target.value)}>
            {PL_STATUSES.map((s) => <option key={s} value={s}>{PL_STATUS_LABELS[s]}</option>)}
          </select>
          <button onClick={() => window.print()} className="btn-primary flex items-center gap-1.5 text-sm"><Printer size={14} /> Print / Save as PDF</button>
        </div>
      </div>
      {error && <div className="no-print text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</div>}

      <div className="printable-document bg-white border rounded-xl shadow-sm max-w-3xl mx-auto p-10 text-sm text-gray-800">
        <div className="flex items-start justify-between border-b pb-6 mb-6">
          <div>
            <h1 className="text-xl font-bold text-brand-900">{company.company_name}</h1>
            <p className="text-xs text-gray-500 mt-1">{[company.address, `${company.city}, ${company.country}`].filter(Boolean).join(', ')}</p>
          </div>
          <div className="text-right">
            <h2 className="text-lg font-bold uppercase text-gray-700">Packing List</h2>
            <p className="text-sm font-mono text-gray-600 mt-1">{doc.packing_list_number}</p>
            <p className="text-xs text-gray-400">{new Date(doc.packing_date).toLocaleDateString()}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-6 text-xs">
          <div>
            <div className="text-gray-400 uppercase font-semibold mb-1">Customer</div>
            <div className="font-medium text-gray-800">{doc.customer_name}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><span className="text-gray-400 block">Shipment</span>{doc.shipment_number}</div>
            <div><span className="text-gray-400 block">Destination</span>{doc.destination_country || '—'}</div>
          </div>
        </div>

        <div className="space-y-4 mb-6">
          {doc.packages.map((pkg: any) => (
            <div key={pkg.id} className="border rounded-lg overflow-hidden">
              <div className="bg-gray-50 px-3 py-2 flex justify-between text-xs font-medium">
                <span>Package {pkg.package_number} — {pkg.package_type}{pkg.dimensions ? ` (${pkg.dimensions})` : ''}</span>
                <span className="text-gray-500">Net {pkg.net_weight ?? '—'} kg · Gross {pkg.gross_weight ?? '—'} kg</span>
              </div>
              <table className="w-full text-xs">
                <tbody className="divide-y">
                  {pkg.items.map((it: any) => (
                    <tr key={it.id}><td className="px-3 py-1.5">{it.description}</td><td className="px-3 py-1.5 text-right font-medium w-24">{it.quantity} units</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>

        <div className="flex justify-end mb-6">
          <div className="w-64 space-y-1 text-sm">
            <div className="flex justify-between text-gray-600"><span>Total Packages</span><span>{doc.total_packages}</span></div>
            <div className="flex justify-between text-gray-600"><span>Total Quantity</span><span>{doc.total_quantity} units</span></div>
            <div className="flex justify-between text-gray-600"><span>Total Net Weight</span><span>{doc.total_net_weight} kg</span></div>
            <div className="flex justify-between font-bold border-t pt-1.5 mt-1"><span>Total Gross Weight</span><span>{doc.total_gross_weight} kg</span></div>
          </div>
        </div>

        {doc.notes && <p className="text-xs text-gray-600 border-t pt-3">{doc.notes}</p>}
      </div>

      {confirmDelete && (
        <ConfirmDialog title="Delete Packing List" message={`Delete draft ${doc.packing_list_number}? This cannot be undone.`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setConfirmDelete(false)} />
      )}
    </div>
  );
}
