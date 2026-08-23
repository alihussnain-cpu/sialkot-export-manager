import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard, Users, Truck, Package, ClipboardList, Factory, Boxes,
  Receipt, Wallet, Ship, FileText, FileCheck2, BarChart3, Settings, DatabaseBackup, LogOut,
} from 'lucide-react';
import type { UserRecord, CompanyRecord } from '../api';

const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/customers', label: 'Customers', icon: Users },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/orders', label: 'Orders', icon: ClipboardList },
  { to: '/production', label: 'Production', icon: Factory },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/expenses', label: 'Expenses', icon: Receipt },
  { to: '/payments', label: 'Payments', icon: Wallet },
  { to: '/shipments', label: 'Shipments', icon: Ship },
  { to: '/quotations', label: 'Quotations', icon: FileText },
  { to: '/invoices', label: 'Invoices', icon: FileCheck2 },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function MainLayout({
  company, user, onLogout, children,
}: {
  company: CompanyRecord;
  user: UserRecord;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  async function handleLogout() {
    try { await window.api.auth.logout(); } catch { /* best-effort */ }
    onLogout();
  }

  async function handleBackup() {
    const res = await window.api.backup.create();
    if (res.ok) alert(`Backup saved to:\n${res.path}`);
  }

  return (
    <div className="h-screen flex bg-gray-50 text-gray-800">
      <aside className="no-print w-60 bg-brand-900 text-brand-50 flex flex-col shrink-0">
        <div className="px-5 py-4 border-b border-brand-800">
          <div className="font-bold text-white leading-tight">Sialkot Export Manager</div>
          <div className="text-xs text-brand-300">{company.company_name}</div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-5 py-2.5 text-sm ${
                  isActive ? 'bg-brand-700 text-white' : 'text-brand-200 hover:bg-brand-800 hover:text-white'
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-brand-800 p-3 space-y-1">
          <button onClick={handleBackup} className="flex items-center gap-2 w-full px-2 py-2 text-sm text-brand-200 hover:text-white">
            <DatabaseBackup size={16} /> Backup Now
          </button>
          <button onClick={handleLogout} className="flex items-center gap-2 w-full px-2 py-2 text-sm text-brand-200 hover:text-white">
            <LogOut size={16} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-14 bg-white border-b flex items-center justify-between px-6 shrink-0">
          <input
            placeholder="Search customers, orders, invoices…"
            className="w-96 max-w-full border rounded-lg px-3 py-1.5 text-sm bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-300"
          />
          <div className="flex items-center gap-3 text-sm">
            <span className="text-gray-500">{company.company_name}</span>
            <span className="w-px h-5 bg-gray-200" />
            <span className="font-medium">{user.full_name}</span>
            <span className="text-xs uppercase bg-brand-50 text-brand-700 px-2 py-0.5 rounded-full">{user.role}</span>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
