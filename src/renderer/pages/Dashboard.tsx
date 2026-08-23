import { useEffect, useState } from 'react';
import { Users, Truck, Package, AlertTriangle, ClipboardList, TrendingUp, Factory, CheckCircle2, Receipt, ArrowDownCircle, ArrowUpCircle, Wallet, Ship } from 'lucide-react';
import type { CompanyRecord, DashboardSummary } from '../api';
import { centsToDisplay } from '../lib/money';
import { ORDER_STATUS_LABELS, ORDER_STATUS_COLORS } from '../../shared/order-constants';

export default function Dashboard({ company }: { company: CompanyRecord }) {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState('');

  /**
   * Renders a currency-segmented array (e.g. sales_this_month_by_currency)
   * as readable separate lines — "$50,000.00 · €20,000.00" — never a
   * single combined number. A single-currency company just sees one clean
   * figure, since the array naturally has only one entry. When there's no
   * data at all, falls back to showing zero in the company's own default
   * currency rather than an empty dash, so the card still reads cleanly.
   */
  function formatByCurrency(rows: Array<{ currency: string; [key: string]: any }>, key: string): string {
    if (!rows || rows.length === 0) return centsToDisplay(0, company.default_currency);
    return rows.map((r) => centsToDisplay(r[key], r.currency)).join(' · ');
  }

  async function load() {
    setSummary(await window.api.dashboard.summary());
  }

  useEffect(() => { load(); }, []);

  async function handleSeedDemo() {
    setSeeding(true);
    setSeedMessage('');
    try {
      const res = await window.api.demo.seed();
      setSeedMessage(res.skipped ? 'Demo data was already loaded.' : 'Demo customers, suppliers, products, orders, expenses, payments and inventory added.');
      await load();
    } catch (e: any) {
      setSeedMessage(e.message || 'Failed to load demo data.');
    } finally {
      setSeeding(false);
    }
  }

  const hasAnyData = summary && (summary.total_customers > 0 || summary.total_suppliers > 0 || summary.total_products > 0);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold">Welcome back{company.owner_name ? `, ${company.owner_name}` : ''}</h1>
          <p className="text-gray-500 text-sm">{company.company_name} · {company.city}, {company.country}</p>
        </div>
        {!hasAnyData && (
          <button onClick={handleSeedDemo} disabled={seeding} className="btn-secondary text-sm">
            {seeding ? 'Loading…' : 'Load Demo Data'}
          </button>
        )}
      </div>

      {seedMessage && <div className="text-sm bg-brand-50 text-brand-700 border border-brand-100 rounded-lg px-3 py-2">{seedMessage}</div>}

      {summary && summary.overdue_orders > 0 && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm flex items-center gap-2">
          <AlertTriangle size={16} />
          {summary.overdue_orders} order{summary.overdue_orders > 1 ? 's are' : ' is'} past its delivery date and not yet shipped or completed.
        </div>
      )}

      {summary && summary.total_orders === 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-4 text-sm">
          Finance figures (receivables, payables, expenses) will appear once the Expenses/Payments/
          Inventory modules are built (Phase 4+). Sales, order, and profit metrics below are already
          live from your Orders.
        </div>
      )}

      <div>
        <h2 className="text-xs font-semibold uppercase text-gray-400 mb-2">Sales &amp; Profit</h2>
        <div className="grid grid-cols-4 gap-4">
          <StatCard icon={TrendingUp} label="Today's Sales" value={summary ? formatByCurrency(summary.sales_today_by_currency, 'amount_cents') : undefined} />
          <StatCard icon={TrendingUp} label="This Month's Sales" value={summary ? formatByCurrency(summary.sales_this_month_by_currency, 'amount_cents') : undefined} />
          <StatCard icon={TrendingUp} label="This Year's Sales" value={summary ? formatByCurrency(summary.sales_this_year_by_currency, 'amount_cents') : undefined} />
          <StatCard icon={TrendingUp} label="Est. Profit This Month" value={summary ? formatByCurrency(summary.estimated_profit_this_month_by_currency, 'amount_cents') : undefined} />
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase text-gray-400 mb-2">Finance</h2>
        <div className="grid grid-cols-6 gap-4">
          <StatCard icon={Receipt} label="Expenses This Month" value={summary ? centsToDisplay(summary.expenses_this_month_cents, 'PKR') : undefined} />
          <StatCard icon={ArrowDownCircle} label="Payments Received" value={summary ? centsToDisplay(summary.payments_received_this_month_cents, 'PKR') : undefined} />
          <StatCard icon={ArrowUpCircle} label="Payments Made" value={summary ? centsToDisplay(summary.payments_made_this_month_cents, 'PKR') : undefined} />
          <StatCard icon={Wallet} label="Total Receivables" value={summary ? formatByCurrency(summary.receivables_by_currency, 'total_cents') : undefined} />
          <StatCard icon={AlertTriangle} label="Overdue Receivables" value={summary ? formatByCurrency(summary.receivables_by_currency, 'overdue_cents') : undefined} warn={!!summary && summary.receivables_by_currency.some((r) => r.overdue_cents > 0)} />
          <StatCard icon={AlertTriangle} label="Overdue Payables" value={summary ? formatByCurrency(summary.payables_by_currency, 'overdue_cents') : undefined} warn={!!summary && summary.payables_by_currency.some((r) => r.overdue_cents > 0)} />
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase text-gray-400 mb-2">Orders</h2>
        <div className="grid grid-cols-5 gap-4">
          <StatCard icon={ClipboardList} label="Total Orders" value={summary?.total_orders} />
          <StatCard icon={ClipboardList} label="Active Orders" value={summary?.active_orders} />
          <StatCard icon={Factory} label="In Production" value={summary?.production_orders} />
          <StatCard icon={CheckCircle2} label="Completed Orders" value={summary?.completed_orders} />
          <StatCard icon={AlertTriangle} label="Overdue Orders" value={summary?.overdue_orders} warn={!!summary && summary.overdue_orders > 0} />
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase text-gray-400 mb-2">Production</h2>
        <div className="grid grid-cols-4 gap-4">
          <StatCard icon={Factory} label="Orders in Production" value={summary?.orders_in_production} />
          <StatCard icon={ClipboardList} label="Production Due Soon" value={summary?.production_due_soon} />
          <StatCard icon={AlertTriangle} label="Delayed Production" value={summary?.production_delayed} warn={!!summary && summary.production_delayed > 0} />
          <StatCard icon={CheckCircle2} label="Completed This Month" value={summary?.production_completed_this_month} />
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase text-gray-400 mb-2">Shipments</h2>
        <div className="grid grid-cols-4 gap-4">
          <StatCard icon={Ship} label="Ready to Ship" value={summary?.shipments_ready_to_ship} />
          <StatCard icon={Ship} label="In Transit" value={summary?.shipments_in_transit} />
          <StatCard icon={CheckCircle2} label="Delivered" value={summary?.shipments_delivered} />
          <StatCard icon={Ship} label="Shipments This Month" value={summary?.shipments_this_month} />
        </div>
      </div>

      <div>
        <h2 className="text-xs font-semibold uppercase text-gray-400 mb-2">Catalog &amp; Inventory</h2>
        <div className="grid grid-cols-5 gap-4">
          <StatCard icon={Users} label="Total Customers" value={summary?.total_customers} />
          <StatCard icon={Truck} label="Total Suppliers" value={summary?.total_suppliers} />
          <StatCard icon={Package} label="Total Products" value={summary?.total_products} />
          <StatCard icon={AlertTriangle} label="Low Stock Items" value={summary?.low_stock_items} warn={!!summary && summary.low_stock_items > 0} />
          <StatCard icon={AlertTriangle} label="Out of Stock Items" value={summary?.out_of_stock_items} warn={!!summary && summary.out_of_stock_items > 0} />
        </div>
      </div>

      {summary && (summary.recent_orders.length > 0 || summary.top_customers.length > 0 || summary.approaching_delivery.length > 0) && (
        <div className="grid grid-cols-3 gap-4">
          <Panel title="Recent Orders">
            {summary.recent_orders.length === 0 ? <EmptyRow /> : summary.recent_orders.map((o, i) => (
              <div key={i} className="flex items-center justify-between py-1.5 text-sm border-b last:border-0">
                <div>
                  <div className="font-medium text-gray-800">{o.order_number}</div>
                  <div className="text-xs text-gray-400">{o.customer_name}</div>
                </div>
                <div className="text-right">
                  <div className="font-medium">{centsToDisplay(o.total_cents, o.currency)}</div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${ORDER_STATUS_COLORS[o.status] ?? ''}`}>{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
                </div>
              </div>
            ))}
          </Panel>

          <Panel title="Top Customers by Sales">
            {summary.top_customers.length === 0 ? <EmptyRow /> : summary.top_customers.map((c, i) => (
              <div key={i} className="flex items-center justify-between py-1.5 text-sm border-b last:border-0">
                <div>
                  <div className="font-medium text-gray-800">{c.company_name}</div>
                  <div className="text-xs text-gray-400">{c.order_count} order{c.order_count === 1 ? '' : 's'}</div>
                </div>
                <div className="font-medium">{centsToDisplay(c.total_sales_cents, c.currency)}</div>
              </div>
            ))}
          </Panel>

          <Panel title="Approaching Delivery (7 days)">
            {summary.approaching_delivery.length === 0 ? <EmptyRow /> : summary.approaching_delivery.map((o, i) => (
              <div key={i} className="flex items-center justify-between py-1.5 text-sm border-b last:border-0">
                <div>
                  <div className="font-medium text-gray-800">{o.order_number}</div>
                  <div className="text-xs text-gray-400">{o.customer_name}</div>
                </div>
                <div className="text-right">
                  <div className="font-medium">{new Date(o.delivery_date).toLocaleDateString()}</div>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${ORDER_STATUS_COLORS[o.status] ?? ''}`}>{ORDER_STATUS_LABELS[o.status] ?? o.status}</span>
                </div>
              </div>
            ))}
          </Panel>
        </div>
      )}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <h3 className="text-xs font-semibold uppercase text-gray-400 mb-2">{title}</h3>
      <div>{children}</div>
    </div>
  );
}

function EmptyRow() {
  return <div className="text-xs text-gray-400 py-2">Nothing to show yet.</div>;
}

function StatCard({ icon: Icon, label, value, warn }: { icon: any; label: string; value?: number | string; warn?: boolean }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="flex items-center gap-2 text-xs text-gray-500">
        <Icon size={14} /> {label}
      </div>
      <div className={`text-2xl font-bold mt-1 ${warn ? 'text-amber-600' : 'text-gray-800'}`}>
        {value === undefined ? '—' : value}
      </div>
    </div>
  );
}
