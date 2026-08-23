import { useState } from 'react';
import { ShieldCheck, Check } from 'lucide-react';
import { APP_NAME } from '../../shared/version';
import type { LicenseStatus } from '../api';

export default function LicenseActivation({ onActivated }: { onActivated: (status: LicenseStatus) => void }) {
  const [licenseKey, setLicenseKey] = useState('');
  const [error, setError] = useState('');
  const [activating, setActivating] = useState(false);
  const [activated, setActivated] = useState<LicenseStatus | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!licenseKey.trim()) return setError('Please enter your license key.');
    setActivating(true);
    try {
      const status = await window.api.license.activate(licenseKey.trim());
      setActivated(status);
    } catch (e: any) {
      setError(e.message || 'Activation failed. Please check your license key and try again.');
    } finally {
      setActivating(false);
    }
  }

  if (activated?.license) {
    const l = activated.license;
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="bg-white border rounded-2xl shadow-sm p-8 w-full max-w-md text-center">
          <div className="w-14 h-14 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
            <Check size={28} className="text-green-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-800 mb-1">License Activated</h1>
          <p className="text-sm text-gray-500 mb-6">You're all set — continue to {APP_NAME}.</p>
          <div className="text-left bg-gray-50 rounded-lg p-4 space-y-2 text-sm mb-6">
            <Row label="Company" value={l.company_name} />
            <Row label="License Type" value={l.license_type.toUpperCase()} />
            <Row label="Activated" value={l.activation_date ? new Date(l.activation_date).toLocaleDateString() : '—'} />
            <Row label="Status" value={l.effective_status.toUpperCase()} />
          </div>
          <button onClick={() => onActivated(activated)} className="btn-primary w-full">Continue</button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex items-center justify-center bg-gray-50">
      <div className="bg-white border rounded-2xl shadow-sm p-8 w-full max-w-md">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-full bg-brand-50 flex items-center justify-center mx-auto mb-3">
            <ShieldCheck size={28} className="text-brand-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-800">{APP_NAME}</h1>
          <p className="text-sm text-gray-500">License Activation</p>
        </div>

        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mb-4">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="block text-xs font-medium text-gray-600 mb-1">License Key</span>
            <textarea
              className="input font-mono text-xs leading-relaxed"
              rows={4}
              value={licenseKey}
              onChange={(e) => setLicenseKey(e.target.value)}
              placeholder="SXM-LICENSE-V1...."
              autoFocus
            />
            <span className="block text-[11px] text-gray-400 mt-1">
              Paste the full license key your software provider sent you. Your company name is embedded in the key itself.
            </span>
          </label>
          <button type="submit" disabled={activating} className="btn-primary w-full">
            {activating ? 'Activating…' : 'Activate License'}
          </button>
        </form>

        <p className="text-xs text-gray-400 text-center mt-6">
          Don't have a license key? Contact your software provider to purchase one.
        </p>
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
