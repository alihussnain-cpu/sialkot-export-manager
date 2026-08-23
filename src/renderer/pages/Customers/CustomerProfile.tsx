import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { centsToDisplay } from '../../lib/money';
import EmptyState from '../../components/EmptyState';
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS } from '../../../shared/order-constants';
import { PAYMENT_METHOD_LABELS } from '../../../shared/finance-constants';
import OrderDetail from '../Orders/OrderDetail';
import PaymentDetail from '../Payments/PaymentDetail';
import ShipmentDetail from '../Shipments/ShipmentDetail';
import { SHIPMENT_STATUS_LABELS, SHIPMENT_STATUS_COLORS } from '../../../shared/production-constants';

type Tab = 'overview' | 'orders' | 'payments' | 'shipments' | 'invoices' | 'notes';

export default function CustomerProfile({ id, onBack }: { id: number; onBack: () => void }) {
  const [data, setData] = useState<any>(null);
  const [shipments, setShipments] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [openOrderId, setOpenOrderId] = useState<number | null>(null);
  const [openPaymentId, setOpenPaymentId] = useState<number | null>(null);
  const [openShipmentId, setOpenShipmentId] = useState<number | null>(null);

  async function load() {
    try {
      setData(await window.api.customers.profile(id));
      setShipments(await window.api.shipments.customerHistory(id));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  if (openOrderId !== null) {
    return <OrderDetail id={openOrderId} onBack={() => { setOpenOrderId(null); load(); }} />;
  }
  if (openPaymentId !== null) {
    return <PaymentDetail id={openPaymentId} onBack={() => { setOpenPaymentId(null); load(); }} />;
  }
  if (openShipmentId !== null) {
    return <ShipmentDetail id={openShipmentId} onBack={() => { setOpenShipmentId(null); load(); }} />;
  }

  if (error) return <div className="text-sm text-red-600">{error}</div>;
  if (!data) return <div className="text-gray-400 text-sm">Loading…</div>;

  const { customer, total_orders, total_sales_cents, total_paid_cents, outstanding_cents, last_order_date, orders, payments, invoices } = data;

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft size={15} /> Back to Customers
      </button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">{customer.company_name}</h1>
          <p className="text-sm text-gray-500">{customer.customer_code} · {customer.country}{customer.city ? `, ${customer.city}` : ''}</p>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full ${customer.is_archived ? 'bg-gray-100 text-gray-500' : 'bg-green-50 text-green-700'}`}>
          {customer.is_archived ? 'Archived' : 'Active'}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-4">
        <Stat label="Total Orders" value={total_orders} />
        <Stat label="Total Sales" value={centsToDisplay(total_sales_cents, customer.currency)} />
        <Stat label="Amount Received" value={centsToDisplay(total_paid_cents, customer.currency)} />
        <Stat label="Outstanding" value={centsToDisplay(outstanding_cents, customer.currency)} highlight={outstanding_cents > 0} />
        <Stat label="Last Order" value={last_order_date ? new Date(last_order_date).toLocaleDateString() : '—'} />
      </div>

      <div className="flex gap-1 border-b">
        {(['overview', 'orders', 'payments', 'shipments', 'invoices', 'notes'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize border-b-2 -mb-px ${tab === t ? 'border-brand-600 text-brand-700 font-medium' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="bg-white border rounded-xl p-5 grid grid-cols-2 gap-4 text-sm">
          <Info label="Contact Person" value={customer.contact_person} />
          <Info label="Phone" value={customer.phone} />
          <Info label="WhatsApp" value={customer.whatsapp} />
          <Info label="Email" value={customer.email} />
          <Info label="Website" value={customer.website} />
          <Info label="Currency" value={customer.currency} />
          <Info label="Payment Terms" value={customer.payment_terms} />
          <Info label="Credit Limit" value={centsToDisplay(customer.credit_limit_cents, customer.currency)} />
          <Info label="Address" value={customer.address} full />
        </div>
      )}

      {tab === 'orders' && (
        orders.length === 0
          ? <EmptyState title="No orders yet" description="Create an order for this customer from the Orders page to see it here." />
          : <OrdersMiniTable orders={orders} onOpen={(orderId) => setOpenOrderId(orderId)} />
      )}
      {tab === 'payments' && (
        payments.length === 0
          ? <EmptyState title="No payments yet" description="Record a payment from this customer on the Payments page to see it here." />
          : <PaymentsMiniTable payments={payments} onOpen={(paymentId) => setOpenPaymentId(paymentId)} />
      )}
      {tab === 'shipments' && (
        !shipments || shipments.length === 0
          ? <EmptyState title="No shipments yet" description="Shipments to this customer will appear here once created from the Shipments page." />
          : (
            <div className="bg-white border rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                  <tr>
                    <th className="text-left px-4 py-2">Shipment</th>
                    <th className="text-left px-4 py-2">Date</th>
                    <th className="text-left px-4 py-2">Destination</th>
                    <th className="text-right px-4 py-2">Units</th>
                    <th className="text-left px-4 py-2">Status</th>
                    <th className="text-left px-4 py-2">Tracking</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shipments.map((s: any) => (
                    <tr key={s.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => setOpenShipmentId(s.id)}>
                      <td className="px-4 py-2 font-medium text-brand-700">{s.shipment_number}</td>
                      <td className="px-4 py-2">{s.shipment_date ? new Date(s.shipment_date).toLocaleDateString() : '—'}</td>
                      <td className="px-4 py-2">{s.destination_country || '—'}</td>
                      <td className="px-4 py-2 text-right">{s.total_units}</td>
                      <td className="px-4 py-2"><span className={`text-xs px-2 py-0.5 rounded-full ${SHIPMENT_STATUS_COLORS[s.status]}`}>{SHIPMENT_STATUS_LABELS[s.status]}</span></td>
                      <td className="px-4 py-2 text-gray-500">{s.tracking_number || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
      )}

      {tab === 'invoices' && (
        invoices.length === 0
          ? <EmptyState title="No invoices yet" description="Invoices issued to this customer will appear here once the Invoices module is built." />
          : <SimpleTable rows={invoices} columns={['invoice_number', 'invoice_date', 'status', 'total_cents']} />
      )}
      {tab === 'notes' && (
        <div className="bg-white border rounded-xl p-5 text-sm text-gray-700 whitespace-pre-wrap">
          {customer.notes || <span className="text-gray-400">No notes for this customer yet.</span>}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: any; highlight?: boolean }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-lg font-bold mt-1 ${highlight ? 'text-red-600' : 'text-gray-800'}`}>{value}</div>
    </div>
  );
}

