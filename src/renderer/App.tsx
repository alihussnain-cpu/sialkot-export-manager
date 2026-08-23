import { useEffect, useState } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import FirstRunSetup from './pages/FirstRunSetup';
import LicenseActivation from './pages/LicenseActivation';
import LicenseBlocked from './pages/LicenseBlocked';
import Login from './pages/Login';
import MainLayout from './layout/MainLayout';
import Dashboard from './pages/Dashboard';
import ComingSoon from './pages/ComingSoon';
import CustomersList from './pages/Customers/CustomersList';
import SuppliersList from './pages/Suppliers/SuppliersList';
import ProductsList from './pages/Products/ProductsList';
import OrdersList from './pages/Orders/OrdersList';
import ExpensesList from './pages/Expenses/ExpensesList';
import PaymentsList from './pages/Payments/PaymentsList';
import InventoryList from './pages/Inventory/InventoryList';
import SettingsPage from './pages/Settings/SettingsPage';
import ProductionList from './pages/Production/ProductionList';
import ShipmentsList from './pages/Shipments/ShipmentsList';
import QuotationsList from './pages/Quotations/QuotationsList';
import DocumentsPage from './pages/Documents/DocumentsPage';
import ReportsPage from './pages/Reports/ReportsPage';
import type { UserRecord, CompanyRecord, LicenseStatus } from './api';

type BootState = 'loading' | 'needs-activation' | 'license-blocked' | 'needs-setup' | 'needs-login' | 'ready';

export default function App() {
  const [boot, setBoot] = useState<BootState>('loading');
  const [company, setCompany] = useState<CompanyRecord | undefined>();
  const [user, setUser] = useState<UserRecord | undefined>();
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | undefined>();

  async function refreshBoot() {
    // Licensing is checked FIRST, before anything else — it gates the
    // whole application, entirely offline (no network call), so a
    // temporary internet outage never affects a legitimate customer.
    const license = await window.api.license.getStatus();
    setLicenseStatus(license);
    if (!license.activated) {
      setBoot('needs-activation');
      return;
    }
    if (!license.is_usable) {
      setBoot('license-blocked');
      return;
    }

    const hasUser = await window.api.auth.hasAnyUser();
    const companyRecord = await window.api.company.get();
    setCompany(companyRecord);
    if (!hasUser || !companyRecord?.setup_completed) {
      setBoot('needs-setup');
    } else if (!user) {
      setBoot('needs-login');
    } else {
      setBoot('ready');
    }
  }

  useEffect(() => {
    refreshBoot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (boot === 'loading') {
    return <div className="h-screen flex items-center justify-center text-gray-500">Loading…</div>;
  }

  if (boot === 'needs-activation') {
    return <LicenseActivation onActivated={() => refreshBoot()} />;
  }

  if (boot === 'license-blocked' && licenseStatus) {
    return <LicenseBlocked status={licenseStatus} onRecheck={() => refreshBoot()} />;
  }

  if (boot === 'needs-setup') {
    return <FirstRunSetup onDone={() => refreshBoot()} />;
  }

  if (boot === 'needs-login') {
    return <Login onLogin={(u) => setUser(u)} />;
  }

  return (
    <MainLayout company={company!} user={user!} onLogout={() => setUser(undefined)}>
      <Routes>
        <Route path="/" element={<Dashboard company={company!} />} />
        <Route path="/customers" element={<CustomersList />} />
        <Route path="/suppliers" element={<SuppliersList />} />
        <Route path="/products" element={<ProductsList />} />
        <Route path="/orders" element={<OrdersList />} />
        <Route path="/production" element={<ProductionList />} />
        <Route path="/inventory" element={<InventoryList />} />
        <Route path="/expenses" element={<ExpensesList />} />
        <Route path="/payments" element={<PaymentsList />} />
        <Route path="/shipments" element={<ShipmentsList />} />
        <Route path="/quotations" element={<QuotationsList />} />
        <Route path="/invoices" element={<DocumentsPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/settings" element={<SettingsPage currentUser={user!} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </MainLayout>
  );
}
