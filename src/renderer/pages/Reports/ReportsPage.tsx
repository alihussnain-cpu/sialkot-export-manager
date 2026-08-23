import { useState } from 'react';
import DateFilterBar, { DateFilterValue } from '../../components/DateFilterBar';
import OverviewTab from './OverviewTab';
import SalesTab from './SalesTab';
import CustomersProductsTab from './CustomersProductsTab';
import OrdersProductionTab from './OrdersProductionTab';
import InventoryShipmentsTab from './InventoryShipmentsTab';
import FinanceTab from './FinanceTab';

type Tab = 'overview' | 'sales' | 'customers_products' | 'orders_production' | 'inventory_shipments' | 'finance';

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'overview', label: 'Overview' },
  { key: 'sales', label: 'Sales' },
  { key: 'customers_products', label: 'Customers & Products' },
  { key: 'orders_production', label: 'Orders & Production' },
  { key: 'inventory_shipments', label: 'Inventory & Shipments' },
  { key: 'finance', label: 'Payments, Expenses & Profit' },
];

export default function ReportsPage() {
  const [tab, setTab] = useState<Tab>('overview');
  const [dateFilter, setDateFilter] = useState<DateFilterValue>({ datePreset: 'this_month' });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold">Reports &amp; Analytics</h1>
          <p className="text-sm text-gray-500">Everything derived live from your existing records — nothing duplicated or invented</p>
        </div>
        <DateFilterBar value={dateFilter} onChange={setDateFilter} />
      </div>

      <div className="flex gap-1 border-b overflow-x-auto">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 text-sm whitespace-nowrap border-b-2 -mb-px ${tab === t.key ? 'border-brand-600 text-brand-700 font-medium' : 'border-transparent text-gray-500 hover:text-gray-800'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <OverviewTab dateFilter={dateFilter} />}
      {tab === 'sales' && <SalesTab dateFilter={dateFilter} />}
      {tab === 'customers_products' && <CustomersProductsTab dateFilter={dateFilter} />}
      {tab === 'orders_production' && <OrdersProductionTab dateFilter={dateFilter} />}
      {tab === 'inventory_shipments' && <InventoryShipmentsTab dateFilter={dateFilter} />}
      {tab === 'finance' && <FinanceTab dateFilter={dateFilter} />}
    </div>
  );
}
