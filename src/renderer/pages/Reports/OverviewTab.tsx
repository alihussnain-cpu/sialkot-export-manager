import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { TrendingUp, Receipt, Wallet, ArrowDownCircle, Package, ClipboardList, Factory, Ship } from 'lucide-react';
import type { DateFilterValue } from '../../components/DateFilterBar';
import type { DashboardReportMetrics } from '../../api';
import { centsToDisplay } from '../../lib/money';
import EmptyState from '../../components/EmptyState';

const COLORS = ['#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6', '#ef4444', '#14b8a6', '#f97316'];

export default function OverviewTab({ dateFilter }: { dateFilter: DateFilterValue }) {
  const [metrics, setMetrics] = useState<DashboardReportMetrics | null>(null);
  const [monthly, setMonthly] = useState<any>(null);
  const [topCustomers, setTopCustomers] = useState<any[]>([]);
  const [topProducts, setTopProducts] = useState<any[]>([]);
  const [countryData, setCountryData] = useState<any[]>([]);
  const [production, setProduction] = useState<any>(null);
  const [error, setError] = useState('');
  const [forbidden, setForbidden] = useState(false);

  useEffect(() => {
    (async () => {
      setError('');
      try {
        const m = await window.api.reports.dashboard(dateFilter);
        setMetrics(m);
      } catch (e: any) {
        setError(e.message || 'Failed to load dashboard.');
        return;
      }
      try {
        const [mon, tc, tp, cd, prod] = await Promise.all([
          window.api.reports.monthlyPerformance(),
          window.api.reports.topCustomers({ ...dateFilter, limit: 5 }),
          window.api.reports.topProducts({ ...dateFilter, limit: 5 }),
          window.api.reports.country(dateFilter),
          window.api.reports.production(dateFilter),
        ]);
        setMonthly(mon); setTopCustomers(tc); setTopProducts(tp); setCountryData(cd); setProduction(prod);
      } catch (e: any) {
        if (e.message?.includes('permission')) setForbidden(true);
      }
    })();
  }, [dateFilter]); // eslint-disable-line

  if (error) return <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>;
  if (!metrics) return <div className="text-gray-400 text-sm">Loading…</div>;

  const salesLines = metrics.sales_by_currency.length
    ? metrics.sales_by_currency.map((r) => `${centsToDisplay(r.total_cents, r.currency)} (${r.order_count} orders)`).join(' · ')
    : 'No sales yet';
  const receivablesLines = metrics.receivables_by_currency.length
    ? metrics.receivables_by_currency.map((r) => centsToDisplay(r.outstanding_cents, r.currency)).join(' · ')
    : 'None';
  const profitLines = metrics.profit_by_currency.length
    ? metrics.profit_by_currency.map((r) => centsToDisplay(r.profit_cents, r.currency)).join(' · ')
    : 'No orders yet';
  const inventoryLines = metrics.inventory_value_by_currency.length
    ? metrics.inventory_value_by_currency.map((r) => centsToDisplay(r.value_cents, r.currency)).join(' · ')
    : centsToDisplay(0);

  const monthlySalesChart = monthly?.months?.map((m: string) => {
    const point: any = { month: m.slice(5) };
    for (const row of monthly.sales_by_month_currency ?? []) {
      if (row.month === m) point[row.currency] = row.total_cents / 100;
    }
    return point;
  }) ?? [];
  const salesCurrencies = Array.from(new Set((monthly?.sales_by_month_currency ?? []).map((r: any) => r.currency)));

  const countryChart = (countryData ?? []).slice(0, 6).map((c: any) => ({ name: c.country || 'Unknown', value: c.export_value_cents / 100 }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xs font-semibold uppercase text-gray-400 mb-2">Business Summary</h2>
        <div className="grid grid-cols-4 gap-4">
          <Card icon={TrendingUp} label="Total Sales" value={salesLines} />
          <Card icon={ClipboardList} label="Total Orders" value={String(metrics.sales_by_currency.reduce((s, r) => s + r.order_count, 0))} />
          <Card icon={Receipt} label="Outstanding Receivables" value={receivablesLines} sub="Current outstanding balance — not limited to the selected period" warn />
          <Card icon={Wallet} label="Payments Received (PKR-equiv.)" value={centsToDisplay(metrics.payments_received_pkr_cents, 'PKR')} sub="Within selected period, by payment date" />
          <Card icon={ArrowDownCircle} label="Total Expenses (PKR-equiv.)" value={centsToDisplay(metrics.expenses_pkr_cents, 'PKR')} sub="Within selected period, by expense date" />
          <Card icon={TrendingUp} label="Estimated Gross Profit" value={profitLines} sub="Revenue minus order costing, within selected period" />
          <Card icon={Package} label="Inventory Value (cost basis)" value={inventoryLines} sub="Current stock — not limited to the selected period" />
          <Card icon={ClipboardList} label="Pending Orders" value={String(metrics.pending_orders)} />
          <Card icon={Factory} label="Orders In Production" value={String(metrics.orders_in_production)} />
          <Card icon={Ship} label="Pending Shipments" value={String(metrics.pending_shipments)} />
        </div>
      </div>

      {forbidden && (
        <div className="text-xs text-gray-400 bg-gray-50 border rounded-lg px-3 py-2">
          Some detailed charts require financial-report access (Admin/Accountant role).
        </div>
      )}

      {!forbidden && (
        <div className="grid grid-cols-2 gap-4">
          <ChartCard title="Monthly Sales (this year)">
            {monthlySalesChart.length === 0 || salesCurrencies.length === 0 ? (
              <EmptyState title="No sales data yet" description="Orders will appear here once created." />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={monthlySalesChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="month" fontSize={11} />
                  <YAxis fontSize={11} />
                  <Tooltip formatter={(v: number) => v.toLocaleString()} />
                  <Legend />
                  {salesCurrencies.map((cur: any, i) => (
                    <Bar key={cur} dataKey={cur} fill={COLORS[i % COLORS.length]} name={cur} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          <ChartCard title="Sales by Country">
            {countryChart.length === 0 ? (
              <EmptyState title="No country data yet" description="Sales will appear here once orders are placed." />
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie data={countryChart} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={(d: any) => d.name}>
                    {countryChart.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => v.toLocaleString()} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </ChartCard>

          <ChartCard title="Top Customers">
            {topCustomers.length === 0 ? (
              <EmptyState title="No customer sales yet" description="Rankings appear once orders exist." />
            ) : (
              <div className="space-y-2 py-2">
                {topCustomers.map((c: any, i: number) => (
                  <div key={c.customer_id} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{i + 1}. {c.company_name}</span>
                    <span className="font-medium">{centsToDisplay(c.total_cents, c.currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </ChartCard>

          <ChartCard title="Top Products">
            {topProducts.length === 0 ? (
              <EmptyState title="No product sales yet" description="Rankings appear once orders exist." />
            ) : (
              <div className="space-y-2 py-2">
                {topProducts.map((p: any, i: number) => (
                  <div key={`${p.product_id}-${p.currency}`} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{i + 1}. {p.product_name}</span>
                    <span className="font-medium">{p.quantity_sold} units · {centsToDisplay(p.sales_cents, p.currency)}</span>
                  </div>
                ))}
              </div>
            )}
          </ChartCard>

          {production && production.total_produced > 0 && (
            <ChartCard title="Production vs Rejection">
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={[{ name: 'Accepted', value: production.total_accepted }, { name: 'Rejected', value: production.total_rejected }]}
                    dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label
                  >
                    <Cell fill="#10b981" /><Cell fill="#ef4444" />
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
              <p className="text-xs text-gray-500 text-center mt-1">
                Acceptance rate: {production.acceptance_rate.toFixed(1)}% · Rejection rate: {production.rejection_rate.toFixed(1)}%
              </p>
            </ChartCard>
          )}
        </div>
      )}
    </div>
  );
}

function Card({ icon: Icon, label, value, sub, warn }: { icon: any; label: string; value: string; sub?: string; warn?: boolean }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="flex items-center gap-2 text-gray-400 mb-1">
        <Icon size={15} />
        <span className="text-xs">{label}</span>
      </div>
      <div className={`text-sm font-bold ${warn ? 'text-amber-600' : 'text-gray-800'}`}>{value}</div>
      {sub && <div className="text-[10px] text-gray-400 mt-0.5">{sub}</div>}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs font-medium text-gray-500 uppercase mb-2">{title}</div>
      {children}
    </div>
  );
}
