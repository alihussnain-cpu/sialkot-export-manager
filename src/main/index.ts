import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import path from 'path';
import fs from 'fs';
import { getDb, getDbPath, closeDb } from '../database/db';
import { IPC } from '../shared/ipc-channels';
import * as Auth from './modules/auth';
import * as Company from './modules/company';
import * as Customers from './modules/customers';
import * as Suppliers from './modules/suppliers';
import * as Products from './modules/products';
import * as Orders from './modules/orders';
import * as DashboardModule from './modules/dashboard';
import * as Expenses from './modules/expenses';
import * as Payments from './modules/payments';
import * as ReceivablesPayables from './modules/receivables-payables';
import * as ExchangeRates from './modules/exchange-rates';
import * as Inventory from './modules/inventory';
import * as Production from './modules/production';
import * as Shipments from './modules/shipments';
import * as AuditLog from './modules/audit-log';
import * as Quotations from './modules/quotations';
import * as Proforma from './modules/proforma';
import * as CommercialInvoices from './modules/commercial-invoices';
import * as PackingLists from './modules/packing-lists';
import * as Reports from './modules/reports';
import * as License from './modules/license';
import { seedDemoData } from './modules/demo-data';

let mainWindow: BrowserWindow | null = null;
const isDev = !app.isPackaged;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Sialkot Export Manager',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }
}

app.whenReady().then(() => {
  // Initialize DB (also runs migrations) as early as possible so any
  // startup error surfaces before the window even opens.
  getDb();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  closeDb();
  if (process.platform !== 'darwin') app.quit();
});

