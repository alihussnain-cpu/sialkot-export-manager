import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import type { ExchangeRateRecord, CompanyRecord, UserRecord } from '../../api';
import EmptyState from '../../components/EmptyState';
import LicensePanel from './LicensePanel';
import { APP_NAME, APP_VERSION } from '../../../shared/version';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'AED'];

export default function SettingsPage({ currentUser }: { currentUser: UserRecord }) {
  const [rates, setRates] = useState<ExchangeRateRecord[]>([]);
  const [currency, setCurrency] = useState('USD');
  const [rate, setRate] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [allowNegative, setAllowNegative] = useState(false);

  async function load() {
    setRates(await window.api.exchangeRates.list());
    try {
      const s = await window.api.inventory.getAllowNegative();
      setAllowNegative(s.allow_negative_inventory);
    } catch { /* default false */ }
  }
  useEffect(() => { load(); }, []);

  async function handleAddRate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!rate || Number(rate) <= 0) return setError('Rate must be greater than zero.');
    setSaving(true);
    try {
      await window.api.exchangeRates.add({ currency, rate_to_pkr: Number(rate), effective_date: effectiveDate, notes });
      setRate(''); setNotes('');
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to add rate.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleNegative(value: boolean) {
    setAllowNegative(value);
    try {
      await window.api.inventory.setAllowNegative(value);
    } catch { /* best-effort */ }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-bold">Settings</h1>
        <p className="text-sm text-gray-500">Company details, document settings, exchange rates and system preferences</p>
      </div>

      <CompanySettings />

      <LicensePanel currentUser={currentUser} />

      <section className="bg-white border rounded-xl p-5">
        <h2 className="font-semibold text-gray-800 mb-3">About</h2>
        <div className="text-sm text-gray-600">
          <div className="font-medium text-gray-800">{APP_NAME}</div>
          <div className="text-xs text-gray-400 mt-0.5">Version {APP_VERSION}</div>
        </div>
      </section>

      <section className="bg-white border rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-semibold text-gray-800">Exchange Rates</h2>
          <p className="text-xs text-gray-500">
            Manually maintained — the software never calls an online exchange-rate service. Adding a new
            rate never edits past rates, so historical transactions keep the rate they were recorded with.
          </p>
        </div>
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <form onSubmit={handleAddRate} className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Currency</label>
            <select className="input w-28" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Rate to PKR</label>
            <input className="input w-32" type="number" min="0" step="0.0001" value={rate} onChange={(e) => setRate(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Effective Date</label>
            <input className="input w-40" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
          </div>
          <div className="flex-1 min-w-[160px]">
            <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
            <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
          </div>
          <button type="submit" disabled={saving} className="btn-primary flex items-center gap-1"><Plus size={15} /> Add Rate</button>
        </form>

        {rates.length === 0 ? (
          <EmptyState title="No exchange rates recorded yet" description="Add a rate above so expenses and payments in foreign currencies convert to PKR automatically." />
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-3 py-2">Currency</th>
                  <th className="text-right px-3 py-2">Rate to PKR</th>
                  <th className="text-left px-3 py-2">Effective Date</th>
                  <th className="text-left px-3 py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rates.map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2 font-medium">{r.currency}</td>
                    <td className="px-3 py-2 text-right">{r.rate_to_pkr}</td>
                    <td className="px-3 py-2">{new Date(r.effective_date).toLocaleDateString()}</td>
                    <td className="px-3 py-2 text-gray-500">{r.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-white border rounded-xl p-5">
        <h2 className="font-semibold text-gray-800 mb-1">Inventory</h2>
        <label className="flex items-center gap-2 text-sm text-gray-700 mt-2">
          <input type="checkbox" checked={allowNegative} onChange={(e) => handleToggleNegative(e.target.checked)} />
          Allow stock to go negative (off by default — recording a stock-out that would go below zero is blocked)
        </label>
        <div className="mt-4 pt-4 border-t">
          <InventoryReconciliation />
        </div>
      </section>
    </div>
  );
}

function InventoryReconciliation() {
  const [checking, setChecking] = useState(false);
  const [discrepancies, setDiscrepancies] = useState<Array<{ product_id: number; sku: string; product_name: string; cached_stock: number; ledger_stock: number; difference: number }> | null>(null);
  const [reconciling, setReconciling] = useState<number | null>(null);

  async function handleCheck() {
    setChecking(true);
    try {
      setDiscrepancies(await window.api.inventory.discrepancies());
    } finally {
      setChecking(false);
    }
  }

  async function handleReconcile(productId: number) {
    setReconciling(productId);
    try {
      await window.api.inventory.reconcile(productId);
      await handleCheck();
    } finally {
      setReconciling(null);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div>
          <div className="text-sm font-medium text-gray-800">Stock Consistency Check</div>
          <p className="text-xs text-gray-500">
            Verifies every product's cached stock still equals the sum of its movement ledger. Never
            changes anything automatically — review and reconcile each mismatch explicitly.
          </p>
        </div>
        <button onClick={handleCheck} disabled={checking} className="btn-secondary text-sm whitespace-nowrap">
          {checking ? 'Checking…' : 'Run Check'}
        </button>
      </div>

      {discrepancies !== null && (
        discrepancies.length === 0 ? (
          <div className="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
            No discrepancies found — every product's cached stock matches its movement ledger.
          </div>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
                <tr>
                  <th className="text-left px-3 py-2">Product</th>
                  <th className="text-right px-3 py-2">Cached Stock</th>
                  <th className="text-right px-3 py-2">Ledger Total</th>
                  <th className="text-right px-3 py-2">Difference</th>
                  <th></th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {discrepancies.map((d) => (
                  <tr key={d.product_id}>
                    <td className="px-3 py-2">{d.product_name} <span className="text-gray-400 font-mono text-xs">({d.sku})</span></td>
                    <td className="px-3 py-2 text-right">{d.cached_stock}</td>
                    <td className="px-3 py-2 text-right">{d.ledger_stock}</td>
                    <td className="px-3 py-2 text-right text-red-600 font-medium">{d.difference > 0 ? '+' : ''}{d.difference}</td>
                    <td className="px-3 py-2 text-right">
                      <button onClick={() => handleReconcile(d.product_id)} disabled={reconciling === d.product_id} className="text-xs text-brand-600 hover:underline">
                        {reconciling === d.product_id ? 'Fixing…' : 'Reconcile'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      <section className="bg-white border rounded-xl p-5">
        <h2 className="font-semibold text-gray-800 mb-1">Production Stages</h2>
        <p className="text-xs text-gray-500 mb-3">
          Not every exporter uses every stage — add, rename, or deactivate stages to match your own floor.
          New production orders only get stage rows for currently-active stages.
        </p>
        <ProductionStagesManager />
      </section>
    </div>
  );
}

function ProductionStagesManager() {
  const [stages, setStages] = useState<Array<{ id: number; name: string; sort_order: number; is_active: number }>>([]);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');

  async function load() {
    setStages(await window.api.production.listStages(true));
  }
  useEffect(() => { load(); }, []);

  async function handleAdd() {
    setError('');
    if (!newName.trim()) return;
    try {
      await window.api.production.createStage(newName.trim());
      setNewName('');
      load();
    } catch (e: any) {
      setError(e.message || 'Failed to add stage.');
    }
  }

  async function toggleActive(stage: { id: number; is_active: number }) {
    await window.api.production.updateStageDef(stage.id, { is_active: !stage.is_active });
    load();
  }

  async function move(idx: number, dir: -1 | 1) {
    const next = [...stages];
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= next.length) return;
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    setStages(next);
    await window.api.production.reorderStages(next.map((s) => s.id));
    load();
  }

  return (
    <div className="space-y-3">
      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
      <div className="flex gap-2">
        <input className="input" placeholder="New stage name…" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAdd()} />
        <button onClick={handleAdd} className="btn-primary px-3"><Plus size={16} /></button>
      </div>
      <div className="border rounded-lg divide-y max-h-80 overflow-y-auto">
        {stages.map((s, idx) => (
          <div key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
            <span className={s.is_active ? 'text-gray-800' : 'text-gray-400 line-through'}>{s.name}</span>
            <div className="flex items-center gap-3 text-xs">
              <button onClick={() => move(idx, -1)} className="text-gray-400 hover:text-gray-700" disabled={idx === 0}>↑</button>
              <button onClick={() => move(idx, 1)} className="text-gray-400 hover:text-gray-700" disabled={idx === stages.length - 1}>↓</button>
              <button onClick={() => toggleActive(s)} className="text-brand-600 hover:underline">{s.is_active ? 'Deactivate' : 'Activate'}</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CompanySettings() {
  const [company, setCompany] = useState<Partial<CompanyRecord>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    window.api.company.get().then((c) => { if (c) setCompany(c); });
  }, []);

  function set<K extends keyof CompanyRecord>(key: K, value: any) {
    setCompany((c) => ({ ...c, [key]: value }));
    setSaved(false);
  }

  async function handleSave() {
    setSaving(true);
    try {
      await window.api.company.save(company);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-white border rounded-xl p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-gray-800">Company &amp; Document Settings</h2>
        <p className="text-xs text-gray-500">Shown on the letterhead of every Quotation, Proforma, Commercial Invoice, and Packing List.</p>
      </div>
      <div className="grid grid-cols-3 gap-4 text-sm">
        <Field label="Company Name"><input className="input" value={company.company_name ?? ''} onChange={(e) => set('company_name', e.target.value)} /></Field>
        <Field label="Phone"><input className="input" value={company.phone ?? ''} onChange={(e) => set('phone', e.target.value)} /></Field>
        <Field label="Email"><input className="input" value={company.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Field>
        <Field label="Address" full><input className="input" value={company.address ?? ''} onChange={(e) => set('address', e.target.value)} /></Field>
        <Field label="City"><input className="input" value={company.city ?? ''} onChange={(e) => set('city', e.target.value)} /></Field>
        <Field label="Country"><input className="input" value={company.country ?? ''} onChange={(e) => set('country', e.target.value)} /></Field>
        <Field label="NTN"><input className="input" value={company.ntn ?? ''} onChange={(e) => set('ntn', e.target.value)} /></Field>
        <Field label="STRN"><input className="input" value={company.strn ?? ''} onChange={(e) => set('strn', e.target.value)} /></Field>
        <Field label="Bank Name"><input className="input" value={company.bank_name ?? ''} onChange={(e) => set('bank_name', e.target.value)} /></Field>
        <Field label="Account Title"><input className="input" value={company.account_title ?? ''} onChange={(e) => set('account_title', e.target.value)} /></Field>
        <Field label="Bank Account / IBAN"><input className="input" value={company.bank_account ?? ''} onChange={(e) => set('bank_account', e.target.value)} /></Field>
        <Field label="SWIFT / BIC"><input className="input" value={company.swift_code ?? ''} onChange={(e) => set('swift_code', e.target.value)} /></Field>
      </div>
      <div className="flex items-center gap-3">
        <button onClick={handleSave} disabled={saving} className="btn-primary text-sm">{saving ? 'Saving…' : 'Save'}</button>
        {saved && <span className="text-xs text-green-600">Saved.</span>}
      </div>
    </section>
  );
}

function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return <label className={`block ${full ? 'col-span-3' : ''}`}><span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>{children}</label>;
}
