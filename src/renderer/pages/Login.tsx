import { useState } from 'react';
import type { UserRecord } from '../api';

export default function Login({ onLogin }: { onLogin: (u: UserRecord) => void }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const user = await window.api.auth.login(username, password);
      onLogin(user);
    } catch (e: any) {
      setError(e.message || 'Login failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-900 to-brand-700 flex items-center justify-center p-6">
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-8 space-y-4">
        <div>
          <h1 className="text-xl font-bold text-brand-900">Sialkot Export Manager</h1>
          <p className="text-gray-500 text-sm">Sign in to continue</p>
        </div>
        {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>}
        <label className="block">
          <span className="block text-xs font-medium text-gray-600 mb-1">Username</span>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        </label>
        <label className="block">
          <span className="block text-xs font-medium text-gray-600 mb-1">Password</span>
          <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button disabled={busy} className="btn-primary w-full">{busy ? 'Signing in…' : 'Sign In'}</button>
      </form>
    </div>
  );
}