function Info({ label, value, full }: { label: string; value: any; full?: boolean }) {
  return (
    <div className={full ? 'col-span-2' : ''}>
      <div className="text-xs text-gray-400">{label}</div>
      <div className="text-gray-800">{value || '—'}</div>
    </div>
  );
}

function SimpleTable({ rows, columns }: { rows: any[]; columns: string[] }) {
  return (
    <div className="bg-white border rounded-xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
          <tr>{columns.map((c) => <th key={c} className="text-left px-4 py-2">{c.replace(/_/g, ' ')}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c) => <td key={c} className="px-4 py-2">{c.endsWith('_cents') ? centsToDisplay(r[c]) : String(r[c] ?? '—')}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PaymentsMiniTable({ payments, onOpen }: { payments: any[]; onOpen: (paymentId: number) => void }) {
  return (
    <div className="bg-white border rounded-xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
          <tr>
            <th className="text-left px-4 py-2">Payment #</th>
            <th className="text-left px-4 py-2">Date</th>
            <th className="text-left px-4 py-2">Order(s)</th>
            <th className="text-right px-4 py-2">Amount</th>
            <th className="text-left px-4 py-2">Method</th>
            <th className="text-left px-4 py-2">Reference</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {payments.map((p) => (
            <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => onOpen(p.id)}>
              <td className="px-4 py-2 font-medium text-brand-700">{p.payment_number}</td>
              <td className="px-4 py-2">{new Date(p.payment_date).toLocaleDateString()}</td>
              <td className="px-4 py-2 text-gray-500">{p.allocated_orders || '—'}</td>
              <td className="px-4 py-2 text-right font-medium text-green-600">{centsToDisplay(p.amount_cents, p.currency)}</td>
              <td className="px-4 py-2 capitalize">{PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method ?? '—'}</td>
              <td className="px-4 py-2 text-gray-500">{p.reference || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OrdersMiniTable({ orders, onOpen }: { orders: any[]; onOpen: (orderId: number) => void }) {
  return (
    <div className="bg-white border rounded-xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
          <tr>
            <th className="text-left px-4 py-2">Order #</th>
            <th className="text-left px-4 py-2">Date</th>
            <th className="text-right px-4 py-2">Total</th>
            <th className="text-right px-4 py-2">Profit</th>
            <th className="text-left px-4 py-2">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {orders.map((o) => (
            <tr key={o.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => onOpen(o.id)}>
              <td className="px-4 py-2 font-medium text-brand-700">{o.order_number}</td>
              <td className="px-4 py-2">{new Date(o.order_date).toLocaleDateString()}</td>
              <td className="px-4 py-2 text-right">{centsToDisplay(o.total_cents, o.currency)}</td>
              <td className="px-4 py-2 text-right">
                {o.total_cost_cents !== undefined
                  ? <span className={o.total_cents - o.total_cost_cents >= 0 ? 'text-green-600' : 'text-red-600'}>
                      {centsToDisplay(o.total_cents - o.total_cost_cents, o.currency)}
                    </span>
                  : '—'}
              </td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${ORDER_STATUS_COLORS[o.status] ?? 'bg-gray-100 text-gray-600'}`}>
                  {ORDER_STATUS_LABELS[o.status] ?? o.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