function registerIpcHandlers() {
  // Wrap every handler so unexpected errors are logged to the Electron
  // console (for development) while the renderer still receives a clean,
  // human-readable error message rather than a raw stack trace.
  function handle(channel: string, fn: (event: Electron.IpcMainInvokeEvent, ...args: any[]) => any) {
    ipcMain.handle(channel, async (event, ...args) => {
      try {
        return await fn(event, ...args);
      } catch (err: any) {
        console.error(`[ipc:${channel}]`, err);
        throw new Error(err?.message || 'An unexpected error occurred.');
      }
    });
  }

  // --- Auth ---
  handle(IPC.AUTH_HAS_ANY_USER, () => Auth.hasAnyUser());
  // createUser is legitimately called with NO session during first-run
  // setup (there is no user yet to be logged in as). Found during the
  // Phase 8 final security audit: once that first user exists, this
  // handler had no check preventing it from being called AGAIN to
  // silently create an extra unauthorized account — fixed by requiring
  // an authenticated Admin session for every call after the first user.
  handle(IPC.AUTH_CREATE_USER, (_e, args) => {
    if (Auth.hasAnyUser()) {
      Auth.requireAdmin();
    }
    return Auth.createUser(args.username, args.fullName, args.password, args.role);
  });
  handle(IPC.AUTH_LOGIN, (_e, args) => {
    const user = Auth.login(args.username, args.password);
    Auth.setSession(user); // enables server-side role checks on subsequent IPC calls
    return user;
  });
  handle(IPC.AUTH_LOGOUT, () => { Auth.clearSession(); return { ok: true }; });
  handle(IPC.AUTH_LIST_USERS, () => Auth.listUsers());

  // --- Company ---
  handle(IPC.COMPANY_GET, () => Company.getCompany());
  handle(IPC.COMPANY_SAVE, (_e, data) => Company.saveCompany(data));

  // --- Customers ---
  handle(IPC.CUSTOMERS_LIST, (_e, params) => Customers.listCustomers(params));
  handle(IPC.CUSTOMERS_GET, (_e, id) => Customers.getCustomer(id));
  handle(IPC.CUSTOMERS_PROFILE, (_e, id) => Customers.getCustomerProfile(id));
  handle(IPC.CUSTOMERS_CREATE, (_e, data) => { Auth.requireAuthenticated(); return Customers.createCustomer(data); });
  handle(IPC.CUSTOMERS_UPDATE, (_e, id, data) => { Auth.requireAuthenticated(); return Customers.updateCustomer(id, data); });
  handle(IPC.CUSTOMERS_ARCHIVE, (_e, id, archived) => Customers.archiveCustomer(id, archived));

  // --- Suppliers ---
  handle(IPC.SUPPLIERS_LIST, (_e, params) => Suppliers.listSuppliers(params));
  handle(IPC.SUPPLIERS_GET, (_e, id) => Suppliers.getSupplier(id));
  handle(IPC.SUPPLIERS_PROFILE, (_e, id) => Suppliers.getSupplierProfile(id));
  handle(IPC.SUPPLIERS_CREATE, (_e, data) => { Auth.requireAuthenticated(); return Suppliers.createSupplier(data); });
  handle(IPC.SUPPLIERS_UPDATE, (_e, id, data) => { Auth.requireAuthenticated(); return Suppliers.updateSupplier(id, data); });
  handle(IPC.SUPPLIERS_ARCHIVE, (_e, id, archived) => Suppliers.archiveSupplier(id, archived));

  // --- Products ---
  handle(IPC.PRODUCTS_LIST, (_e, params) => Products.listProducts(params));
  handle(IPC.PRODUCTS_GET, (_e, id) => Products.getProduct(id));
  handle(IPC.PRODUCTS_CREATE, (_e, data) => { Auth.requireAuthenticated(); return Products.createProduct(data); });
  handle(IPC.PRODUCTS_UPDATE, (_e, id, data) => { Auth.requireAuthenticated(); return Products.updateProduct(id, data); });
  handle(IPC.PRODUCTS_ARCHIVE, (_e, id, archived) => Products.archiveProduct(id, archived));

  // --- Categories ---
  handle(IPC.CATEGORIES_LIST, (_e, includeArchived) => Products.listCategories(includeArchived));
  handle(IPC.CATEGORIES_CREATE, (_e, name) => { Auth.requireAuthenticated(); return Products.createCategory(name); });
  handle(IPC.CATEGORIES_UPDATE, (_e, id, name) => { Auth.requireAuthenticated(); return Products.updateCategory(id, name); });
  handle(IPC.CATEGORIES_ARCHIVE, (_e, id, archived) => Products.archiveCategory(id, archived));

  // --- Dashboard ---
  handle(IPC.DASHBOARD_SUMMARY, () => DashboardModule.getDashboardSummary());

  // --- Expenses ---
  // Viewing open to any signed-in role; create/edit/archive requires
  // Admin or Accountant (financial data — same rule as order costing).
  handle(IPC.EXPENSES_LIST, (_e, params) => Expenses.listExpenses(params));
  handle(IPC.EXPENSES_GET, (_e, id) => Expenses.getExpense(id));
  handle(IPC.EXPENSES_CREATE, (_e, data) => { Auth.requireFinanceEdit(); return Expenses.createExpense(data); });
  handle(IPC.EXPENSES_UPDATE, (_e, id, data) => { Auth.requireFinanceEdit(); return Expenses.updateExpense(id, data); });
  handle(IPC.EXPENSES_ARCHIVE, (_e, id, archived) => { Auth.requireFinanceEdit(); return Expenses.archiveExpense(id, archived); });
  handle(IPC.EXPENSE_CATEGORIES_LIST, (_e, includeArchived) => Expenses.listExpenseCategories(includeArchived));
  handle(IPC.EXPENSE_CATEGORIES_CREATE, (_e, name) => { Auth.requireFinanceEdit(); return Expenses.createExpenseCategory(name); });
  handle(IPC.EXPENSE_CATEGORIES_ARCHIVE, (_e, id, archived) => { Auth.requireFinanceEdit(); return Expenses.archiveExpenseCategory(id, archived); });

  // --- Payments ---
  handle(IPC.PAYMENTS_LIST, (_e, params) => Payments.listPayments(params));
  handle(IPC.PAYMENTS_GET, (_e, id) => Payments.getPayment(id));
  handle(IPC.PAYMENTS_CREATE, (_e, data) => { Auth.requireFinanceEdit(); return Payments.createPayment(data); });
  handle(IPC.PAYMENTS_UPDATE, (_e, id, data) => { Auth.requireFinanceEdit(); return Payments.updatePayment(id, data); });
  handle(IPC.PAYMENTS_DELETE, (_e, id) => { Auth.requireFinanceEdit(); return Payments.deletePayment(id); });
  handle(IPC.PAYMENTS_ADD_ALLOCATION, (_e, paymentId, alloc, allowOverpayment) => {
    Auth.requireFinanceEdit();
    return Payments.addAllocation(paymentId, alloc, allowOverpayment);
  });
  handle(IPC.PAYMENTS_REMOVE_ALLOCATION, (_e, allocationId) => { Auth.requireFinanceEdit(); return Payments.removeAllocation(allocationId); });

  // --- Receivables / Payables ---
  handle(IPC.RECEIVABLES_LIST, (_e, params) => ReceivablesPayables.getReceivables(params));
  handle(IPC.PAYABLES_LIST, (_e, params) => ReceivablesPayables.getPayables(params));

  // --- Exchange Rates ---
  handle(IPC.EXCHANGE_RATES_LIST, (_e, currency) => ExchangeRates.listExchangeRates(currency));
  handle(IPC.EXCHANGE_RATES_ADD, (_e, data) => { Auth.requireFinanceEdit(); return ExchangeRates.addExchangeRate(data); });
  handle(IPC.EXCHANGE_RATES_LATEST, (_e, currency) => ExchangeRates.getLatestRate(currency));

  // --- Inventory ---
  // Recording movements is open to any signed-in role (physical stock, not
  // money — see Auth.requireInventoryEdit for the reasoning).
  handle(IPC.INVENTORY_RECORD_MOVEMENT, (_e, data) => {
    Auth.requireInventoryEdit();
    const result = Inventory.recordMovement(data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Inventory Movement', 'inventory_movement', (result as any).id, `${data.movement_type} qty=${data.quantity}`);
    return result;
  });
  handle(IPC.INVENTORY_LIST_MOVEMENTS, (_e, params) => Inventory.listMovements(params));
  handle(IPC.INVENTORY_PRODUCT_HISTORY, (_e, productId) => Inventory.getProductMovementHistory(productId));
  handle(IPC.INVENTORY_SUMMARY, () => Inventory.getInventorySummary());
  handle(IPC.INVENTORY_SET_ALLOW_NEGATIVE, (_e, allow) => { Auth.requireFinanceEdit(); return Inventory.setAllowNegativeInventory(allow); });
  handle(IPC.INVENTORY_GET_ALLOW_NEGATIVE, () => ({ allow_negative_inventory: Inventory.getAllowNegativeInventory() }));
  handle(IPC.INVENTORY_DISCREPANCIES, () => Inventory.getInventoryDiscrepancies());
  handle(IPC.INVENTORY_RECONCILE, (_e, productId) => { Auth.requireFinanceEdit(); return Inventory.reconcileProductStock(productId); });

  // --- Production ---
  // Viewing open to any signed-in role; creating/editing requires Admin or Staff.
  handle(IPC.PRODUCTION_LIST, (_e, params) => Production.listProductionOrders(params));
  handle(IPC.PRODUCTION_GET, (_e, id) => Production.getProductionOrder(id));
  handle(IPC.PRODUCTION_CREATE, (_e, data) => {
    Auth.requireProductionEdit();
    const result = Production.createProductionOrder(data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Production Created', 'production_order', result.id, result.production_number);
    return result;
  });
  handle(IPC.PRODUCTION_UPDATE, (_e, id, data) => {
    Auth.requireProductionEdit();
    const result = Production.updateProductionOrder(id, data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Production Updated', 'production_order', id, JSON.stringify(Object.keys(data)));
    return result;
  });
  handle(IPC.PRODUCTION_STAGE_UPDATE, (_e, stageProgressId, data) => {
    Auth.requireProductionEdit();
    const result = Production.updateStageProgress(stageProgressId, data);
    const action = data.status === 'in_progress' ? 'Stage Started' : data.status === 'completed' ? 'Stage Completed' : 'Stage Updated';
    AuditLog.logAction(Auth.getSession()?.id ?? null, action, 'production_stage_progress', stageProgressId);
    return result;
  });
  handle(IPC.PRODUCTION_RECORD_COMPLETION, (_e, productionItemId, data) => {
    Auth.requireProductionEdit();
    const session = Auth.getSession();
    const result = Production.recordProductionCompletion(productionItemId, { ...data, created_by: session?.id ?? null });
    const action = data.rejected_quantity > 0 && data.completed_quantity <= 0 ? 'Production Rejection' : 'Production Completion';
    AuditLog.logAction(session?.id ?? null, action, 'production_item', productionItemId, `completed=${data.completed_quantity ?? 0} rejected=${data.rejected_quantity ?? 0}`);
    return result;
  });
  handle(IPC.PRODUCTION_COMPLETIONS_LIST, (_e, productionItemId) => Production.listProductionCompletions(productionItemId));
  handle(IPC.PRODUCTION_ORDER_SUMMARY, (_e, orderId) => Production.getOrderProductionSummary(orderId));
  handle(IPC.PRODUCTION_STAGES_LIST, (_e, includeInactive) => Production.listProductionStages(includeInactive));
  handle(IPC.PRODUCTION_STAGES_CREATE, (_e, name) => { Auth.requireProductionEdit(); return Production.createProductionStage(name); });
  handle(IPC.PRODUCTION_STAGES_UPDATE, (_e, id, data) => { Auth.requireProductionEdit(); return Production.updateProductionStage(id, data); });
  handle(IPC.PRODUCTION_STAGES_REORDER, (_e, orderedIds) => { Auth.requireProductionEdit(); return Production.reorderProductionStages(orderedIds); });
  handle(IPC.ORDERS_PRODUCTION_SHIPMENT_STAGE, (_e, orderId) => Orders.getOrderProductionShipmentStage(orderId));

  // --- Shipments ---
  handle(IPC.SHIPMENTS_LIST, (_e, params) => Shipments.listShipments(params));
  handle(IPC.SHIPMENTS_GET, (_e, id) => Shipments.getShipment(id));
  handle(IPC.SHIPMENTS_CREATE, (_e, data) => {
    Auth.requireShipmentEdit();
    const result = Shipments.createShipment(data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Shipment Created', 'shipment', result.id, result.shipment_number);
    return result;
  });
  handle(IPC.SHIPMENTS_UPDATE, (_e, id, data) => {
    Auth.requireShipmentEdit();
    const result = Shipments.updateShipment(id, data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Shipment Updated', 'shipment', id);
    return result;
  });
  handle(IPC.SHIPMENTS_UPDATE_STATUS, (_e, id, status, notes) => {
    Auth.requireShipmentEdit();
    const session = Auth.getSession();
    const result = Shipments.updateShipmentStatus(id, status, session?.id ?? null, notes);
    const action = status === 'cancelled' ? 'Shipment Cancelled' : status === 'in_transit' ? 'Shipment Dispatched' : 'Shipment Updated';
    AuditLog.logAction(session?.id ?? null, action, 'shipment', id, `status=${status}`);
    return result;
  });
  handle(IPC.SHIPMENTS_RECORD_RETURN, (_e, id, notes) => {
    Auth.requireShipmentEdit();
    const session = Auth.getSession();
    const result = Shipments.recordShipmentReturn(id, session?.id ?? null, notes);
    AuditLog.logAction(session?.id ?? null, 'Shipment Return Recorded', 'shipment', id);
    return result;
  });
  handle(IPC.SHIPMENTS_ORDER_SUMMARY, (_e, orderId) => Shipments.getOrderShipmentSummary(orderId));
  handle(IPC.SHIPMENTS_CUSTOMER_HISTORY, (_e, customerId) => Shipments.getCustomerShipments(customerId));

  // --- Quotations ---
  handle(IPC.QUOTATIONS_LIST, (_e, params) => Quotations.listQuotations(params));
  handle(IPC.QUOTATIONS_GET, (_e, id) => Quotations.getQuotation(id));
  handle(IPC.QUOTATIONS_CREATE, (_e, data) => {
    Auth.requireDocumentEdit();
    const result = Quotations.createQuotation(data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Quotation Created', 'quotation', result.id, result.quotation_number);
    return result;
  });
  handle(IPC.QUOTATIONS_UPDATE, (_e, id, data) => {
    Auth.requireDocumentEdit();
    const result = Quotations.updateQuotation(id, data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Quotation Updated', 'quotation', id);
    return result;
  });
  handle(IPC.QUOTATIONS_UPDATE_STATUS, (_e, id, status) => {
    Auth.requireDocumentEdit();
    const result = Quotations.updateQuotationStatus(id, status);
    const action = status === 'sent' ? 'Quotation Sent' : status === 'accepted' ? 'Quotation Accepted' : 'Quotation Status Updated';
    AuditLog.logAction(Auth.getSession()?.id ?? null, action, 'quotation', id, `status=${status}`);
    return result;
  });
  handle(IPC.QUOTATIONS_DELETE, (_e, id) => { Auth.requireDocumentEdit(); return Quotations.deleteQuotation(id); });
  handle(IPC.QUOTATIONS_CONVERT, (_e, id) => {
    Auth.requireDocumentEdit();
    const result = Quotations.convertQuotationToOrder(id);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Quotation Converted', 'quotation', id, `-> ${result.order_number}`);
    return result;
  });

  // --- Proforma Invoices ---
  handle(IPC.PROFORMA_LIST, (_e, params) => Proforma.listProformas(params));
  handle(IPC.PROFORMA_GET, (_e, id) => Proforma.getProforma(id));
  handle(IPC.PROFORMA_CREATE, (_e, data) => {
    Auth.requireDocumentEdit();
    const result = Proforma.createProforma(data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Proforma Created', 'proforma_invoice', result.id, result.proforma_number);
    return result;
  });
  handle(IPC.PROFORMA_UPDATE_STATUS, (_e, id, status) => {
    Auth.requireDocumentEdit();
    const result = Proforma.updateProformaStatus(id, status);
    const action = status === 'issued' ? 'Proforma Issued' : status === 'cancelled' ? 'Proforma Cancelled' : 'Proforma Status Updated';
    AuditLog.logAction(Auth.getSession()?.id ?? null, action, 'proforma_invoice', id, `status=${status}`);
    return result;
  });
  handle(IPC.PROFORMA_DELETE, (_e, id) => { Auth.requireDocumentEdit(); return Proforma.deleteProforma(id); });

  // --- Commercial Invoices ---
  handle(IPC.CI_LIST, (_e, params) => CommercialInvoices.listCommercialInvoices(params));
  handle(IPC.CI_GET, (_e, id) => CommercialInvoices.getCommercialInvoice(id));
  handle(IPC.CI_CREATE, (_e, data) => {
    Auth.requireDocumentEdit();
    const result = CommercialInvoices.createCommercialInvoice(data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Commercial Invoice Created', 'commercial_invoice', result.id, result.invoice_number);
    return result;
  });
  handle(IPC.CI_UPDATE_STATUS, (_e, id, status) => {
    Auth.requireDocumentEdit();
    const result = CommercialInvoices.updateCommercialInvoiceStatus(id, status);
    const action = status === 'issued' ? 'Commercial Invoice Issued' : status === 'cancelled' ? 'Commercial Invoice Cancelled' : 'Commercial Invoice Updated';
    AuditLog.logAction(Auth.getSession()?.id ?? null, action, 'commercial_invoice', id, `status=${status}`);
    return result;
  });
  handle(IPC.CI_DELETE, (_e, id) => { Auth.requireDocumentEdit(); return CommercialInvoices.deleteCommercialInvoice(id); });

  // --- Packing Lists ---
  handle(IPC.PL_LIST, (_e, params) => PackingLists.listPackingLists(params));
  handle(IPC.PL_GET, (_e, id) => PackingLists.getPackingList(id));
  handle(IPC.PL_CREATE, (_e, data) => {
    Auth.requireDocumentEdit();
    const result = PackingLists.createPackingList(data);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Packing List Created', 'packing_list', result.id, result.packing_list_number);
    return result;
  });
  handle(IPC.PL_UPDATE_STATUS, (_e, id, status) => {
    Auth.requireDocumentEdit();
    const result = PackingLists.updatePackingListStatus(id, status);
    const action = status === 'issued' ? 'Packing List Issued' : 'Packing List Updated';
    AuditLog.logAction(Auth.getSession()?.id ?? null, action, 'packing_list', id, `status=${status}`);
    return result;
  });
  handle(IPC.PL_DELETE, (_e, id) => { Auth.requireDocumentEdit(); return PackingLists.deletePackingList(id); });

  // --- Reports (Phase 7) ---
  // Dashboard + operational reports: open to any signed-in role.
  handle(IPC.REPORTS_DASHBOARD, (_e, params) => { Auth.requireReportView(); return Reports.getDashboardMetrics(params); });
  handle(IPC.REPORTS_ORDERS, (_e, params) => { Auth.requireReportView(); return Reports.getOrdersReport(params); });
  handle(IPC.REPORTS_PRODUCTION, (_e, params) => { Auth.requireReportView(); return Reports.getProductionReport(params); });
  handle(IPC.REPORTS_INVENTORY_VALUE, () => { Auth.requireReportView(); return Reports.getInventoryValueReport(); });
  handle(IPC.REPORTS_INVENTORY_MOVEMENTS, (_e, params) => { Auth.requireReportView(); return Reports.getInventoryMovementReport(params); });
  handle(IPC.REPORTS_SHIPMENTS, (_e, params) => { Auth.requireReportView(); return Reports.getShipmentReport(params); });
  handle(IPC.REPORTS_COUNTRY, (_e, params) => { Auth.requireReportView(); return Reports.getCountryReport(params); });

  // Financial reports: Admin/Accountant only.
  handle(IPC.REPORTS_SALES, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getSalesReport(params); });
  handle(IPC.REPORTS_CUSTOMER_SALES, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getCustomerSalesReport(params); });
  handle(IPC.REPORTS_PRODUCT_SALES, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getProductSalesReport(params); });
  handle(IPC.REPORTS_PAYMENTS, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getPaymentsReport(params); });
  handle(IPC.REPORTS_EXPENSES, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getExpenseReport(params); });
  handle(IPC.REPORTS_PROFIT, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getProfitReport(params); });
  handle(IPC.REPORTS_MONTHLY_PERFORMANCE, (_e, year) => { Auth.requireFinancialReportView(); return Reports.getMonthlyPerformance(year); });
  handle(IPC.REPORTS_TOP_CUSTOMERS, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getTopCustomers(params); });
  handle(IPC.REPORTS_TOP_PRODUCTS, (_e, params) => { Auth.requireFinancialReportView(); return Reports.getTopProducts(params); });

  // Report exports are logged (spec section 29); ordinary viewing is not.
  handle(IPC.REPORTS_LOG_EXPORT, (_e, reportType, format) => {
    Auth.requireReportExport();
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'Report Exported', 'report', null, `${reportType} (${format})`);
    return { ok: true };
  });

  // --- Licensing (Phase 8, security-hardened with Ed25519 signing) ---
  // Status/activation/installation-id are intentionally UNGATED — they run
  // before any user session exists (first-run activation screen, and the
  // boot-time license check on every launch). Admin actions over the
  // local license registry require an authenticated Admin session.
  // NOTE: there is no LICENSE_CREATE handler — the customer application
  // cannot mint new valid signed licenses (it holds only the public
  // verification key). New licenses are generated exclusively by the
  // vendor's separate scripts/generate-license.js tool.
  handle(IPC.LICENSE_GET_STATUS, () => License.getActiveLicenseStatus());
  handle(IPC.LICENSE_GET_INSTALLATION_ID, () => License.getInstallationId());
  handle(IPC.LICENSE_ACTIVATE, (_e, key) => {
    const result = License.activateLicense(key);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'License Activated', 'license', result.license?.id ?? null, result.license?.company_name);
    return result;
  });
  handle(IPC.LICENSE_DEACTIVATE_INSTALLATION, () => { Auth.requireAdmin(); return License.deactivateInstallation(); });
  handle(IPC.LICENSE_LIST, (_e, params) => { Auth.requireAdmin(); return License.listLicenses(params); });
  handle(IPC.LICENSE_GET, (_e, id) => { Auth.requireAdmin(); return License.getLicense(id); });
  handle(IPC.LICENSE_UPDATE, (_e, id, patch) => { Auth.requireAdmin(); return License.updateLicense(id, patch); });
  handle(IPC.LICENSE_UPDATE_STATUS, (_e, id, status) => {
    Auth.requireAdmin();
    const result = License.updateLicenseStatus(id, status);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'License Status Changed', 'license', id, `status=${status}`);
    return result;
  });
  handle(IPC.LICENSE_DELETE, (_e, id) => {
    Auth.requireAdmin();
    const result = License.deleteLicense(id);
    AuditLog.logAction(Auth.getSession()?.id ?? null, 'License Deleted', 'license', id);
    return result;
  });
  handle(IPC.LICENSE_EXPORT, () => { Auth.requireAdmin(); return License.exportLicenses(); });

  // --- Orders ---
  // Viewing is open to any signed-in role; creating/editing operational
  // fields requires Admin or Staff (Auth.requireOrderEdit throws otherwise).
  handle(IPC.ORDERS_LIST, (_e, params) => Orders.listOrders(params));
  handle(IPC.ORDERS_GET, (_e, id) => Orders.getOrder(id));
  handle(IPC.ORDERS_CREATE, (_e, data) => { Auth.requireOrderEdit(); return Orders.createOrder(data); });
  handle(IPC.ORDERS_UPDATE, (_e, id, data) => { Auth.requireOrderEdit(); return Orders.updateOrder(id, data); });
  handle(IPC.ORDERS_UPDATE_STATUS, (_e, id, status) => { Auth.requireOrderEdit(); return Orders.updateOrderStatus(id, status); });

  // --- Order Costing ---
  // Viewing is open to any signed-in role; adding/editing/deleting cost
  // entries (financial data) requires Admin or Accountant.
  handle(IPC.ORDER_COSTS_LIST, (_e, orderId) => Orders.listOrderCosts(orderId));
  handle(IPC.ORDER_COSTS_ADD, (_e, orderId, data) => { Auth.requireCostingEdit(); return Orders.addOrderCost(orderId, data); });
  handle(IPC.ORDER_COSTS_UPDATE, (_e, costId, data) => { Auth.requireCostingEdit(); return Orders.updateOrderCost(costId, data); });
  handle(IPC.ORDER_COSTS_DELETE, (_e, costId) => { Auth.requireCostingEdit(); return Orders.deleteOrderCost(costId); });
  handle(IPC.ORDER_COSTING_SUMMARY, (_e, orderId) => Orders.getOrderCostingSummary(orderId));
  handle(IPC.ORDER_PAYMENTS_LIST, (_e, orderId) => Orders.getOrderPayments(orderId));
  handle(IPC.ORDERS_DOCUMENTS, (_e, orderId) => Orders.getOrderDocuments(orderId));

  // --- Demo data ---
  handle(IPC.DEMO_SEED, () => { Auth.requireAuthenticated(); return seedDemoData(); });

  // --- Backup / Restore ---
  handle(IPC.BACKUP_CREATE, async () => {
    Auth.requireAuthenticated();
    if (!mainWindow) return { ok: false };
    const dbPath = getDbPath();
    const defaultName = `sialkot-export-manager-backup-${new Date().toISOString().slice(0, 10)}.db`;
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Database Backup',
      defaultPath: defaultName,
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (canceled || !filePath) return { ok: false };

    // Checkpoint WAL so the backup file contains everything committed so far.
    getDb().pragma('wal_checkpoint(FULL)');
    fs.copyFileSync(dbPath, filePath);
    return { ok: true, path: filePath };
  });

  // Restoring overwrites the ENTIRE database — Admin-only, matching the
  // sensitivity of the action. Found unguarded during the Phase 8 final
  // security audit (the native OS confirmation dialogs below are a good
  // user-facing safety net, but are not a substitute for a backend
  // permission check, per this project's consistent rule throughout).
  ipcMain.handle(IPC.BACKUP_RESTORE, async () => {
    Auth.requireAdmin();
    if (!mainWindow) return { ok: false };
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: 'Restore Database From Backup',
      properties: ['openFile'],
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    });
    if (canceled || filePaths.length === 0) return { ok: false };

    const confirmed = await dialog.showMessageBox(mainWindow, {
      type: 'warning',
      buttons: ['Cancel', 'Restore and Overwrite Current Data'],
      defaultId: 0,
      cancelId: 0,
      title: 'Confirm Restore',
      message: 'This will replace ALL current data with the selected backup. This cannot be undone. Continue?',
    });
    if (confirmed.response !== 1) return { ok: false };

    closeDb();
    const dbPath = getDbPath();
    // Keep a safety copy of the pre-restore state in case the chosen file is bad.
    const safetyPath = dbPath + `.pre-restore-${Date.now()}.bak`;
    if (fs.existsSync(dbPath)) fs.copyFileSync(dbPath, safetyPath);
    fs.copyFileSync(filePaths[0], dbPath);
    getDb(); // reopen + re-run any pending migrations against the restored file
    return { ok: true };
  });
}
