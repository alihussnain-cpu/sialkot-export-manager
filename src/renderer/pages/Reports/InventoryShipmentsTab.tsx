import { useEffect, useState } from 'react';
import type { DateFilterValue } from '../../components/DateFilterBar';
import { centsToDisplay } from '../../lib/money';
import ReportTable from './ReportTable';

const STOCK_STATUS_LABELS: Record<string, string> = { out_of_stock: 'Out of Stock', low_stock: 'Low Stock', in_stock: 'In Stock' };
const STOCK_STATUS_COLORS: Record<string, string> = {
  out_of_stock: 'bg-red-50 text-red-700', low_stock: 'bg-amber-50 text-amber-700', in_stock: 'bg-green-50 text-green-700',
};

export default function InventoryShipmentsTab({ dateFilter }: { dateFilter: DateFilterValue }) {
  const [inventory, setInventory] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      window.api.reports.inventoryValue(),
      window.api.reports.inventoryMovements(dateFilter),
      window.api.reports.shipments(dateFilter),
    ]).then(([inv, mv, sh]) => { setInventory(inv); setMovements(mv); setShipments(sh); })
      .catch((e) => setError(e.message || 'Failed to load report.'));
  }, [dateFilter]);

  if (error) return <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>;

  const lowStock = inventory.filter((r) => r.stock_status !== 'in_stock').length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white border rounded-xl p-4"><div className="text-xs text-gray-400">Total Products</div><div className="text-lg font-bold mt-1">{inventory.length}</div></div>
        <div className="bg-white border rounded-xl p-4"><div className="text-xs text-gray-400">Low / Out of Stock</div><div className="text-lg font-bold mt-1 text-amber-600">{lowStock}</div></div>
        <div className="bg-white border rounded-xl p-4">
          <div className="text-xs text-gray-400">Shipments</div>
          <div className="text-lg font-bold mt-1">{shipments?.summary?.total ?? 0}</div>
          <div className="text-xs text-gray-500 mt-1">{shipments?.summary?.pending ?? 0} pending · {shipments?.summary?.in_transit ?? 0} in transit · {shipments?.summary?.delivered ?? 0} delivered</div>
        </div>
      </div>

      <ReportTable
        title="Inventory Report"
        csvFilename="inventory-report"
        columns={[
          { key: 'product_name', label: 'Product' }, { key: 'sku', label: 'SKU' },
          { key: 'current_stock', label: 'Current Stock', align: 'right' },
          { key: 'stock_value_cents', label: 'Stock Value', align: 'right', render: (r) => centsToDisplay(r.stock_value_cents, r.currency) },
          { key: 'units_produced', label: 'Produced', align: 'right' },
          { key: 'units_shipped', label: 'Shipped', align: 'right' },
          { key: 'units_returned', label: 'Returned', align: 'right' },
          { key: 'stock_status', label: 'Status', render: (r) => <span className={`text-xs px-2 py-0.5 rounded-full ${STOCK_STATUS_COLORS[r.stock_status]}`}>{STOCK_STATUS_LABELS[r.stock_status]}</span> },
        ]}
        rows={inventory}
      />

      <ReportTable
        title="Inventory Movement Report"
        csvFilename="inventory-movements"
        columns={[
          { key: 'movement_date', label: 'Date', render: (r) => new Date(r.movement_date).toLocaleDateString() },
          { key: 'product_name', label: 'Product' }, { key: 'movement_type', label: 'Type' },
          { key: 'quantity', label: 'Quantity', align: 'right' },
          { key: 'reference', label: 'Reference' }, { key: 'user_name', label: 'User' },
        ]}
        rows={movements}
      />

      <ReportTable
        title="Shipment Report"
        csvFilename="shipment-report"
        columns={[
          { key: 'shipment_number', label: 'Shipment #' }, { key: 'customer_name', label: 'Customer' },
          { key: 'order_numbers', label: 'Order(s)' },
          { key: 'shipment_date', label: 'Date', render: (r) => r.shipment_date ? new Date(r.shipment_date).toLocaleDateString() : '—' },
          { key: 'destination_country', label: 'Destination' },
          { key: 'total_quantity', label: 'Qty', align: 'right' },
          { key: 'value_cents', label: 'Value', align: 'right', render: (r) => r.currency ? centsToDisplay(r.value_cents, r.currency) : '—' },
          { key: 'status', label: 'Status' }, { key: 'tracking_number', label: 'Tracking' },
        ]}
        rows={shipments?.items ?? []}
      />
    </div>
  );
}
