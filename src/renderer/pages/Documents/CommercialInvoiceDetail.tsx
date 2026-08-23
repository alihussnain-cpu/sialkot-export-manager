import { useEffect, useState } from 'react';
import ConfirmDialog from '../../components/ConfirmDialog';
import PrintableDocument from '../../components/PrintableDocument';
import { centsToDisplay } from '../../lib/money';
import { CI_STATUSES, CI_STATUS_LABELS, CI_STATUS_COLORS } from '../../../shared/document-constants';

export default function CommercialInvoiceDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [doc, setDoc] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [error, setError] = useState('');
  const [statusSaving, setStatusSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function load() {
    try {
      setDoc(await window.api.commercialInvoices.get(id));
      setCompany(await window.api.company.get());
    } catch (e: any) { setError(e.message); }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleStatus(status: string) {
    setStatusSaving(true);
    try { setDoc(await window.api.commercialInvoices.updateStatus(id, status)); }
    catch (e: any) { setError(e.message); }
    finally { setStatusSaving(false); }
  }
  async function handleDelete() {
    try { await window.api.commercialInvoices.delete(id); onBack(); }
    catch (e: any) { setError(e.message); setConfirmDelete(false); }
  }

  if (error && !doc) return <div className="text-sm text-red-600">{error}</div>;
  if (!doc || !company) return <div className="text-gray-400 text-sm">Loading…</div>;

  return (
    <div>
      {error && <div className="no-print text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</div>}
      <PrintableDocument
        company={company}
        docTitle="Commercial Invoice"
        docNumber={doc.invoice_number}
        docDate={doc.invoice_date}
        statusBadge={
          <select className={`text-xs px-2 py-0.5 rounded-full border-0 font-medium ${CI_STATUS_COLORS[doc.status]}`} value={doc.status} disabled={statusSaving} onChange={(e) => handleStatus(e.target.value)}>
            {CI_STATUSES.map((s) => <option key={s} value={s}>{CI_STATUS_LABELS[s]}</option>)}
          </select>
        }
        customerBlock={{ title: 'Buyer', name: doc.customer_name, lines: [doc.customer_contact, doc.customer_address] }}
        metaLeft={[
          { label: 'Shipment', value: doc.shipment_number },
          { label: 'Destination', value: doc.destination_country },
          { label: 'Incoterm', value: doc.incoterm },
        ]}
        metaRight={[
          { label: 'Port of Loading', value: doc.port_of_loading },
          { label: 'Port of Discharge', value: doc.port_of_discharge },
          { label: 'Currency', value: doc.currency },
        ]}
        columns={[
          { key: 'description', label: 'Description' },
          { key: 'hs_code', label: 'HS Code' },
          { key: 'country_of_origin', label: 'Origin' },
          { key: 'quantity', label: 'Qty', align: 'right' },
          { key: 'net_weight', label: 'Net Wt', align: 'right', render: (r) => r.net_weight ?? '—' },
          { key: 'unit_price_cents', label: 'Unit Price', align: 'right', render: (r) => centsToDisplay(r.unit_price_cents, doc.currency) },
          { key: 'line_total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.line_total_cents, doc.currency) },
        ]}
        rows={doc.items}
        totalsBlock={[
          { label: 'Subtotal', value: centsToDisplay(doc.subtotal_cents, doc.currency) },
          { label: 'Freight', value: centsToDisplay(doc.freight_cents, doc.currency) },
          { label: 'Other Charges', value: centsToDisplay(doc.other_charges_cents, doc.currency) },
          { label: 'Grand Total', value: centsToDisplay(doc.total_cents, doc.currency), bold: true },
        ]}
        termsNotes={[{ label: 'Payment Terms', value: doc.payment_terms }, { label: 'Notes', value: doc.notes }]}
        footerNote="Final commercial document for the actual shipment referenced above."
        onBack={onBack}
        extraActions={doc.status === 'draft' ? <button onClick={() => setConfirmDelete(true)} className="text-sm text-red-600 hover:underline">Delete</button> : undefined}
      />
      {confirmDelete && (
        <ConfirmDialog title="Delete Commercial Invoice" message={`Delete draft ${doc.invoice_number}? This cannot be undone.`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setConfirmDelete(false)} />
      )}
    </div>
  );
}
