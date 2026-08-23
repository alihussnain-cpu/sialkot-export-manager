import { useEffect, useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import { centsToDisplay } from '../../lib/money';
import { PAYMENT_METHOD_LABELS, ALLOCATION_STATUS_LABELS } from '../../../shared/finance-constants';
import ConfirmDialog from '../../components/ConfirmDialog';

export default function PaymentDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [payment, setPayment] = useState<any>(null);
  const [error, setError] = useState('');
  const [removeTarget, setRemoveTarget] = useState<number | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  async function load() {
    try {
      setPayment(await window.api.payments.get(id));
    } catch (e: any) {
      setError(e.message || 'Failed to load payment.');
    }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleRemoveAllocation() {
    if (!removeTarget) return;
    try {
      await window.api.payments.removeAllocation(removeTarget);
      setRemoveTarget(null);
      load();
    } catch (e: any) {
      setError(e.message);
      setRemoveTarget(null);
    }
  }

  async function handleDelete() {
    try {
      await window.api.payments.delete(id);
      onBack();
    } catch (e: any) {
      setError(e.message);
      setDeleteConfirm(false);
    }
  }

  if (error && !payment) return <div className="text-sm text-red-600">{error}</div>;
  if (!payment) return <div className="text-gray-400 text-sm">Loading…</div>;

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft size={15} /> Back to Payments
      </button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">{payment.payment_number}</h1>
          <p className="text-sm text-gray-500">
            {payment.direction === 'incoming' ? `From ${payment.customer_name}` : `To ${payment.supplier_name}`}
            {' · '}{new Date(payment.payment_date).toLocaleDateString()}
          </p>
        </div>
        {payment.allocations.length === 0 && (
          <button onClick={() => setDeleteConfirm(true)} className="text-sm text-red-600 hover:underline">Delete Payment</button>
        )}
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="grid grid-cols-4 gap-4">
        <Stat label="Amount" value={centsToDisplay(payment.amount_cents, payment.currency)} />
        <Stat label="Allocated" value={centsToDisplay(payment.allocated_cents, payment.currency)} />
        <Stat label="Unallocated" value={centsToDisplay(payment.unallocated_cents, payment.currency)} valueClass={payment.unallocated_cents > 0 ? 'text-amber-600' : ''} />
        <Stat label="Status" value={ALLOCATION_STATUS_LABELS[payment.allocation_status]} />
      </div>

      <div className="grid grid-cols-3 gap-3 text-xs bg-gray-50 border rounded-lg p-3">
        <div><span className="text-gray-400 block">Method</span>{PAYMENT_METHOD_LABELS[payment.payment_method] ?? payment.payment_method}</div>
        <div><span className="text-gray-400 block">Reference</span>{payment.reference || '—'}</div>
        <div><span className="text-gray-400 block">Notes</span>{payment.notes || '—'}</div>
      </div>

      <div className="bg-white border rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-2">Allocated To</th>
              <th className="text-right px-4 py-2">Amount</th>
              <th className="w-10"></th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {payment.allocations.length === 0 ? (
              <tr><td colSpan={3} className="px-4 py-6 text-center text-gray-400 text-sm">No allocations recorded — this payment is unallocated.</td></tr>
            ) : payment.allocations.map((a: any) => (
              <tr key={a.id}>
                <td className="px-4 py-2">{a.order_number ? `Order ${a.order_number}` : `Expense ${a.expense_number}`}</td>
                <td className="px-4 py-2 text-right">{centsToDisplay(a.amount_cents, payment.currency)}</td>
                <td className="px-4 py-2">
                  <button onClick={() => setRemoveTarget(a.id)} className="text-gray-300 hover:text-red-500"><Trash2 size={14} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {removeTarget && (
        <ConfirmDialog
          title="Remove Allocation"
          message="Remove this allocation? The amount will become unallocated on this payment."
          confirmLabel="Remove"
          danger
          onConfirm={handleRemoveAllocation}
          onCancel={() => setRemoveTarget(null)}
        />
      )}
      {deleteConfirm && (
        <ConfirmDialog
          title="Delete Payment"
          message={`Delete payment ${payment.payment_number}? This cannot be undone.`}
          confirmLabel="Delete"
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleteConfirm(false)}
        />
      )}
    </div>
  );
}

function Stat({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="bg-white border rounded-xl p-4">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-lg font-bold mt-1 ${valueClass ?? 'text-gray-800'}`}>{value}</div>
    </div>
  );
}
