import { useEffect, useState } from 'react';
import { ArrowLeft, Pencil, AlertTriangle, Check, Factory, Ship } from 'lucide-react';
import type { OrderRecord } from '../../api';
import { centsToDisplay } from '../../lib/money';
import {
  ORDER_STATUSES, ORDER_STATUS_LABELS, ORDER_STATUS_COLORS,
  PAYMENT_STATUS_LABELS, PAYMENT_STATUS_COLORS, PRODUCTION_STATUS_LABELS,
} from '../../../shared/order-constants';
import {
  PRODUCTION_STATUS_LABELS as PO_STATUS_LABELS, PRODUCTION_STATUS_COLORS as PO_STATUS_COLORS,
} from '../../../shared/production-constants';
import OrderCosting from './OrderCosting';
import OrderForm from './OrderForm';
import ProductionDetail from '../Production/ProductionDetail';
import ShipmentForm from '../Shipments/ShipmentForm';
import ShipmentDetail from '../Shipments/ShipmentDetail';
import QuotationDetail from '../Quotations/QuotationDetail';
import ProformaDetail from '../Documents/ProformaDetail';
import CommercialInvoiceDetail from '../Documents/CommercialInvoiceDetail';
import PackingListDetail from '../Documents/PackingListDetail';

type Tab = 'items' | 'costing' | 'payments' | 'production' | 'shipments' | 'documents';

// Read-only, derived from real production/shipment data (never the manual
// order.status) — see orders.ts getOrderProductionShipmentStage. Purely
// additive display; does not replace the manual status dropdown below.
const DERIVED_STAGE_LABELS: Record<string, string> = {
  confirmed: 'Confirmed', in_production: 'In Production', partially_produced: 'Partially Produced',
  production_completed: 'Production Completed', partially_shipped: 'Partially Shipped',
  shipped: 'Shipped', completed: 'Completed', cancelled: 'Cancelled',
};
const DERIVED_STAGE_COLORS: Record<string, string> = {
  confirmed: 'bg-gray-100 text-gray-600', in_production: 'bg-amber-50 text-amber-700',
  partially_produced: 'bg-amber-50 text-amber-700', production_completed: 'bg-blue-50 text-blue-700',
  partially_shipped: 'bg-cyan-50 text-cyan-700', shipped: 'bg-green-50 text-green-700',
  completed: 'bg-green-50 text-green-700', cancelled: 'bg-red-50 text-red-700',
};

// The forward-progressing part of the lifecycle, shown as a visual timeline.
// Cancelled orders are shown as a separate banner rather than in this track.
const TIMELINE_STEPS = ['inquiry', 'quotation', 'confirmed', 'production', 'qc', 'packed', 'ready_to_ship', 'shipped', 'completed'] as const;

