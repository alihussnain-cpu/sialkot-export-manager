import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import type { CustomerRecord, OrderRecord } from '../../api';
import { SHIPPING_METHODS, SHIPPING_METHOD_LABELS } from '../../../shared/production-constants';

interface ItemRow {
  orderItemId: string;
  quantity: string;
  label: string;
  remaining: number;
}

export default function ShipmentForm({
  presetCustomerId, presetOrderId, onClose, onSaved,
}: {
  presetCustomerId?: number;
  presetOrderId?: number;
  onClose: () => void;
  onSaved: (id: number) => void;
}) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [customerId, setCustomerId] = useState(presetCustomerId ? String(presetCustomerId) : '');
  const [customerOrders, setCustomerOrders] = useState<OrderRecord[]>([]);
  const [availableItems, setAvailableItems] = useState<Array<{ id: number; orderId: number; label: string; remaining: number }>>([]);
  const [items, setItems] = useState<ItemRow[]>([{ orderItemId: '', quantity: '', label: '', remaining: 0 }]);
  const [prefilledFromOrder, setPrefilledFromOrder] = useState(false);

  const [shipmentDate, setShipmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedArrival, setExpectedArrival] = useState('');
  const [shippingMethod, setShippingMethod] = useState('sea');
  const [carrier, setCarrier] = useState('');
  const [trackingNumber, setTrackingNumber] = useState('');
  const [containerNumber, setContainerNumber] = useState('');
  const [destinationCountry, setDestinationCountry] = useState('');
  const [portOfLoading, setPortOfLoading] = useState('Karachi');
  const [portOfDischarge, setPortOfDischarge] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    window.api.customers.list({ status: 'active' }).then(setCustomers).catch(() => {});
  }, []);

  useEffect(() => {
    if (!customerId) { setCustomerOrders([]); setAvailableItems([]); return; }
    (async () => {
      const orders = await window.api.orders.list({ customerId: Number(customerId), status: 'all' });
      setCustomerOrders(orders);
      const allItems: Array<{ id: number; orderId: number; label: string; remaining: number }> = [];
      for (const order of orders) {
        const full = await window.api.orders.get(order.id);
        const shipSummary = await window.api.shipments.orderSummary(order.id);
        for (const item of full.items ?? []) {
          const summaryItem = shipSummary.items.find((s: any) => s.order_item_id === item.id);
          // Available-to-ship is production-aware (accepted units minus
          // already-reserved) once production tracking exists for the
          // order; otherwise it falls back to the ordered-quantity figure
          // — matches exactly what the backend will actually enforce, so
          // the UI never shows a number larger than what can really ship.
          const remaining = summaryItem ? (summaryItem.available_to_ship ?? summaryItem.remaining_quantity) : item.quantity;
          if (remaining > 0) {
            allItems.push({ id: item.id, orderId: order.id, label: `${order.order_number} — ${item.product_name || item.description || 'Item'} (${remaining} available to ship)`, remaining });
          }
        }
      }
      setAvailableItems(allItems);
      const cust = customers.find((c) => c.id === Number(customerId));
      if (cust?.country) setDestinationCountry(cust.country);

      // Pre-fill item rows from the order this shipment was launched from,
      // so the user doesn't have to re-pick items they already chose to
      // ship by clicking "Create Shipment" on that order's detail page.
      if (presetOrderId && !prefilledFromOrder) {
        const orderItems = allItems.filter((a) => a.orderId === presetOrderId);
        if (orderItems.length > 0) {
          setItems(orderItems.map((a) => ({ orderItemId: String(a.id), quantity: '', label: a.label, remaining: a.remaining })));
        }
        setPrefilledFromOrder(true);
      }
    })();
  }, [customerId]); // eslint-disable-line

  function addRow() { setItems((prev) => [...prev, { orderItemId: '', quantity: '', label: '', remaining: 0 }]); }
  function removeRow(idx: number) { setItems((prev) => prev.filter((_, i) => i !== idx)); }
  function selectItem(idx: number, orderItemId: string) {
    const found = availableItems.find((a) => String(a.id) === orderItemId);
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, orderItemId, label: found?.label ?? '', remaining: found?.remaining ?? 0 } : r)));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!customerId) return setError('Please select a customer.');
    const validItems = items.filter((it) => it.orderItemId && it.quantity);
    if (validItems.length === 0) return setError('Add at least one item to ship.');
    for (const it of validItems) {
      if (Number(it.quantity) > it.remaining) return setError(`Quantity for "${it.label}" exceeds what's available to ship (${it.remaining}).`);
    }

    setSaving(true);
    try {
      const shipment = await window.api.shipments.create({
        customer_id: Number(customerId),
        shipment_date: shipmentDate,
        expected_arrival_date: expectedArrival || null,
        shipping_method: shippingMethod,
        carrier, tracking_number: trackingNumber, container_number: containerNumber,
        destination_country: destinationCountry, port_of_loading: portOfLoading, port_of_discharge: portOfDischarge,
        notes,
        items: validItems.map((it) => ({ order_item_id: Number(it.orderItemId), quantity: Number(it.quantity) })),
      });
      onSaved(shipment.id);
    } catch (e: any) {
      setError(e.message || 'Failed to create shipment.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="New Shipment" onClose={onClose} wide>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

        <div className="grid grid-cols-3 gap-4">
          <Field label="Customer *">
            <select className="input" value={customerId} onChange={(e) => setCustomerId(e.target.value)} disabled={!!presetCustomerId}>
              <option value="">Select customer…</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
            </select>
          </Field>
          <Field label="Shipment Date">
            <input className="input" type="date" value={shipmentDate} onChange={(e) => setShipmentDate(e.target.value)} />
          </Field>
          <Field label="Expected Arrival">
            <input className="input" type="date" value={expectedArrival} onChange={(e) => setExpectedArrival(e.target.value)} />
          </Field>
          <Field label="Shipping Method">
            <select className="input" value={shippingMethod} onChange={(e) => setShippingMethod(e.target.value)}>
              {SHIPPING_METHODS.map((m) => <option key={m} value={m}>{SHIPPING_METHOD_LABELS[m]}</option>)}
            </select>
          </Field>
          <Field label="Carrier">
            <input className="input" value={carrier} onChange={(e) => setCarrier(e.target.value)} />
          </Field>
          <Field label="Destination Country">
            <input className="input" value={destinationCountry} onChange={(e) => setDestinationCountry(e.target.value)} />
          </Field>
          <Field label="Port of Loading">
            <input className="input" value={portOfLoading} onChange={(e) => setPortOfLoading(e.target.value)} />
          </Field>
          <Field label="Port of Discharge">
            <input className="input" value={portOfDischarge} onChange={(e) => setPortOfDischarge(e.target.value)} />
          </Field>
          <Field label="Tracking Number">
            <input className="input" value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} />
          </Field>
          <Field label="Container Number">
            <input className="input" value={containerNumber} onChange={(e) => setContainerNumber(e.target.value)} />
          </Field>
        </div>

        {customerId && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Items to Ship (can span multiple orders)</span>
              <button type="button" onClick={addRow} className="text-xs text-brand-600 flex items-center gap-1"><Plus size={14} /> Add Item</button>
            </div>
            {availableItems.length === 0 && customerOrders.length > 0 && (
              <div className="text-xs text-gray-400 mb-2">No items are currently available to ship for this customer's orders.</div>
            )}
            {items.map((row, idx) => (
              <div key={idx} className="flex gap-2 mb-2">
                <select className="input flex-1" value={row.orderItemId} onChange={(e) => selectItem(idx, e.target.value)}>
                  <option value="">Select order item…</option>
                  {availableItems.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
                </select>
                <input className="input w-28 text-right" type="number" min="0" step="any" placeholder="Qty"
                  value={row.quantity} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} />
                {items.length > 1 && (
                  <button type="button" onClick={() => removeRow(idx)} className="text-gray-300 hover:text-red-500"><Trash2 size={14} /></button>
                )}
              </div>
            ))}
          </div>
        )}

        <Field label="Notes">
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Creating…' : 'Create Shipment'}</button>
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
