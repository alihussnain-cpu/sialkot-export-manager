import { useEffect, useState } from 'react';
import { ArrowLeft, Pencil, ArrowRightCircle } from 'lucide-react';
import ConfirmDialog from '../../components/ConfirmDialog';
import PrintableDocument from '../../components/PrintableDocument';
import { centsToDisplay } from '../../lib/money';
import { QUOTATION_STATUSES, QUOTATION_STATUS_LABELS, QUOTATION_STATUS_COLORS } from '../../../shared/document-constants';
import QuotationForm from './QuotationForm';
import OrderDetail from '../Orders/OrderDetail';

export default function QuotationDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [quotation, setQuotation] = useState<any>(null);
  const [company, setCompany] = useState<any>(null);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [confirmConvert, setConfirmConvert] = useState(false);
  const [openOrderId, setOpenOrderId] = useState<number | null>(null);
  const [statusSaving, setStatusSaving] = useState(false);

  async function load() {
    try {
      setQuotation(await window.api.quotations.get(id));
      setCompany(await window.api.company.get());
    } catch (e: any) {
      setError(e.message || 'Failed to load quotation.');
    }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleStatusChange(status: string) {
    setStatusSaving(true);
    setError('');
    try {
      setQuotation(await window.api.quotations.updateStatus(id, status));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setStatusSaving(false);
    }
  }

  async function handleConvert() {
    try {
      const result = await window.api.quotations.convertToOrder(id);
      setConfirmConvert(false);
      setOpenOrderId(result.order_id);
    } catch (e: any) {
      setError(e.message);
      setConfirmConvert(false);
    }
  }

  if (openOrderId !== null) return <OrderDetail id={openOrderId} onBack={() => { setOpenOrderId(null); load(); }} />;
  if (error && !quotation) return <div className="text-sm text-red-600">{error}</div>;
  if (!quotation || !company) return <div className="text-gray-400 text-sm">Loading…</div>;

  const isDraft = quotation.status === 'draft';
  const isConverted = quotation.status === 'converted';

  return (
    <div>
      <div className="no-print flex items-center justify-between mb-3">
        <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft size={15} /> Back to Quotations
        </button>
        <div className="flex items-center gap-2">
          {isDraft && (
            <button onClick={() => setEditOpen(true)} className="btn-secondary text-sm flex items-center gap-1.5"><Pencil size={14} /> Edit</button>
          )}
          {quotation.status === 'accepted' && !isConverted && (
            <button onClick={() => setConfirmConvert(true)} className="btn-primary text-sm flex items-center gap-1.5"><ArrowRightCircle size={14} /> Convert to Order</button>
          )}
          <select
            className={`text-sm px-3 py-1.5 rounded-lg border-0 font-medium ${QUOTATION_STATUS_COLORS[quotation.status]}`}
            value={quotation.status} disabled={statusSaving || isConverted}
            onChange={(e) => handleStatusChange(e.target.value)}
          >
            {QUOTATION_STATUSES.filter((s) => s !== 'converted').map((s) => <option key={s} value={s}>{QUOTATION_STATUS_LABELS[s]}</option>)}
            {isConverted && <option value="converted">Converted</option>}
          </select>
        </div>
      </div>

      {error && <div className="no-print text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</div>}
      {isConverted && (
        <div className="no-print text-sm bg-purple-50 text-purple-700 border border-purple-100 rounded-lg px-3 py-2 mb-3">
          This quotation was converted to order <button className="underline font-medium" onClick={() => setOpenOrderId(quotation.converted_order_id)}>view order</button>. It's now read-only.
        </div>
      )}

      <PrintableDocument
        company={company}
        docTitle="Quotation"
        docNumber={quotation.quotation_number}
        docDate={quotation.quotation_date}
        statusBadge={<span className={`text-xs px-2 py-0.5 rounded-full ${QUOTATION_STATUS_COLORS[quotation.status]}`}>{QUOTATION_STATUS_LABELS[quotation.status]}</span>}
        customerBlock={{ title: 'Quotation For', name: quotation.customer_name, lines: [quotation.customer_contact, quotation.customer_address] }}
        metaLeft={[
          { label: 'Valid Until', value: quotation.valid_until ? new Date(quotation.valid_until).toLocaleDateString() : '—' },
          { label: 'Currency', value: quotation.currency },
        ]}
        metaRight={[
          { label: 'Payment Terms', value: quotation.payment_terms },
          { label: 'Delivery Terms', value: quotation.delivery_terms },
        ]}
        columns={[
          { key: 'description', label: 'Description' },
          { key: 'quantity', label: 'Qty', align: 'right' },
          { key: 'unit_price_cents', label: 'Unit Price', align: 'right', render: (r) => centsToDisplay(r.unit_price_cents, quotation.currency) },
          { key: 'line_total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.line_total_cents, quotation.currency) },
        ]}
        rows={quotation.items}
        totalsBlock={[
          { label: 'Subtotal', value: centsToDisplay(quotation.subtotal_cents, quotation.currency) },
          { label: 'Discount', value: centsToDisplay(quotation.discount_cents, quotation.currency) },
          { label: 'Total', value: centsToDisplay(quotation.total_cents, quotation.currency), bold: true },
        ]}
        termsNotes={[{ label: 'Shipping Terms', value: quotation.shipping_terms }, { label: 'Notes', value: quotation.notes }]}
        footerNote="This quotation is valid until the date shown above. Prices are subject to change after expiry."
        onBack={onBack}
      />

      {editOpen && <QuotationForm initial={quotation} onClose={() => setEditOpen(false)} onSaved={() => { setEditOpen(false); load(); }} />}
      {confirmConvert && (
        <ConfirmDialog
          title="Convert to Order"
          message={`This will create a new Order with the exact items, quantities, and prices from ${quotation.quotation_number}. The quotation will be marked Converted and can no longer be edited. Continue?`}
          confirmLabel="Convert"
          onConfirm={handleConvert}
          onCancel={() => setConfirmConvert(false)}
        />
      )}
    </div>
  );
}
