import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import type { CustomerRecord, ProductRecord, QuotationRecord } from '../../api';
import { centsToDisplay, displayToCents } from '../../lib/money';

interface LineItem { product_id: number | null; sku: string; description: string; quantity: string; unit_price: string; discount: string }
const emptyLine = (): LineItem => ({ product_id: null, sku: '', description: '', quantity: '', unit_price: '', discount: '0' });

export default function QuotationForm({
  initial, onClose, onSaved,
}: { initial?: QuotationRecord; onClose: () => void; onSaved: (id: number) => void }) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [customerId, setCustomerId] = useState(initial ? String(initial.customer_id) : '');
  const [quotationDate, setQuotationDate] = useState(initial?.quotation_date ?? new Date().toISOString().slice(0, 10));
  const [validUntil, setValidUntil] = useState(initial?.valid_until ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'USD');
  const [paymentTerms, setPaymentTerms] = useState(initial?.payment_terms ?? '');
  const [deliveryTerms, setDeliveryTerms] = useState(initial?.delivery_terms ?? '');
  const [shippingTerms, setShippingTerms] = useState(initial?.shipping_terms ?? '');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [internalNotes, setInternalNotes] = useState(initial?.internal_notes ?? '');
  const [items, setItems] = useState<LineItem[]>(
    initial?.items?.map((it) => ({ product_id: it.product_id, sku: it.sku ?? '', description: it.description ?? '', quantity: String(it.quantity), unit_price: (it.unit_price_cents / 100).toString(), discount: (it.discount_cents / 100).toString() }))
    ?? [emptyLine()]
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.customers.list({ status: 'active' }).then(setCustomers).catch(() => {});
    window.api.products.list({ status: 'active' }).then(setProducts).catch(() => {});
  }, []);

  function selectProduct(idx: number, productId: string) {
    const p = products.find((p) => p.id === Number(productId));
    setItems((prev) => prev.map((r, i) => i === idx ? {
      ...r, product_id: p?.id ?? null, sku: p?.sku ?? r.sku, description: p?.product_name ?? r.description,
      unit_price: p ? (p.selling_price_cents / 100).toString() : r.unit_price,
    } : r));
  }
  function addLine() { setItems((prev) => [...prev, emptyLine()]); }
  function removeLine(idx: number) { setItems((prev) => prev.filter((_, i) => i !== idx)); }

  const lineTotals = items.map((it) => Math.round((parseFloat(it.quantity) || 0) * displayToCents(it.unit_price || '0')) - displayToCents(it.discount || '0'));
  const subtotal = items.reduce((s, it) => s + Math.round((parseFloat(it.quantity) || 0) * displayToCents(it.unit_price || '0')), 0);
  const totalDiscount = items.reduce((s, it) => s + displayToCents(it.discount || '0'), 0);
  const total = subtotal - totalDiscount;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!customerId) return setError('Please select a customer.');
    const valid = items.filter((it) => it.quantity && it.unit_price);
    if (valid.length === 0) return setError('Add at least one item.');

    setSaving(true);
    const payload = {
      customer_id: Number(customerId), quotation_date: quotationDate, valid_until: validUntil || null,
      currency, payment_terms: paymentTerms, delivery_terms: deliveryTerms, shipping_terms: shippingTerms,
      notes, internal_notes: internalNotes,
      items: valid.map((it) => ({
        product_id: it.product_id, sku: it.sku, description: it.description, quantity: parseFloat(it.quantity),
        unit_price_cents: displayToCents(it.unit_price), discount_cents: displayToCents(it.discount || '0'),
      })),
    };
    try {
      const result = initial ? await window.api.quotations.update(initial.id, payload) : await window.api.quotations.create(payload);
      onSaved(result.id);
    } catch (e: any) {
      setError(e.message || 'Failed to save quotation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? `Edit ${initial.quotation_number}` : 'New Quotation'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="grid grid-cols-3 gap-4">
          <Field label="Customer *">
            <select className="input" value={customerId} onChange={(e) => {
              setCustomerId(e.target.value);
              const c = customers.find((c) => c.id === Number(e.target.value));
              if (c && !initial) { setCurrency(c.currency); setPaymentTerms(c.payment_terms ?? ''); }
            }}>
              <option value="">Select customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
            </select>
          </Field>
          <Field label="Quotation Date"><input className="input" type="date" value={quotationDate} onChange={(e) => setQuotationDate(e.target.value)} /></Field>
          <Field label="Valid Until"><input className="input" type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} /></Field>
          <Field label="Currency">
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {['USD', 'PKR', 'EUR', 'GBP', 'AED'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Payment Terms"><input className="input" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} /></Field>
          <Field label="Delivery Terms"><input className="input" value={deliveryTerms} onChange={(e) => setDeliveryTerms(e.target.value)} /></Field>
          <Field label="Shipping Terms / Incoterm"><input className="input" value={shippingTerms} onChange={(e) => setShippingTerms(e.target.value)} /></Field>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">Items</span>
            <button type="button" onClick={addLine} className="text-xs text-brand-600 flex items-center gap-1"><Plus size={14} /> Add Item</button>
          </div>
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr><th className="text-left px-3 py-2">Product</th><th className="text-right px-3 py-2 w-20">Qty</th><th className="text-right px-3 py-2 w-24">Price</th><th className="text-right px-3 py-2 w-24">Discount</th><th className="text-right px-3 py-2 w-24">Total</th><th className="w-8"></th></tr>
              </thead>
              <tbody className="divide-y">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">
                      <select className="input py-1" value={it.product_id ?? ''} onChange={(e) => selectProduct(idx, e.target.value)}>
                        <option value="">Custom…</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.product_name} ({p.sku})</option>)}
                      </select>
                      {!it.product_id && <input className="input py-1 mt-1" placeholder="Description" value={it.description} onChange={(e) => setItems((prev) => prev.map((r, i) => i === idx ? { ...r, description: e.target.value } : r))} />}
                    </td>
                    <td className="px-3 py-2"><input className="input py-1 text-right" type="number" min="0" step="any" value={it.quantity} onChange={(e) => setItems((prev) => prev.map((r, i) => i === idx ? { ...r, quantity: e.target.value } : r))} /></td>
                    <td className="px-3 py-2"><input className="input py-1 text-right" type="number" min="0" step="0.01" value={it.unit_price} onChange={(e) => setItems((prev) => prev.map((r, i) => i === idx ? { ...r, unit_price: e.target.value } : r))} /></td>
                    <td className="px-3 py-2"><input className="input py-1 text-right" type="number" min="0" step="0.01" value={it.discount} onChange={(e) => setItems((prev) => prev.map((r, i) => i === idx ? { ...r, discount: e.target.value } : r))} /></td>
                    <td className="px-3 py-2 text-right font-medium">{centsToDisplay(lineTotals[idx], currency)}</td>
                    <td className="px-3 py-2">{items.length > 1 && <button type="button" onClick={() => removeLine(idx)} className="text-gray-300 hover:text-red-500"><Trash2 size={14} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <Field label="Customer-Facing Notes"><textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
          <div className="space-y-2 text-sm">
            <Field label="Internal Notes (not shown on printed document)"><textarea className="input" rows={2} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} /></Field>
            <div className="flex items-center justify-between"><span className="text-gray-500">Subtotal</span><span className="font-medium">{centsToDisplay(subtotal, currency)}</span></div>
            <div className="flex items-center justify-between"><span className="text-gray-500">Discount</span><span className="font-medium">{centsToDisplay(totalDiscount, currency)}</span></div>
            <div className="flex items-center justify-between border-t pt-2 text-base font-bold"><span>Total</span><span>{centsToDisplay(total, currency)}</span></div>
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Saving…' : initial ? 'Save Changes' : 'Create Quotation'}</button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>{children}</label>;
}
