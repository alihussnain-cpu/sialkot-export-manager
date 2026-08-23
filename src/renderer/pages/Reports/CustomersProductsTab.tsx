import { useEffect, useState } from 'react';
import type { DateFilterValue } from '../../components/DateFilterBar';
import { centsToDisplay } from '../../lib/money';
import ReportTable from './ReportTable';

export default function CustomersProductsTab({ dateFilter }: { dateFilter: DateFilterValue }) {
  const [customers, setCustomers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [countries, setCountries] = useState<any[]>([]);
  const [sortBy, setSortBy] = useState('sales');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      window.api.reports.customerSales({ ...dateFilter, sortBy }),
      window.api.reports.productSales(dateFilter),
      window.api.reports.country(dateFilter),
    ]).then(([c, p, co]) => { setCustomers(c); setProducts(p); setCountries(co); })
      .catch((e) => setError(e.message || 'Failed to load report.'));
  }, [dateFilter, sortBy]);

  if (error) return <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-gray-500 uppercase">Customer Sales Report</span>
        <select className="input w-48 py-1" value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="sales">Sort: Highest Sales</option>
          <option value="outstanding">Sort: Highest Outstanding</option>
          <option value="orders">Sort: Most Orders</option>
          <option value="recent">Sort: Most Recent Order</option>
        </select>
      </div>
      <ReportTable
        csvFilename="customer-sales"
        columns={[
          { key: 'company_name', label: 'Customer' }, { key: 'country', label: 'Country' },
          { key: 'order_count', label: 'Orders', align: 'right' },
          { key: 'total_cents', label: 'Total Value', align: 'right', render: (r) => centsToDisplay(r.total_cents, r.currency) },
          { key: 'paid_cents', label: 'Paid', align: 'right', render: (r) => centsToDisplay(r.paid_cents, r.currency) },
          { key: 'outstanding_cents', label: 'Outstanding', align: 'right', render: (r) => centsToDisplay(r.outstanding_cents, r.currency) },
          { key: 'last_order_date', label: 'Last Order', render: (r) => r.last_order_date ? new Date(r.last_order_date).toLocaleDateString() : '—' },
        ]}
        rows={customers}
      />

      <ReportTable
        title="Product Sales Report"
        csvFilename="product-sales"
        columns={[
          { key: 'product_name', label: 'Product' }, { key: 'sku', label: 'SKU' },
          { key: 'quantity_sold', label: 'Qty Sold', align: 'right' },
          { key: 'order_count', label: 'Orders', align: 'right' },
          { key: 'avg_price_cents', label: 'Avg Price', align: 'right', render: (r) => centsToDisplay(Math.round(r.avg_price_cents), r.currency) },
          { key: 'sales_cents', label: 'Sales Value', align: 'right', render: (r) => centsToDisplay(r.sales_cents, r.currency) },
        ]}
        rows={products}
      />

      <ReportTable
        title="Country Export Report"
        csvFilename="country-exports"
        columns={[
          { key: 'country', label: 'Country' },
          { key: 'customer_count', label: 'Customers', align: 'right' },
          { key: 'order_count', label: 'Orders', align: 'right' },
          { key: 'shipment_count', label: 'Shipments', align: 'right' },
          { key: 'export_value_cents', label: 'Export Value', align: 'right', render: (r) => centsToDisplay(r.export_value_cents, r.currency) },
        ]}
        rows={countries}
      />
    </div>
  );
}
