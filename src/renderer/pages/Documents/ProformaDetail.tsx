import { useEffect, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog';
import PrintableDocument from '../../components/PrintableDocument';
import { centsToDisplay } from '../../lib/money';
import { PROFORMA_STATUSES, PROFORMA_STATUS_LABELS, PROFORMA_STATUS_COLORS } from '../../../shared/document-constants';

export default function ProformaDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [doc, setDoc] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [error, setError] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function load() {
    try {
      setDoc(await window.api.proforma.get(id));
      setCompany(await window.api.company.get());
    } catch (e: any) { setError(e.message); }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleStatus(status: string) {
    setStatusSaving(true);
    try { setDoc(await window.api.proforma.updateStatus(id, status)); }
    catch (e: any) { setError(e.message); }
    finally { setStatusSaving(false); }
  }
  async function handleDelete() {
    try { await window.api.proforma.delete(id); onBack(); }
    catch (e: any) { setError(e.message); setConfirmDelete(false); }
  }

  if (error && !doc) return <div className="text-sm text-red-600">{error}</div>;
  if (!doc || !company) return <div className="text-gray-400 text-sm">Loading…</div>;

  return (
    <div>
      {error && <div className="no-print text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</div>}
      <PrintableDocument
        company={company}
        docTitle="Proforma Invoice"
        docNumber={doc.proforma_number}
        docDate={doc.proforma_date}
        statusBadge={
          <select className={`text-xs px-2 py-0.5 rounded-full border-0 font-medium ${PROFORMA_STATUS_COLORS[doc.status]}`} value={doc.status} disabled={statusSaving} onChange={(e) => handleStatus(e.target.value)}>
            {PROFORMA_STATUSES.map((s) => <option key={s} value={s}>{PROFORMA_STATUS_LABELS[s]}</option>)}
          </select>
        }
        customerBlock={{ title: 'Bill To', name: doc.customer_name, lines: [doc.customer_contact, doc.billing_address] }}
        metaLeft={[{ label: 'Shipping Address', value: doc.shipping_address }, { label: 'Currency', value: doc.currency }]}
        metaRight={[{ label: 'Payment Terms', value: doc.payment_terms }, { label: 'Incoterm', value: doc.incoterm }]}
        columns={[
          { key: 'description', label: 'Description' },
          { key: 'quantity', label: 'Qty', align: 'right' },
          { key: 'unit_price_cents', label: 'Unit Price', align: 'right', render: (r) => centsToDisplay(r.unit_price_cents, doc.currency) },
          { key: 'line_total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.line_total_cents, doc.currency) },
        ]}
        rows={doc.items}
        totalsBlock={[
          { label: 'Subtotal', value: centsToDisplay(doc.subtotal_cents, doc.currency) },
          { label: 'Discount', value: centsToDisplay(doc.discount_cents, doc.currency) },
          { label: 'Total', value: centsToDisplay(doc.total_cents, doc.currency), bold: true },
        ]}
        termsNotes={[{ label: 'Bank Details', value: [doc.bank_name, doc.bank_account].filter(Boolean).join(' / ') }, { label: 'Notes', value: doc.notes }]}
        footerNote="This proforma invoice is for reference purposes prior to final shipment/payment arrangements."
        onBack={onBack}
        extraActions={doc.status === 'draft' ? <button onClick={() => setConfirmDelete(true)} className="text-sm text-red-600 hover:underline">Delete</button> : undefined}
      />
      {confirmDelete && (
        <ConfirmDialog title="Delete Proforma Invoice" message={`Delete draft ${doc.proforma_number}? This cannot be undone.`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setConfirmDelete(false)} />
      )}
    </div>
  );
}
