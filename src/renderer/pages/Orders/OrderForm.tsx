import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import type { CustomerRecord, ProductRecord, OrderRecord } from '../../api';
import { centsToDisplay, displayToCents } from '../../lib/money';

interface LineItem {
  product_id: number | null;
  sku: string;
  description: string;
  unit: string;
  quantity: string;
  unit_price: string;
}

const emptyLine = (): LineItem => ({ product_id: null, sku: '', description: '', unit: '', quantity: '', unit_price: '' });

function itemsFromOrder(order: OrderRecord): LineItem[] {
  return (order.items ?? []).map((it) => ({
    product_id: it.product_id,
    sku: it.sku ?? '',
    description: it.description ?? '',
    unit: it.unit ?? '',
    quantity: String(it.quantity),
    unit_price: (it.unit_price_cents / 100).toString(),
  }));
}

export default function OrderForm({
  initial, onClose, onSaved,
}: { initial?: OrderRecord; onClose: () => void; onSaved: (orderId: number) => void }) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [customerId, setCustomerId] = useState(initial ? String(initial.customer_id) : '');
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [orderDate, setOrderDate] = useState(initial?.order_date ?? new Date().toISOString().slice(0, 10));
  const [deliveryDate, setDeliveryDate] = useState(initial?.delivery_date ?? '');
  const [currency, setCurrency] = useState(initial?.currency ?? 'USD');
  const [paymentTerms, setPaymentTerms] = useState(initial?.payment_terms ?? '');
  const [shippingTerms, setShippingTerms] = useState(initial?.shipping_terms ?? '');
  const [discount, setDiscount] = useState(initial ? (initial.discount_cents / 100).toString() : '0');
  const [shippingCharges, setShippingCharges] = useState(initial ? (initial.shipping_charges_cents / 100).toString() : '0');
  const [otherCharges, setOtherCharges] = useState(initial ? (initial.other_charges_cents / 100).toString() : '0');
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const [items, setItems] = useState<LineItem[]>(initial ? itemsFromOrder(initial) : [emptyLine()]);

  useEffect(() => {
    window.api.customers.list({ status: 'active' }).then((list) => {
      setCustomers(list);
      if (initial) setSelectedCustomer(list.find((c) => c.id === initial.customer_id) ?? null);
    }).catch(() => {});
    window.api.products.list({ status: 'active' }).then(setProducts).catch(() => {});
  }, []); // eslint-disable-line

  function updateItem(idx: number, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function selectProduct(idx: number, productId: string) {
    const p = products.find((p) => p.id === Number(productId));
    if (!p) return updateItem(idx, { product_id: null });
    updateItem(idx, {
      product_id: p.id,
      sku: p.sku,
      description: p.product_name,
      unit: p.unit,
      // The order keeps its own price for this specific deal — selecting a
      // product only pre-fills the default selling price; it never writes
      // back to the product's own price.
      unit_price: (p.selling_price_cents / 100).toString(),
    });
  }

  function selectCustomer(id: string) {
    setCustomerId(id);
    const c = customers.find((c) => c.id === Number(id));
    setSelectedCustomer(c ?? null);
    if (c && !initial) setCurrency(c.currency);
  }

  function addLine() { setItems((prev) => [...prev, emptyLine()]); }
  function removeLine(idx: number) { setItems((prev) => prev.filter((_, i) => i !== idx)); }

  const lineTotals = items.map((it) => {
    const q = parseFloat(it.quantity) || 0;
    const price = displayToCents(it.unit_price || '0');
    return Math.round(q * price);
  });
  const subtotalCents = lineTotals.reduce((a, b) => a + b, 0);
  const discountCents = displayToCents(discount || '0');
  const shippingChargesCents = displayToCents(shippingCharges || '0');
  const otherChargesCents = displayToCents(otherCharges || '0');
  const totalCents = subtotalCents - discountCents + shippingChargesCents + otherChargesCents;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!customerId) return setError('Please select a customer.');
    const validItems = items.filter((it) => it.quantity && it.unit_price);
    if (validItems.length === 0) return setError('Add at least one item with quantity and unit price.');
    if (discountCents > subtotalCents) return setError('Discount cannot be greater than the subtotal.');
    if (deliveryDate && deliveryDate < orderDate) return setError('Delivery date cannot be earlier than the order date.');

    setSaving(true);
    const payload = {
      customer_id: Number(customerId),
      order_date: orderDate,
      delivery_date: deliveryDate || null,
      currency,
      payment_terms: paymentTerms,
      shipping_terms: shippingTerms,
      discount_cents: discountCents,
      shipping_charges_cents: shippingChargesCents,
      other_charges_cents: otherChargesCents,
      notes,
      items: validItems.map((it) => ({
        product_id: it.product_id,
        sku: it.sku,
        description: it.description,
        unit: it.unit,
        quantity: parseFloat(it.quantity),
        unit_price_cents: displayToCents(it.unit_price),
      })),
    };
    try {
      const order = initial
        ? await window.api.orders.update(initial.id, payload)
        : await window.api.orders.create(payload);
      onSaved(order.id);
    } catch (e: any) {
      setError(e.message || 'Failed to save order.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={initial ? `Edit Order ${initial.order_number}` : 'New Order'} onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

        <div className="grid grid-cols-3 gap-4">
          <Field label="Customer *">
            <select className="input" value={customerId} onChange={(e) => selectCustomer(e.target.value)}>
              <option value="">Select customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
            </select>
          </Field>
          <Field label="Order Date *">
            <input className="input" type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
          </Field>
          <Field label="Delivery Date">
            <input className="input" type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
          </Field>
        </div>

        {selectedCustomer && (
          <div className="bg-gray-50 border rounded-lg p-3 grid grid-cols-4 gap-3 text-xs">
            <div><span className="text-gray-400 block">Country</span>{selectedCustomer.country}</div>
            <div><span className="text-gray-400 block">Currency</span>{selectedCustomer.currency}</div>
            <div><span className="text-gray-400 block">Payment Terms</span>{selectedCustomer.payment_terms || '—'}</div>
            <div><span className="text-gray-400 block">Credit Limit</span>{centsToDisplay(selectedCustomer.credit_limit_cents, selectedCustomer.currency)}</div>
            <div className="col-span-4">
              <span className="text-gray-400 block">Current Outstanding Balance</span>
              <span className={selectedCustomer.outstanding_cents ? 'text-red-600 font-medium' : ''}>
                {centsToDisplay(selectedCustomer.outstanding_cents ?? 0, selectedCustomer.currency)}
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-4">
          <Field label="Currency">
            <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {['USD', 'PKR', 'EUR', 'GBP', 'AED'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Payment Terms">
            <input className="input" value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} placeholder="e.g. 30% advance, 70% on shipment" />
          </Field>
          <Field label="Shipping Terms">
            <input className="input" value={shippingTerms} onChange={(e) => setShippingTerms(e.target.value)} placeholder="e.g. FOB Karachi" />
          </Field>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-gray-700">Order Items</span>
            <button type="button" onClick={addLine} className="text-xs text-brand-600 flex items-center gap-1"><Plus size={14} /> Add Item</button>
          </div>
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-3 py-2 w-1/3">Product</th>
                  <th className="text-left px-3 py-2 w-20">Unit</th>
                  <th className="text-right px-3 py-2 w-24">Qty</th>
                  <th className="text-right px-3 py-2 w-28">Unit Price</th>
                  <th className="text-right px-3 py-2 w-28">Line Total</th>
                  <th className="w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {items.map((it, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2">
                      <select className="input py-1" value={it.product_id ?? ''} onChange={(e) => selectProduct(idx, e.target.value)}>
                        <option value="">Custom / select product…</option>
                        {products.map((p) => <option key={p.id} value={p.id}>{p.product_name} ({p.sku})</option>)}
                      </select>
                      {!it.product_id && (
                        <input
                          className="input py-1 mt-1"
                          placeholder="Description"
                          value={it.description}
                          onChange={(e) => updateItem(idx, { description: e.target.value })}
                        />
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <input className="input py-1" placeholder="Piece" value={it.unit} onChange={(e) => updateItem(idx, { unit: e.target.value })} />
                    </td>
                    <td className="px-3 py-2">
                      <input className="input py-1 text-right" type="number" min="0" step="any" value={it.quantity} onChange={(e) => updateItem(idx, { quantity: e.target.value })} />
                    </td>
                    <td className="px-3 py-2">
                      <input className="input py-1 text-right" type="number" min="0" step="0.01" value={it.unit_price} onChange={(e) => updateItem(idx, { unit_price: e.target.value })} />
                    </td>
                    <td className="px-3 py-2 text-right font-medium">{centsToDisplay(lineTotals[idx], currency)}</td>
                    <td className="px-3 py-2">
                      {items.length > 1 && (
                        <button type="button" onClick={() => removeLine(idx)} className="text-gray-300 hover:text-red-500"><Trash2 size={14} /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6">
          <Field label="Notes">
            <textarea className="input" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <div className="space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Subtotal</span>
              <span className="font-medium">{centsToDisplay(subtotalCents, currency)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Discount</span>
              <input className="input py-1 w-32 text-right" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Shipping Charges</span>
              <input className="input py-1 w-32 text-right" type="number" min="0" step="0.01" value={shippingCharges} onChange={(e) => setShippingCharges(e.target.value)} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-500">Other Charges</span>
              <input className="input py-1 w-32 text-right" type="number" min="0" step="0.01" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} />
            </div>
            <div className="flex items-center justify-between border-t pt-2 text-base font-bold">
              <span>Grand Total</span>
              <span>{centsToDisplay(totalCents, currency)}</span>
            </div>
          </div>
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">
            {saving ? 'Saving…' : initial ? 'Save Changes' : 'Create Order'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
