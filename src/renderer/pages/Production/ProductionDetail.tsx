import { useEffect, useState } from 'react';
import { ArrowLeft, Plus, ChevronDown, ChevronUp } from 'lucide-react';
import type { ProductionOrderRecord, ProductionItemRecord } from '../../api';
import Modal from '../../components/Modal';
import {
  PRODUCTION_STATUSES, PRODUCTION_STATUS_LABELS, PRODUCTION_STATUS_COLORS,
  PRIORITIES, PRIORITY_LABELS, STAGE_STATUSES, STAGE_STATUS_LABELS, STAGE_STATUS_COLORS,
  REJECTION_REASONS, REJECTION_REASON_LABELS,
} from '../../../shared/production-constants';

export default function ProductionDetail({ id, onBack }: { id: number; onBack: () => void }) {
  const [po, setPo] = useState<ProductionOrderRecord | null>(null);
  const [error, setError] = useState('');
  const [expandedItem, setExpandedItem] = useState<number | null>(null);
  const [completingItem, setCompletingItem] = useState<ProductionItemRecord | null>(null);
  const [savingHeader, setSavingHeader] = useState(false);

  async function load() {
    try {
      setPo(await window.api.production.get(id));
    } catch (e: any) {
      setError(e.message || 'Failed to load production order.');
    }
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line

  async function handleHeaderChange(patch: any) {
    if (!po) return;
    setSavingHeader(true);
    try {
      await window.api.production.update(po.id, patch);
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingHeader(false);
    }
  }

  async function handleStageUpdate(stageProgressId: number, patch: any) {
    try {
      await window.api.production.updateStage(stageProgressId, patch);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  if (error && !po) return <div className="text-sm text-red-600">{error}</div>;
  if (!po) return <div className="text-gray-400 text-sm">Loading…</div>;

  return (
    <div className="space-y-5">
      <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ArrowLeft size={15} /> Back to Production
      </button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold">{po.production_number}</h1>
          <p className="text-sm text-gray-500">{po.order_number} · {po.customer_name}</p>
        </div>
        <select
          className={`text-sm px-3 py-1.5 rounded-lg border-0 font-medium ${PRODUCTION_STATUS_COLORS[po.status]}`}
          value={po.status} disabled={savingHeader}
          onChange={(e) => handleHeaderChange({ status: e.target.value })}
        >
          {PRODUCTION_STATUSES.map((s) => <option key={s} value={s}>{PRODUCTION_STATUS_LABELS[s]}</option>)}
        </select>
      </div>

      {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}

      <div className="grid grid-cols-4 gap-3 bg-gray-50 border rounded-lg p-3 text-xs">
        <label className="block">
          <span className="text-gray-400 block mb-1">Priority</span>
          <select className="input py-1" value={po.priority} onChange={(e) => handleHeaderChange({ priority: e.target.value })}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-gray-400 block mb-1">Start Date</span>
          <input className="input py-1" type="date" defaultValue={po.start_date ?? ''} onBlur={(e) => e.target.value && handleHeaderChange({ start_date: e.target.value })} />
        </label>
        <label className="block">
          <span className="text-gray-400 block mb-1">Expected Completion</span>
          <input className="input py-1" type="date" defaultValue={po.expected_completion_date ?? ''} onBlur={(e) => e.target.value && handleHeaderChange({ expected_completion_date: e.target.value })} />
        </label>
        <div>
          <span className="text-gray-400 block mb-1">Actual Completion</span>
          <div className="py-1">{po.actual_completion_date ? new Date(po.actual_completion_date).toLocaleDateString() : '—'}</div>
        </div>
      </div>

      <div className="space-y-3">
        {(po.items ?? []).map((item) => (
          <div key={item.id} className="bg-white border rounded-xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 cursor-pointer" onClick={() => setExpandedItem(expandedItem === item.id ? null : item.id)}>
              <div className="flex-1">
                <div className="font-medium text-gray-800">{item.product_name || item.order_item_description || 'Item'}</div>
                <div className="text-xs text-gray-400 font-mono">{item.sku}</div>
              </div>
              <div className="flex items-center gap-6 text-xs">
                <Stat label="Ordered" value={item.ordered_quantity} />
                <Stat label="Production" value={item.production_quantity} />
                <Stat label="Completed" value={item.completed_quantity} valueClass="text-green-600" />
                <Stat label="Rejected" value={item.rejected_quantity} valueClass="text-red-600" />
                <Stat label="Remaining" value={item.remaining_quantity} valueClass="text-amber-600" />
                <div className="w-32">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full bg-brand-600" style={{ width: `${Math.min(100, item.progress_percent)}%` }} />
                    </div>
                    <span className="text-gray-500 w-9 text-right">{Math.round(item.progress_percent)}%</span>
                  </div>
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); setCompletingItem(item); }}
                  className="btn-primary text-xs py-1.5 px-2.5 flex items-center gap-1"
                >
                  <Plus size={13} /> Record
                </button>
                {expandedItem === item.id ? <ChevronUp size={16} className="text-gray-400" /> : <ChevronDown size={16} className="text-gray-400" />}
              </div>
            </div>

            {expandedItem === item.id && (
              <div className="border-t bg-gray-50 px-4 py-3">
                <div className="text-xs font-medium text-gray-500 uppercase mb-2">Production Stages</div>
                <div className="grid grid-cols-2 gap-2">
                  {item.stages.map((stage) => (
                    <div key={stage.id} className="bg-white border rounded-lg p-2.5 flex items-center justify-between">
                      <div>
                        <div className="text-sm font-medium">{stage.stage_name}</div>
                        <div className="text-xs text-gray-400">Completed: {stage.quantity_completed}{stage.rejected_quantity > 0 ? ` · Rejected: ${stage.rejected_quantity}` : ''}</div>
                      </div>
                      <select
                        className={`text-xs px-2 py-1 rounded-full border-0 font-medium ${STAGE_STATUS_COLORS[stage.status]}`}
                        value={stage.status}
                        onChange={(e) => handleStageUpdate(stage.id, { status: e.target.value })}
                      >
                        {STAGE_STATUSES.map((s) => <option key={s} value={s}>{STAGE_STATUS_LABELS[s]}</option>)}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {completingItem && (
        <CompletionForm
          item={completingItem}
          onClose={() => setCompletingItem(null)}
          onSaved={() => { setCompletingItem(null); load(); }}
        />
      )}
    </div>
  );
}

function Stat({ label, value, valueClass }: { label: string; value: number; valueClass?: string }) {
  return (
    <div className="text-center">
      <div className="text-gray-400">{label}</div>
      <div className={`font-semibold ${valueClass ?? 'text-gray-800'}`}>{value}</div>
    </div>
  );
}

function CompletionForm({ item, onClose, onSaved }: { item: ProductionItemRecord; onClose: () => void; onSaved: () => void }) {
  const [completedQty, setCompletedQty] = useState('');
  const [rejectedQty, setRejectedQty] = useState('0');
  const [rejectionReason, setRejectionReason] = useState('');
  const [completionDate, setCompletionDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const completed = Number(completedQty) || 0;
    const rejected = Number(rejectedQty) || 0;
    if (completed === 0 && rejected === 0) return setError('Enter a completed or rejected quantity.');
    if (completed + rejected > item.remaining_quantity) {
      return setError(`Completed + Rejected (${completed + rejected}) exceeds the remaining quantity of ${item.remaining_quantity}.`);
    }
    setSaving(true);
    try {
      await window.api.production.recordCompletion(item.id, {
        completed_quantity: completed, rejected_quantity: rejected,
        rejection_reason: rejected > 0 ? (rejectionReason || 'other') : undefined,
        completion_date: completionDate, notes,
      });
      onSaved();
    } catch (e: any) {
      setError(e.message || 'Failed to record completion.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={`Record Completion — ${item.product_name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <div className="text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2">
          Remaining to process: <span className="font-medium text-gray-700">{item.remaining_quantity}</span> of {item.production_quantity}
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Completed Quantity">
            <input className="input" type="number" min="0" step="any" value={completedQty} onChange={(e) => setCompletedQty(e.target.value)} autoFocus />
          </Field>
          <Field label="Rejected Quantity">
            <input className="input" type="number" min="0" step="any" value={rejectedQty} onChange={(e) => setRejectedQty(e.target.value)} />
          </Field>
        </div>
        {Number(rejectedQty) > 0 && (
          <Field label="Rejection Reason">
            <select className="input" value={rejectionReason} onChange={(e) => setRejectionReason(e.target.value)}>
              <option value="">Select reason…</option>
              {REJECTION_REASONS.map((r) => <option key={r} value={r}>{REJECTION_REASON_LABELS[r]}</option>)}
            </select>
          </Field>
        )}
        <Field label="Date">
          <input className="input" type="date" value={completionDate} onChange={(e) => setCompletionDate(e.target.value)} />
        </Field>
        <Field label="Notes">
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-primary flex-1">{saving ? 'Saving…' : 'Record'}</button>
        </div>
      </form>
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
