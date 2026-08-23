import { useEffect, useState } from 'react';
import type { DateFilterValue } from '../../components/DateFilterBar';
import { centsToDisplay } from '../../lib/money';
import ReportTable from './ReportTable';
import { ORDER_STATUS_LABELS } from '../../../shared/order-constants';

export default function OrdersProductionTab({ dateFilter }: { dateFilter: DateFilterValue }) {
  const [orders, setOrders] = useState<any[]>([]);
  const [production, setProduction] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      window.api.reports.orders(dateFilter),
      window.api.reports.production(dateFilter),
    ]).then(([o, p]) => { setOrders(o); setProduction(p); })
      .catch((e) => setError(e.message || 'Failed to load report.'));
  }, [dateFilter]);

  if (error) return <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>;

  return (
    <div className="space-y-4">
      <ReportTable
        title="Orders Report"
        csvFilename="orders-report"
        columns={[
          { key: 'order_number', label: 'Order #' }, { key: 'customer_name', label: 'Customer' },
          { key: 'order_date', label: 'Date', render: (r) => new Date(r.order_date).toLocaleDateString() },
          { key: 'total_cents', label: 'Value', align: 'right', render: (r) => centsToDisplay(r.total_cents, r.currency) },
          { key: 'outstanding_cents', label: 'Outstanding', align: 'right', render: (r) => centsToDisplay(r.outstanding_cents, r.currency) },
          { key: 'production_status', label: 'Production', render: (r) => r.production_status ?? '—' },
          { key: 'shipment_status', label: 'Shipment', render: (r) => (r.shipment_status as string).replace(/_/g, ' ') },
          { key: 'status', label: 'Status', render: (r) => ORDER_STATUS_LABELS[r.status] ?? r.status },
        ]}
        rows={orders}
      />

      {production && (
        <>
          <div className="grid grid-cols-5 gap-4">
            <StatCard label="Total Planned" value={production.total_planned} />
            <StatCard label="Total Produced" value={production.total_produced} />
            <StatCard label="Accepted" value={production.total_accepted} color="text-green-600" />
            <StatCard label="Rejected" value={production.total_rejected} color="text-red-600" />
            <StatCard label="Pending" value={production.total_remaining} color="text-amber-600" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-white border rounded-xl p-4">
              <div className="text-xs text-gray-400">Acceptance Rate</div>
              <div className="text-xl font-bold text-green-600 mt-1">{production.acceptance_rate.toFixed(1)}%</div>
            </div>
            <div className="bg-white border rounded-xl p-4">
              <div className="text-xs text-gray-400">Rejection Rate</div>
              <div className="text-xl font-bold text-red-600 mt-1">{production.rejection_rate.toFixed(1)}%</div>
            </div>
          </div>
          <ReportTable
            title="Production Report"
            csvFilename="production-report"
            columns={[
              { key: 'product_name', label: 'Product' }, { key: 'order_number', label: 'Order' }, { key: 'customer_name', label: 'Customer' },
              { key: 'planned_quantity', label: 'Planned', align: 'right' },
              { key: 'accepted_quantity', label: 'Accepted', align: 'right' },
              { key: 'rejected_quantity', label: 'Rejected', align: 'right' },
              { key: 'remaining_quantity', label: 'Remaining', align: 'right' },
              { key: 'status', label: 'Status' },
            ]}
            rows={production.items}
          />
        </>
      )}
    </div>
  );
}

function StatCard({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs text-gray-400">{label}</div>
      <div className={`text-lg font-bold mt-1 ${color ?? 'text-gray-800'}`}>{value ?? 0}</div>
    </div>
  );
}