export default function OrderDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('items');
  const [statusSaving, setStatusSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [productionSummary, setProductionSummary] = useState<any>(null);
  const [shipmentSummary, setShipmentSummary] = useState<any>(null);
  const [derivedStage, setDerivedStage] = useState<{ stage: string } | null>(null);
  const [openProductionId, setOpenProductionId] = useState<number | null>(null);
  const [openShipmentId, setOpenShipmentId] = useState<number | null>(null);
  const [shipmentFormOpen, setShipmentFormOpen] = useState(false);
  const [startingProduction, setStartingProduction] = useState(false);
  const [documents, setDocuments] = useState<any>(null);
  const [openQuotationId, setOpenQuotationId] = useState<number | null>(null);
  const [openProformaId, setOpenProformaId] = useState<number | null>(null);
  const [openCIId, setOpenCIId] = useState<number | null>(null);
  const [openPLId, setOpenPLId] = useState<number | null>(null);

  async function load() {
    try {
      const o = await window.api.orders.get(id);
      setOrder(o);
      const [prodSummary, shipSummary, stage, docs] = await Promise.all([
        window.api.production.orderSummary(id),
        window.api.shipments.orderSummary(id),
        window.api.orders.productionShipmentStage(id),
        window.api.orders.documents(id),
      ]);
      setProductionSummary(prodSummary);
      setShipmentSummary(shipSummary);
      setDerivedStage(stage);
      setDocuments(docs);
    } catch (e: any) {
      setError(e.message || 'Failed to load order.');
    }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleStartProduction() {
    if (!order) return;
    setStartingProduction(true);
    setError('');
    try {
      await window.api.production.create({ order_id: order.id });
      await load();
    } catch (e: any) {
      setError(e.message || 'Failed to start production.');
    } finally {
      setStartingProduction(false);
    }
  }

  async function handleStatusChange(status: string) {
    if (!order) return;
    setStatusSaving(true);
    try {
      const updated = await window.api.orders.updateStatus(order.id, status);
      setOrder(updated);
    } catch (e: any) {
      setError(e.message || 'Failed to update status.');
    } finally {
      setStatusSaving(false);
    }
  }

  if (openProductionId !== null) {
    return <ProductionDetail id={openProductionId} onBack={() => { setOpenProductionId(null); load(); }} />;
  }
  if (openShipmentId !== null) {
    return <ShipmentDetail id={openShipmentId} onBack={() => { setOpenShipmentId(null); load(); }} />;
  }
  if (openQuotationId !== null) {
    return <QuotationDetail id={openQuotationId} onBack={() => { setOpenQuotationId(null); load(); }} />;
  }
  if (openProformaId !== null) {
    return <ProformaDetail id={openProformaId} onBack={() => { setOpenProformaId(null); load(); }} />;
  }
  if (openCIId !== null) {
    return <CommercialInvoiceDetail id={openCIId} onBack={() => { setOpenCIId(null); load(); }} />;
  }
  if (openPLId !== null) {
    return <PackingListDetail id={openPLId} onBack={() => { setOpenPLId(null); load(); }} />;
  }

  if (error) return <div className="text-sm text-red-600">{error}</div>;
  if (!order) return <div className="text-gray-400 text-sm">Loading…</div>;

  const timelineIndex = TIMELINE_STEPS.indexOf(order.status as any);

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft size={15} /> Back to Orders
      </button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            {order.order_number}
            {order.is_demo ? <span className="text-[10px] uppercase text-gray-400 border rounded px-1.5 py-0.5">Demo</span> : null}
            {order.is_overdue && (
              <span className="text-xs flex items-center gap-1 text-red-600 bg-red-50 rounded-full px-2 py-0.5">
                <AlertTriangle size={12} /> Overdue
              </span>
            )}
          </h1>
          <p className="text-sm text-gray-500">{order.customer_name} · Ordered {new Date(order.order_date).toLocaleDateString()}</p>
          {derivedStage && (
            <div className="mt-1.5 flex items-center gap-1.5">
              <span className="text-[10px] text-gray-400 uppercase">Actual Progress</span>
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${DERIVED_STAGE_COLORS[derivedStage.stage]}`}>
                {DERIVED_STAGE_LABELS[derivedStage.stage]}
              </span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setEditOpen(true)} className="btn-secondary flex items-center gap-1.5 text-sm">
            <Pencil size={14} /> Edit Order
          </button>
          <select
            className={`text-sm px-3 py-1.5 rounded-lg border-0 font-medium ${ORDER_STATUS_COLORS[order.status]}`}
            value={order.status}
            disabled={statusSaving}
            onChange={(e) => handleStatusChange(e.target.value)}
          >
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>)}
          </select>
        </div>
      </div>

      {order.status !== 'cancelled' && (
        <div className="bg-white border rounded-xl p-4">
          <div className="flex items-center">
            {TIMELINE_STEPS.map((step, i) => {
              const reached = i <= timelineIndex;
              return (
                <div key={step} className="flex-1 flex items-center">
                  <div className="flex flex-col items-center gap-1 flex-shrink-0">
                    <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold ${reached ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
                      {reached ? <Check size={12} /> : i + 1}
                    </div>
                    <span className={`text-[10px] text-center whitespace-nowrap ${reached ? 'text-brand-700 font-medium' : 'text-gray-400'}`}>
                      {ORDER_STATUS_LABELS[step]}
                    </span>
                  </div>
                  {i < TIMELINE_STEPS.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-1 ${i < timelineIndex ? 'bg-brand-600' : 'bg-gray-100'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
      {order.status === 'cancelled' && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-sm">This order has been cancelled.</div>
      )}

      <div className="grid grid-cols-4 gap-3 text-xs bg-gray-50 border rounded-lg p-3">
        <div><span className="text-gray-400 block">Customer Country</span>{order.customer_country}</div>
        <div><span className="text-gray-400 block">Customer Payment Terms</span>{order.customer_payment_terms || '—'}</div>
        <div><span className="text-gray-400 block">Customer Credit Limit</span>{centsToDisplay(order.customer_credit_limit_cents, order.customer_currency)}</div>
        <div>
          <span className="text-gray-400 block">Customer Outstanding (All Orders)</span>
          <span className={order.customer_outstanding_cents ? 'text-red-600 font-medium' : ''}>
            {centsToDisplay(order.customer_outstanding_cents, order.customer_currency)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Stat label="Subtotal" value={centsToDisplay(order.subtotal_cents, order.currency)} />
        <Stat label="Discount" value={centsToDisplay(order.discount_cents, order.currency)} />
        <Stat label="Shipping + Other Charges" value={centsToDisplay(order.shipping_charges_cents + order.other_charges_cents, order.currency)} />
        <Stat label="Grand Total" value={centsToDisplay(order.total_cents, order.currency)} bold />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white border rounded-xl p-4 flex items-center justify-between">
          <span className="text-xs text-gray-500">Payment Status</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${PAYMENT_STATUS_COLORS[order.payment_status]}`}>
            {PAYMENT_STATUS_LABELS[order.payment_status]}
          </span>
        </div>
        <div className="bg-white border rounded-xl p-4 flex items-center justify-between">
          <span className="text-xs text-gray-500">Production Status</span>
          <span className="text-xs text-gray-700">{PRODUCTION_STATUS_LABELS[order.production_status]}</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Stat label="Order Total" value={centsToDisplay(order.total_cents, order.currency)} />
        <Stat label="Paid" value={centsToDisplay(order.paid_cents, order.currency)} valueClass="text-green-600" />
        <Stat
          label="Outstanding"
          value={centsToDisplay(order.total_cents - order.paid_cents, order.currency)}
          valueClass={order.total_cents - order.paid_cents > 0 ? 'text-red-600' : undefined}
        />
      </div>

      <div className="flex gap-1 border-b">
        {(['items', 'costing', 'payments', 'production', 'shipments', 'documents'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm capitalize border-b-2 -mb-px ${tab === t ? 'border-brand-600 text-brand-700 font-medium' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
          >
            {t === 'costing' ? 'Costing & Profit' : t}
          </button>
        ))}
      </div>

      {tab === 'items' && (
        <div className="bg-white border rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-2">Product</th>
                <th className="text-left px-4 py-2">SKU</th>
                <th className="text-left px-4 py-2">Unit</th>
                <th className="text-right px-4 py-2">Qty</th>
                <th className="text-right px-4 py-2">Unit Price</th>
                <th className="text-right px-4 py-2">Line Total</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(order.items ?? []).map((it) => (
                <tr key={it.id}>
                  <td className="px-4 py-2">{it.product_name || it.description || '—'}</td>
                  <td className="px-4 py-2 font-mono text-xs text-gray-500">{it.sku || '—'}</td>
                  <td className="px-4 py-2 text-gray-500">{it.unit || '—'}</td>
                  <td className="px-4 py-2 text-right">{it.quantity}</td>
                  <td className="px-4 py-2 text-right">{centsToDisplay(it.unit_price_cents, order.currency)}</td>
                  <td className="px-4 py-2 text-right font-medium">{centsToDisplay(it.line_total_cents, order.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {order.notes && (
            <div className="border-t px-4 py-3 text-sm text-gray-600"><span className="text-xs text-gray-400 block mb-1">Notes</span>{order.notes}</div>
          )}
        </div>
      )}

      {tab === 'costing' && <OrderCosting orderId={order.id} currency={order.currency} />}

      {tab === 'payments' && <OrderPayments orderId={order.id} currency={order.currency} />}

      {tab === 'production' && (
        <div className="space-y-4">
          {!productionSummary ? (
            <div className="bg-white border rounded-xl p-8 text-center">
              <Factory size={28} className="text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500 mb-3">Production hasn't started for this order yet.</p>
              <button onClick={handleStartProduction} disabled={startingProduction} className="btn-primary text-sm">
                {startingProduction ? 'Starting…' : 'Start Production'}
              </button>
            </div>
          ) : (
            <div className="bg-white border rounded-xl p-4 cursor-pointer hover:bg-gray-50" onClick={() => setOpenProductionId(productionSummary.production_order_id)}>
              <div className="flex items-center justify-between mb-3">
                <span className="font-medium text-brand-700">{productionSummary.production_number}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${PO_STATUS_COLORS[productionSummary.status]}`}>{PO_STATUS_LABELS[productionSummary.status]}</span>
              </div>
              <div className="grid grid-cols-5 gap-4 text-center text-sm">
                <div><div className="text-xs text-gray-400">Ordered</div><div className="font-semibold">{productionSummary.ordered_quantity}</div></div>
                <div><div className="text-xs text-gray-400">Produced</div><div className="font-semibold text-green-600">{productionSummary.completed_quantity}</div></div>
                <div><div className="text-xs text-gray-400">Rejected</div><div className="font-semibold text-red-600">{productionSummary.rejected_quantity}</div></div>
                <div><div className="text-xs text-gray-400">Remaining</div><div className="font-semibold text-amber-600">{productionSummary.remaining_quantity}</div></div>
                <div>
                  <div className="text-xs text-gray-400">Progress</div>
                  <div className="font-semibold">{Math.round(productionSummary.progress_percent)}%</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'shipments' && (
        <div className="space-y-4">
          {shipmentSummary && (
            <div className="grid grid-cols-3 gap-4">
              <Stat label="Ordered" value={String(shipmentSummary.ordered)} />
              <Stat label="Shipped" value={String(shipmentSummary.shipped)} valueClass="text-green-600" />
              <Stat label="Remaining" value={String(shipmentSummary.remaining)} valueClass="text-amber-600" />
            </div>
          )}
          <div className="flex justify-end">
            <button onClick={() => setShipmentFormOpen(true)} className="btn-primary text-sm flex items-center gap-1.5">
              <Ship size={14} /> Create Shipment
            </button>
          </div>
          {shipmentSummary && shipmentSummary.items?.length > 0 && (
            <div className="bg-white border rounded-xl overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                  <tr>
                    <th className="text-left px-4 py-2">Product</th>
                    <th className="text-right px-4 py-2">Ordered</th>
                    {shipmentSummary.has_production_order && (
                      <>
                        <th className="text-right px-4 py-2">Produced</th>
                        <th className="text-right px-4 py-2">Rejected</th>
                        <th className="text-right px-4 py-2">Available to Ship</th>
                      </>
                    )}
                    <th className="text-right px-4 py-2">Shipped</th>
                    <th className="text-right px-4 py-2">Remaining</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {shipmentSummary.items.map((it: any) => (
                    <tr key={it.order_item_id}>
                      <td className="px-4 py-2">{it.product_name || it.description || '—'}</td>
                      <td className="px-4 py-2 text-right">{it.ordered_quantity}</td>
                      {shipmentSummary.has_production_order && (
                        <>
                          <td className="px-4 py-2 text-right text-green-600">{it.produced_quantity}</td>
                          <td className="px-4 py-2 text-right text-red-600">{it.rejected_quantity}</td>
                          <td className="px-4 py-2 text-right">{it.available_to_ship}</td>
                        </>
                      )}
                      <td className="px-4 py-2 text-right text-green-600">{it.shipped_quantity}</td>
                      <td className="px-4 py-2 text-right text-amber-600">{it.remaining_quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'documents' && documents && (
        <div className="space-y-3">
          <DocRow label="Quotation" items={documents.quotation ? [documents.quotation] : []} numberKey="quotation_number" onOpen={(row) => setOpenQuotationId(row.id)} emptyText="No quotation is linked to this order (it may have been created directly)." />
          <DocRow label="Proforma Invoices" items={documents.proformas} numberKey="proforma_number" onOpen={(row) => setOpenProformaId(row.id)} emptyText="No proforma invoice has been generated for this order yet." />
          <DocRow label="Commercial Invoices" items={documents.commercial_invoices} numberKey="invoice_number" onOpen={(row) => setOpenCIId(row.id)} emptyText="No commercial invoice has been generated yet — create one from a dispatched shipment." />
          <DocRow label="Packing Lists" items={documents.packing_lists} numberKey="packing_list_number" onOpen={(row) => setOpenPLId(row.id)} emptyText="No packing list has been generated yet — create one from a shipment." />
        </div>
      )}

      {shipmentFormOpen && (
        <ShipmentForm
          presetCustomerId={order.customer_id}
          presetOrderId={order.id}
          onClose={() => setShipmentFormOpen(false)}
          onSaved={(shipId) => { setShipmentFormOpen(false); setOpenShipmentId(shipId); }}
        />
      )}

      {editOpen && (
        <OrderForm
          initial={order}
          onClose={() => setEditOpen(false)}
          onSaved={() => { setEditOpen(false); load(); }}
        />
      )}
    </div>
  );
}

function Stat({ label, value, bold, valueClass }: { label: string; value: string; bold?: boolean; valueClass?: string }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-1 ${bold ? 'text-lg font-bold' : 'text-base font-medium'} ${valueClass ?? 'text-gray-800'}`}>{value}</div>
    </div>
  );
}

/**
 * Lists the individual payments allocated to this order — per Phase 4
 * integration audit section 3: "If an order has multiple payments... the
 * total must equal the sum of allocations for that order. Do not simply
 * sum the entire payment amounts because one payment can now be allocated
 * across multiple orders." Each row here is a payment_allocations row
 * (the amount THIS order received from that payment), not the payment's
 * full amount.
 */
function OrderPayments({ orderId, currency }: { orderId: number; currency: string }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    window.api.orders.payments(orderId).then(setRows).catch((e) => setError(e.message));
  }, [orderId]);

  if (error) return <div className="text-sm text-red-600">{error}</div>;
  if (!rows) return <div className="text-gray-400 text-sm">Loading…</div>;

  const total = rows.reduce((s, r) => s + r.allocated_cents, 0);

  if (rows.length === 0) {
    return (
      <div className="bg-white border rounded-xl p-8 text-center text-sm text-gray-400">
        No payments have been allocated to this order yet. Record one from the Payments page.
      </div>
    );
  }

  return (
    <div className="bg-white border rounded-xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
          <tr>
            <th className="text-left px-4 py-2">Payment #</th>
            <th className="text-left px-4 py-2">Date</th>
            <th className="text-left px-4 py-2">Method</th>
            <th className="text-left px-4 py-2">Reference</th>
            <th className="text-right px-4 py-2">Amount Applied to This Order</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.allocation_id}>
              <td className="px-4 py-2 font-medium text-gray-700">{r.payment_number}</td>
              <td className="px-4 py-2">{new Date(r.payment_date).toLocaleDateString()}</td>
              <td className="px-4 py-2 capitalize">{(r.payment_method ?? '—').replace('_', ' ')}</td>
              <td className="px-4 py-2 text-gray-500">{r.reference || '—'}</td>
              <td className="px-4 py-2 text-right font-medium text-green-600">{centsToDisplay(r.allocated_cents, currency)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t font-semibold">
            <td className="px-4 py-2" colSpan={4}>Total Paid (sum of allocations to this order)</td>
            <td className="px-4 py-2 text-right">{centsToDisplay(total, currency)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function DocRow({ label, items, numberKey, onOpen, emptyText }: { label: string; items: any[]; numberKey: string; onOpen: (row: any) => void; emptyText: string }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs font-medium text-gray-500 uppercase mb-2">{label}</div>
      {items.length === 0 ? (
        <div className="text-xs text-gray-400">{emptyText}</div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {items.map((row: any) => (
            <button key={row.id} onClick={() => onOpen(row)} className="text-xs px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 hover:bg-brand-100">
              {row[numberKey]} <span className="text-brand-400">· {row.status}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
