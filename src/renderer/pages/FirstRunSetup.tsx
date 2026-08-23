import { useState } from 'react';

export default function FirstRunSetup({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [admin, setAdmin] = useState({ username: '', fullName: '', password: '' });
  const [company, setCompany] = useState({
    company_name: '',
    owner_name: '',
    address: '',
    city: 'Sialkot',
    country: 'Pakistan',
    phone: '',
    whatsapp: '',
    email: '',
    website: '',
    ntn: '',
    strn: '',
    bank_name: '',
    bank_account: '',
    default_currency: 'USD',
  });

  async function handleCreateAdmin() {
    setError('');
    if (!admin.username || !admin.fullName || admin.password.length < 4) {
      setError('Please fill in username, full name, and a password of at least 4 characters.');
      return;
    }
    try {
      const hasUser = await window.api.auth.hasAnyUser();
      if (!hasUser) {
        await window.api.auth.createUser(admin.username, admin.fullName, admin.password, 'admin');
      }
      setStep(2);
    } catch (e: any) {
      setError(e.message || 'Failed to create admin account.');
    }
  }

  async function handleSaveCompany() {
    setError('');
    if (!company.company_name.trim()) {
      setError('Company name is required.');
      return;
    }
    setSaving(true);
    try {
      await window.api.company.save(company);
      onDone();
    } catch (e: any) {
      setError(e.message || 'Failed to save company profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-900 to-brand-700 flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl p-8">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-brand-900">Sialkot Export Manager</h1>
          <p className="text-gray-500 text-sm">Offline Export Business Management System — first-time setup</p>
        </div>

        <div className="flex items-center gap-2 mb-6 text-sm">
          <StepPill active={step === 1} done={step === 2} label="1. Admin Account" />
          <div className="flex-1 h-px bg-gray-200" />
          <StepPill active={step === 2} done={false} label="2. Company Profile" />
        </div>

        {error && (
          <div className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <Field label="Username">
              <input className="input" value={admin.username}
                onChange={(e) => setAdmin({ ...admin, username: e.target.value })} placeholder="admin" />
            </Field>
            <Field label="Full Name">
              <input className="input" value={admin.fullName}
                onChange={(e) => setAdmin({ ...admin, fullName: e.target.value })} placeholder="e.g. Ahmad Khan" />
            </Field>
            <Field label="Password">
              <input className="input" type="password" value={admin.password}
                onChange={(e) => setAdmin({ ...admin, password: e.target.value })} placeholder="At least 4 characters" />
            </Field>
            <button onClick={handleCreateAdmin} className="btn-primary w-full">Continue</button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Company Name *">
                <input className="input" value={company.company_name}
                  onChange={(e) => setCompany({ ...company, company_name: e.target.value })} />
              </Field>
              <Field label="Owner Name">
                <input className="input" value={company.owner_name}
                  onChange={(e) => setCompany({ ...company, owner_name: e.target.value })} />
              </Field>
              <Field label="Address">
                <input className="input" value={company.address}
                  onChange={(e) => setCompany({ ...company, address: e.target.value })} />
              </Field>
              <Field label="City">
                <input className="input" value={company.city}
                  onChange={(e) => setCompany({ ...company, city: e.target.value })} />
              </Field>
              <Field label="Country">
                <input className="input" value={company.country}
                  onChange={(e) => setCompany({ ...company, country: e.target.value })} />
              </Field>
              <Field label="Phone">
                <input className="input" value={company.phone}
                  onChange={(e) => setCompany({ ...company, phone: e.target.value })} />
              </Field>
              <Field label="WhatsApp">
                <input className="input" value={company.whatsapp}
                  onChange={(e) => setCompany({ ...company, whatsapp: e.target.value })} />
              </Field>
              <Field label="Email">
                <input className="input" value={company.email}
                  onChange={(e) => setCompany({ ...company, email: e.target.value })} />
              </Field>
              <Field label="Website">
                <input className="input" value={company.website}
                  onChange={(e) => setCompany({ ...company, website: e.target.value })} />
              </Field>
              <Field label="NTN">
                <input className="input" value={company.ntn}
                  onChange={(e) => setCompany({ ...company, ntn: e.target.value })} />
              </Field>
              <Field label="STRN">
                <input className="input" value={company.strn}
                  onChange={(e) => setCompany({ ...company, strn: e.target.value })} />
              </Field>
              <Field label="Default Currency">
                <select className="input" value={company.default_currency}
                  onChange={(e) => setCompany({ ...company, default_currency: e.target.value })}>
                  {['USD', 'PKR', 'EUR', 'GBP', 'AED'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </Field>
              <Field label="Bank Name">
                <input className="input" value={company.bank_name}
                  onChange={(e) => setCompany({ ...company, bank_name: e.target.value })} />
              </Field>
              <Field label="Bank Account">
                <input className="input" value={company.bank_account}
                  onChange={(e) => setCompany({ ...company, bank_account: e.target.value })} />
              </Field>
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setStep(1)} className="btn-secondary flex-1">Back</button>
              <button onClick={handleSaveCompany} disabled={saving} className="btn-primary flex-1">
                {saving ? 'Saving…' : 'Finish Setup'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function StepPill({ active, done, label }: { active: boolean; done: boolean; label: string }) {
  return (
    <span className={`px-3 py-1 rounded-full font-medium ${
      active ? 'bg-brand-600 text-white' : done ? 'bg-brand-100 text-brand-700' : 'bg-gray-100 text-gray-500'
    }`}>{label}</span>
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
