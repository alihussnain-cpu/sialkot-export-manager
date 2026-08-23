import { useEffect, useState } from 'react';
import type { DateFilterValue } from '../../components/DateFilterBar';
import { centsToDisplay } from '../../lib/money';
import ReportTable from './ReportTable';

export default function SalesTab({ dateFilter }: { dateFilter: DateFilterValue }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    window.api.reports.sales(dateFilter).then(setData).catch((e) => setError(e.message || 'Failed to load sales report.'));
  }, [dateFilter]);

  if (error) return <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>;
  if (!data) return <div className="text-gray-400 text-sm">Loading…</div>;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        {data.by_currency.length === 0 ? (
          <div className="col-span-3 text-sm text-gray-400 bg-white border rounded-xl p-6 text-center">No sales in this period.</div>
        ) : data.by_currency.map((r: any) => (
          <div key={r.currency} className="bg-white border rounded-xl p-4">
            <div className="text-xs text-gray-400">{r.currency} Sales</div>
            <div className="text-lg font-bold mt-1">{centsToDisplay(r.total_cents, r.currency)}</div>
            <div className="text-xs text-gray-500 mt-1">{r.order_count} orders · avg {centsToDisplay(r.avg_order_value_cents, r.currency)}</div>
          </div>
        ))}
      </div>

      <ReportTable
        title="Sales by Month"
        csvFilename="sales-by-month"
        columns={[
          { key: 'month', label: 'Month' }, { key: 'currency', label: 'Currency' },
          { key: 'order_count', label: 'Orders', align: 'right' },
          { key: 'total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.total_cents, r.currency) },
        ]}
        rows={data.by_month}
      />
      <ReportTable
        title="Sales by Customer"
        csvFilename="sales-by-customer"
        columns={[
          { key: 'company_name', label: 'Customer' }, { key: 'currency', label: 'Currency' },
          { key: 'order_count', label: 'Orders', align: 'right' },
          { key: 'total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.total_cents, r.currency) },
        ]}
        rows={data.by_customer}
      />
      <ReportTable
        title="Sales by Product"
        csvFilename="sales-by-product"
        columns={[
          { key: 'product_name', label: 'Product' }, { key: 'currency', label: 'Currency' },
          { key: 'quantity', label: 'Qty Sold', align: 'right' },
          { key: 'total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.total_cents, r.currency) },
        ]}
        rows={data.by_product}
      />
      <ReportTable
        title="Sales by Country"
        csvFilename="sales-by-country"
        columns={[
          { key: 'country', label: 'Country' }, { key: 'currency', label: 'Currency' },
          { key: 'order_count', label: 'Orders', align: 'right' },
          { key: 'total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.total_cents, r.currency) },
        ]}
        rows={data.by_country}
      />
    </div>
  );
}
