import { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { centsToDisplay } from '../../lib/money';
import EmptyState from '../../components/EmptyState';
import { PAYMENT_METHOD_LABELS } from '../../../shared/finance-constants';
import PaymentDetail from '../Payments/PaymentDetail';

type Tab = 'overview' | 'purchases' | 'payments' | 'notes';

export default function SupplierProfile({ id, onBack }: { id: number; onBack: () => void }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [openPaymentId, setOpenPaymentId] = useState<number | null>(null);

  async function load() {
    try {
      setData(await window.api.suppliers.profile(id));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  if (openPaymentId !== null) {
    return <PaymentDetail id={openPaymentId} onBack={() => { setOpenPaymentId(null); load(); }} />;
  }

  if (error) return <div className="text-sm text-red-600">{error}</div>;
  if (!data) return <div className="text-gray-400 text-sm">Loading…</div>;

  const { supplier, total_purchases_cents, total_paid_cents, outstanding_cents, last_transaction_date, purchases, payments } = data;

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft size={15} /> Back to Suppliers
      </button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">{supplier.company_name}</h1>
          <p className="text-sm text-gray-500">{supplier.supplier_code} · {supplier.material_type || 'General Supplier'}</p>
        </div>
        <span className={`text-xs px-2 py-1 rounded-full ${supplier.is_archived ? 'bg-gray-100 text-gray-500' : 'bg-green-50 text-green-700'}`}>
          {supplier.is_archived ? 'Archived' : 'Active'}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Stat label="Total Purchases / Expenses" value={centsToDisplay(total_purchases_cents, supplier.currency)} />
        <Stat label="Total Paid" value={centsToDisplay(total_paid_cents, supplier.currency)} />
        <Stat label="Outstanding" value={centsToDisplay(outstanding_cents, supplier.currency)} highlight={outstanding_cents > 0} />
        <Stat label="Last Transaction" value={last_transaction_date ? new Date(last_transaction_date).toLocaleDateString() : '—'} />
      </div>

      <div className="flex gap-1 border-b">
        {(['overview', 'purchases', 'payments', 'notes'] as Tab[]).map((t) => (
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
          <Info label="Contact Person" value={supplier.contact_person} />
          <Info label="Phone" value={supplier.phone} />
          <Info label="WhatsApp" value={supplier.whatsapp} />
          <Info label="Email" value={supplier.email} />
          <Info label="Website" value={supplier.website} />
          <Info label="Currency" value={supplier.currency} />
          <Info label="Payment Terms" value={supplier.payment_terms} />
          <Info label="City / Country" value={[supplier.city, supplier.country].filter(Boolean).join(', ')} />
          <Info label="Address" value={supplier.address} full />
        </div>
      )}

      {tab === 'purchases' && (
        purchases.length === 0
          ? <EmptyState title="No purchases yet" description="Expenses linked to this supplier will appear here once you record some on the Expenses page." />
          : <ExpensesMiniTable rows={purchases} />
      )}
      {tab === 'payments' && (
        payments.length === 0
          ? <EmptyState title="No payments yet" description="Payments made to this supplier will appear here once you record some on the Payments page." />
          : <PaymentsMiniTable payments={payments} onOpen={(paymentId) => setOpenPaymentId(paymentId)} />
      )}
      {tab === 'notes' && (
        <div className="bg-white border rounded-xl p-5 text-sm text-gray-700 whitespace-pre-wrap">
          {supplier.notes || <span className="text-gray-400">No notes for this supplier yet.</span>}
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

function ExpensesMiniTable({ rows }: { rows: any[] }) {
  return (
    <div className="bg-white border rounded-xl overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
          <tr>
            <th className="text-left px-4 py-2">#</th>
            <th className="text-left px-4 py-2">Date</th>
            <th className="text-left px-4 py-2">Category</th>
            <th className="text-left px-4 py-2">Description</th>
            <th className="text-right px-4 py-2">Amount</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="px-4 py-2 font-medium text-gray-700">{r.expense_number}</td>
              <td className="px-4 py-2">{new Date(r.expense_date).toLocaleDateString()}</td>
              <td className="px-4 py-2">{r.category}</td>
              <td className="px-4 py-2 text-gray-500">{r.description || '—'}</td>
              <td className="px-4 py-2 text-right">{centsToDisplay(r.amount_cents, r.currency)}</td>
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
            <th className="text-left px-4 py-2">Allocated Expense(s)</th>
            <th className="text-right px-4 py-2">Amount</th>
            <th className="text-right px-4 py-2">Unallocated</th>
            <th className="text-left px-4 py-2">Method</th>
            <th className="text-left px-4 py-2">Reference</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {payments.map((p) => (
            <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => onOpen(p.id)}>
              <td className="px-4 py-2 font-medium text-brand-700">{p.payment_number}</td>
              <td className="px-4 py-2">{new Date(p.payment_date).toLocaleDateString()}</td>
              <td className="px-4 py-2 text-gray-500">{p.allocated_expenses || '—'}</td>
              <td className="px-4 py-2 text-right font-medium text-red-600">{centsToDisplay(p.amount_cents, p.currency)}</td>
              <td className="px-4 py-2 text-right text-gray-500">{p.unallocated_cents > 0 ? centsToDisplay(p.unallocated_cents, p.currency) : '—'}</td>
              <td className="px-4 py-2 capitalize">{PAYMENT_METHOD_LABELS[p.payment_method] ?? p.payment_method ?? '—'}</td>
              <td className="px-4 py-2 text-gray-500">{p.reference || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
