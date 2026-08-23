import { useState } from 'react';
import { AlertTriangle, Download, RefreshCw } from 'lucide-react';
import { APP_NAME } from '../../shared/version';
import type { LicenseStatus } from '../api';

const REASON_MESSAGES: Record<string, string> = {
  expired: 'This license has expired.',
  suspended: 'This license has been suspended.',
  deactivated: 'This license has been deactivated.',
  inactive: 'No active license was found for this installation.',
  trial: 'Your trial period has ended.',
};

export default function LicenseBlocked({ status, onRecheck }: { status: LicenseStatus; onRecheck: () => void }) {
  const [backingUp, setBackingUp] = useState(false);
  const [backupMessage, setBackupMessage] = useState('');
  const [reactivating, setReactivating] = useState(false);
  const [key, setKey] = useState('');
  const [error, setError] = useState('');

  const effectiveStatus = status.license?.effective_status ?? 'inactive';
  const isTrialExpired = status.license?.license_type === 'trial' && effectiveStatus === 'expired';

  async function handleBackup() {
    setBackingUp(true);
    setBackupMessage('');
    try {
      const res = await window.api.backup.create();
      setBackupMessage(res.ok ? `Backup saved${res.path ? ` to ${res.path}` : ''}.` : 'Backup failed.');
    } catch (e: any) {
      setBackupMessage(e.message || 'Backup failed.');
    } finally {
      setBackingUp(false);
    }
  }

  async function handleReactivate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setReactivating(true);
    try {
      await window.api.license.activate(key);
      onRecheck();
    } catch (e: any) {
      setError(e.message || 'Activation failed.');
    } finally {
      setReactivating(false);
    }
  }

  return (
    <div className="h-screen flex items-center justify-center bg-gray-50 p-6">
      <div className="bg-white border rounded-2xl shadow-sm p-8 w-full max-w-lg">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 flex items-center justify-center shrink-0">
            <AlertTriangle size={22} className="text-amber-600" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-800">{APP_NAME}</h1>
            <p className="text-sm text-gray-500">Your software license requires attention.</p>
          </div>
        </div>

        <div className="bg-gray-50 rounded-lg p-4 space-y-2 text-sm mb-4">
          <Row label="License ID" value={status.license ? `#${status.license.id}` : '—'} />
          <Row label="Status" value={effectiveStatus.toUpperCase()} />
          <Row label="Reason" value={isTrialExpired ? REASON_MESSAGES.trial : (REASON_MESSAGES[effectiveStatus] ?? 'This license is not currently active.')} />
        </div>

        <p className="text-sm text-gray-600 mb-4">
          {isTrialExpired
            ? 'Your trial has ended. Please activate a commercial license to continue.'
            : 'Please contact your software provider for support, or enter a new license key below.'}
          {' '}Your data is safe and has not been affected.
        </p>

        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-3">{error}</div>}

        <form onSubmit={handleReactivate} className="space-y-3 mb-4">
          <textarea className="input font-mono text-xs" rows={3} placeholder="SXM-LICENSE-V1...." value={key} onChange={(e) => setKey(e.target.value)} />
          <button type="submit" disabled={reactivating} className="btn-primary w-full flex items-center justify-center gap-2">
            <RefreshCw size={14} /> {reactivating ? 'Activating…' : 'Activate New License'}
          </button>
        </form>

        <div className="border-t pt-4 flex items-center justify-between">
          <div className="text-xs text-gray-400">Need your data before resolving this? You can still back it up.</div>
          <button onClick={handleBackup} disabled={backingUp} className="btn-secondary text-sm flex items-center gap-1.5 shrink-0">
            <Download size={14} /> {backingUp ? 'Backing up…' : 'Backup My Data'}
          </button>
        </div>
        {backupMessage && <p className="text-xs text-gray-500 mt-2">{backupMessage}</p>}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-500">{label}</span>
      <span className="font-medium text-gray-800">{value}</span>
    </div>
  );
}
