import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import ConfirmDialog from '../../components/ConfirmDialog';
import type { CustomerRecord, SupplierRecord, ReceivableRow, PayableRow } from '../../api';
import { centsToDisplay, displayToCents } from '../../lib/money';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from '../../../shared/finance-constants';

const CURRENCIES = ['PKR', 'USD', 'EUR', 'GBP', 'AED'];

interface AllocRow {
  targetId: string; // order id or expense id, as string for <select>
  amount: string;
}

export default function PaymentForm({
  defaultDirection, presetCustomerId, presetSupplierId, onClose, onSaved,
}: {
  defaultDirection?: 'incoming' | 'outgoing';
  presetCustomerId?: number;
  presetSupplierId?: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [direction, setDirection] = useState<'incoming' | 'outgoing'>(defaultDirection ?? 'incoming');
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [customerId, setCustomerId] = useState(presetCustomerId ? String(presetCustomerId) : '');
  const [supplierId, setSupplierId] = useState(presetSupplierId ? String(presetSupplierId) : '');
  const [receivables, setReceivables] = useState<ReceivableRow[]>([]);
  const [payables, setPayables] = useState<PayableRow[]>([]);

  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [exchangeRate, setExchangeRate] = useState('1');
  const [method, setMethod] = useState('bank_transfer');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [allocations, setAllocations] = useState<AllocRow[]>([]);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [overpaymentConfirm, setOverpaymentConfirm] = useState<{ message: string } | null>(null);

  useEffect(() => {
    window.api.customers.list({ status: 'active' }).then(setCustomers).catch(() => {});
    window.api.suppliers.list({ status: 'active' }).then(setSuppliers).catch(() => {});
  }, []);

  useEffect(() => {
    if (direction === 'incoming' && customerId) {
      window.api.finance.receivables({ customerId: Number(customerId), status: 'all' }).then((rows) => {
        setReceivables(rows.filter((r) => r.status !== 'paid'));
      }).catch(() => {});
      const c = customers.find((c) => c.id === Number(customerId));
      if (c) setCurrency(c.currency);
    }
  }, [direction, customerId, customers]);

  useEffect(() => {
    if (direction === 'outgoing' && supplierId) {
      window.api.finance.payables({ supplierId: Number(supplierId), status: 'all' }).then((rows) => {
        setPayables(rows.filter((r) => r.status !== 'paid'));
      }).catch(() => {});
      const s = suppliers.find((s) => s.id === Number(supplierId));
      if (s) setCurrency(s.currency);
    }
  }, [direction, supplierId, suppliers]);

  async function handleCurrencyChange(c: string) {
    setCurrency(c);
    if (c === 'PKR') { setExchangeRate('1'); return; }
    try {
      const latest = await window.api.exchangeRates.latest(c);
      if (latest) setExchangeRate(String(latest));
    } catch { /* manual entry */ }
  }

  const targets = direction === 'incoming' ? receivables : payables;
  const amountCents = displayToCents(amount || '0');
  const allocatedCents = allocations.reduce((s, a) => s + displayToCents(a.amount || '0'), 0);
  const unallocatedCents = amountCents - allocatedCents;

  function addAllocationRow() { setAllocations((prev) => [...prev, { targetId: '', amount: '' }]); }
  function updateAllocationRow(idx: number, patch: Partial<AllocRow>) {
    setAllocations((prev) => prev.map((a, i) => (i === idx ? { ...a, ...patch } : a)));
  }
  function removeAllocationRow(idx: number) { setAllocations((prev) => prev.filter((_, i) => i !== idx)); }

  function buildAllocationPayload() {
    return allocations
      .filter((a) => a.targetId && a.amount)
      .map((a) => direction === 'incoming'
        ? { order_id: Number(a.targetId), amount_cents: displayToCents(a.amount) }
        : { expense_id: Number(a.targetId), amount_cents: displayToCents(a.amount) });
  }

  async function submit(allowOverpayment: boolean) {
    setError('');
    if (direction === 'incoming' && !customerId) return setError('Please select a customer.');
    if (direction === 'outgoing' && !supplierId) return setError('Please select a supplier.');
    if (!amount || Number(amount) <= 0) return setError('Amount must be greater than zero.');
    if (allocatedCents > amountCents) return setError('Total allocated cannot exceed the payment amount.');

    setSaving(true);
    const payload = {
      direction,
      customer_id: direction === 'incoming' ? Number(customerId) : null,
      supplier_id: direction === 'outgoing' ? Number(supplierId) : null,
      payment_date: paymentDate,
      amount_cents: amountCents,
      currency,
      exchange_rate: Number(exchangeRate) || 1,
      payment_method: method,
      reference,
      notes,
      allocations: buildAllocationPayload(),
      allow_overpayment: allowOverpayment,
    };
    try {
      await window.api.payments.create(payload);
      onSaved();
    } catch (e: any) {
      const msg: string = e.message || 'Failed to save payment.';
      if (msg.includes('OVERPAYMENT:') && !allowOverpayment) {
        setOverpaymentConfirm({ message: msg.replace('OVERPAYMENT:', '').trim() });
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title="Record Payment" onClose={onClose} wide>
      <form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

        <div className="flex gap-2">
          <button type="button" onClick={() => setDirection('incoming')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium ${direction === 'incoming' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
            Customer Payment (Received)
          </button>
          <button type="button" onClick={() => setDirection('outgoing')}
            className={`flex-1 py-2 rounded-lg text-sm font-medium ${direction === 'outgoing' ? 'bg-brand-600 text-white' : 'bg-gray-100 text-gray-600'}`}>
            Supplier Payment (Paid)
          </button>
        </div>

        <div className="grid grid-cols-3 gap-4">
          {direction === 'incoming' ? (
            <Field label="Customer *">
              <select className="input" value={customerId} onChange={(e) => { setCustomerId(e.target.value); setAllocations([]); }}>
                <option value="">Select customer…</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.company_name}</option>)}
              </select>
            </Field>
          ) : (
            <Field label="Supplier *">
              <select className="input" value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setAllocations([]); }}>
                <option value="">Select supplier…</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.company_name}</option>)}
              </select>
            </Field>
          )}
          <Field label="Date *">
            <input className="input" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          </Field>
          <Field label="Payment Method">
            <select className="input" value={method} onChange={(e) => setMethod(e.target.value)}>
              {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{PAYMENT_METHOD_LABELS[m]}</option>)}
            </select>
          </Field>
          <Field label="Currency">
            <select className="input" value={currency} onChange={(e) => handleCurrencyChange(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </Field>
          <Field label={`Amount (${currency}) *`}>
            <input className="input" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          {currency !== 'PKR' && (
            <Field label="Exchange Rate to PKR">
              <input className="input" type="number" min="0" step="0.0001" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} />
            </Field>
          )}
          <Field label="Reference Number">
            <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Cheque #, transfer ref…" />
          </Field>
        </div>

        {(customerId || supplierId) && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">
                Allocate to {direction === 'incoming' ? 'Orders' : 'Expenses'} (optional)
              </span>
              <button type="button" onClick={addAllocationRow} className="text-xs text-brand-600 flex items-center gap-1"><Plus size={14} /> Add Allocation</button>
            </div>
            {targets.length === 0 && (
              <div className="text-xs text-gray-400 mb-2">No outstanding {direction === 'incoming' ? 'orders' : 'expenses'} for this {direction === 'incoming' ? 'customer' : 'supplier'} — payment will be recorded unallocated.</div>
            )}
            {allocations.map((row, idx) => {
              const target = targets.find((t: any) => String(direction === 'incoming' ? (t as ReceivableRow).order_id : (t as PayableRow).expense_id) === row.targetId);
              return (
                <div key={idx} className="flex gap-2 mb-2 items-center">
                  <select className="input flex-1" value={row.targetId} onChange={(e) => updateAllocationRow(idx, { targetId: e.target.value })}>
                    <option value="">Select {direction === 'incoming' ? 'order' : 'expense'}…</option>
                    {targets.map((t: any) => {
                      const id = direction === 'incoming' ? t.order_id : t.expense_id;
                      const label = direction === 'incoming' ? t.order_number : t.expense_number;
                      return <option key={id} value={id}>{label} — outstanding {centsToDisplay(t.outstanding_cents, t.currency)}</option>;
                    })}
                  </select>
                  <input className="input w-32 text-right" type="number" min="0" step="0.01" placeholder="Amount"
                    value={row.amount} onChange={(e) => updateAllocationRow(idx, { amount: e.target.value })} />
                  <button type="button" onClick={() => removeAllocationRow(idx)} className="text-gray-300 hover:text-red-500"><Trash2 size={14} /></button>
                </div>
              );
            })}
            {allocations.length > 0 && (
              <div className="text-xs text-gray-500 flex justify-between border-t pt-2 mt-1">
                <span>Allocated: {centsToDisplay(allocatedCents, currency)}</span>
                <span className={unallocatedCents < 0 ? 'text-red-600 font-medium' : ''}>
                  Unallocated: {centsToDisplay(unallocatedCents, currency)}
                </span>
              </div>
            )}
          </div>
        )}

        <Field label="Notes">
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Saving…' : 'Record Payment'}</button>
        </div>
      </form>

      {overpaymentConfirm && (
        <ConfirmDialog
          title="Exceeds Outstanding Balance"
          message={`${overpaymentConfirm.message} Record it anyway? The excess will show as a credit (negative outstanding) rather than being discarded.`}
          confirmLabel="Record as Credit"
          danger
          onConfirm={() => { setOverpaymentConfirm(null); submit(true); }}
          onCancel={() => setOverpaymentConfirm(null)}
        />
      )}
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
      {children}
    </label>
  );
}
