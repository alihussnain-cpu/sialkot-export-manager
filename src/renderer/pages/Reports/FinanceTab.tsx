import { useEffect, useState } from 'react';
import type { DateFilterValue } from '../../components/DateFilterBar';
import { centsToDisplay } from '../../lib/money';
import ReportTable from './ReportTable';

export default function FinanceTab({ dateFilter }: { dateFilter: DateFilterValue }) {
  const [payments, setPayments] = useState<any>(null);
  const [expenses, setExpenses] = useState<any>(null);
  const [profit, setProfit] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      window.api.reports.payments(dateFilter),
      window.api.reports.expenses(dateFilter),
      window.api.reports.profit(dateFilter),
    ]).then(([p, e, pr]) => { setPayments(p); setExpenses(e); setProfit(pr); })
      .catch((err) => setError(err.message || 'Failed to load report.'));
  }, [dateFilter]);

  if (error) return <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>;
  if (!payments || !expenses || !profit) return <div className="text-gray-400 text-sm">Loading…</div>;

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="text-xs font-semibold uppercase text-gray-400">{profit.label}</span>
        </div>
        <p className="text-xs text-gray-400 mb-3">{profit.basis}</p>
        <div className="grid grid-cols-3 gap-4">
          {profit.gross_profit_by_currency.length === 0 ? (
            <div className="col-span-3 text-sm text-gray-400 bg-white border rounded-xl p-6 text-center">No orders in this period.</div>
          ) : profit.gross_profit_by_currency.map((r: any) => (
            <div key={r.currency} className="bg-white border rounded-xl p-4">
              <div className="text-xs text-gray-400">{r.currency} Gross Profit</div>
              <div className="text-lg font-bold mt-1">{centsToDisplay(r.gross_profit_cents, r.currency)}</div>
              <div className="text-xs text-gray-500 mt-1">Revenue {centsToDisplay(r.revenue_cents, r.currency)} − COGS {centsToDisplay(r.cogs_cents, r.currency)}</div>
            </div>
          ))}
          <div className="bg-white border rounded-xl p-4">
            <div className="text-xs text-gray-400">Operating Expenses (PKR-equiv.)</div>
            <div className="text-lg font-bold mt-1">{centsToDisplay(profit.operating_expenses_pkr_cents, 'PKR')}</div>
            <div className="text-xs text-gray-500 mt-1">Not allocated per-order</div>
          </div>
        </div>
      </div>

      <ReportTable
        title="Customer Payments Summary"
        csvFilename="payments-summary"
        columns={[
          { key: 'company_name', label: 'Customer' },
          { key: 'order_count', label: 'Orders', align: 'right' },
          { key: 'total_cents', label: 'Total', align: 'right', render: (r) => centsToDisplay(r.total_cents, r.currency) },
          { key: 'paid_cents', label: 'Paid', align: 'right', render: (r) => centsToDisplay(r.paid_cents, r.currency) },
          { key: 'outstanding_cents', label: 'Outstanding', align: 'right', render: (r) => centsToDisplay(r.outstanding_cents, r.currency) },
        ]}
        rows={payments.customer_summary}
      />

      <ReportTable
        title="Payments Received"
        csvFilename="payments-received"
        columns={[
          { key: 'payment_number', label: 'Payment #' }, { key: 'customer_name', label: 'Customer' },
          { key: 'payment_date', label: 'Date', render: (r) => new Date(r.payment_date).toLocaleDateString() },
          { key: 'amount_cents', label: 'Amount', align: 'right', render: (r) => centsToDisplay(r.amount_cents, r.currency) },
          { key: 'allocated_cents', label: 'Allocated', align: 'right', render: (r) => centsToDisplay(r.allocated_cents, r.currency) },
          { key: 'payment_method', label: 'Method' }, { key: 'reference', label: 'Reference' },
        ]}
        rows={payments.payments}
      />

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white border rounded-xl p-4"><div className="text-xs text-gray-400">Total Expenses (PKR-equiv.)</div><div className="text-lg font-bold mt-1">{centsToDisplay(expenses.total_pkr_cents, 'PKR')}</div></div>
      </div>
      <ReportTable
        title="Expenses by Category"
        csvFilename="expenses-by-category"
        columns={[
          { key: 'category', label: 'Category' }, { key: 'count', label: 'Count', align: 'right' },
          { key: 'total_cents', label: 'Total (PKR-equiv.)', align: 'right', render: (r) => centsToDisplay(r.total_cents, 'PKR') },
        ]}
        rows={expenses.by_category}
      />
      <ReportTable
        title="Expenses by Month"
        csvFilename="expenses-by-month"
        columns={[
          { key: 'month', label: 'Month' },
          { key: 'total_cents', label: 'Total (PKR-equiv.)', align: 'right', render: (r) => centsToDisplay(r.total_cents, 'PKR') },
        ]}
        rows={expenses.by_month}
      />
    </div>
  );
}
