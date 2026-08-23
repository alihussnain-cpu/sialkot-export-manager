// Central list of IPC channel names. Add one line here per new module
// so main/preload/renderer never get out of sync on channel strings.
export const IPC = {
  // Auth
  AUTH_LOGIN: 'auth:login',
  AUTH_LOGOUT: 'auth:logout',
  AUTH_CREATE_USER: 'auth:createUser',
  AUTH_LIST_USERS: 'auth:listUsers',
  AUTH_HAS_ANY_USER: 'auth:hasAnyUser',

  // Company setup
  COMPANY_GET: 'company:get',
  COMPANY_SAVE: 'company:save',

  // Customers
  CUSTOMERS_LIST: 'customers:list',
  CUSTOMERS_GET: 'customers:get',
  CUSTOMERS_CREATE: 'customers:create',
  CUSTOMERS_UPDATE: 'customers:update',
  CUSTOMERS_ARCHIVE: 'customers:archive',
  CUSTOMERS_PROFILE: 'customers:profile',

  // Suppliers
  SUPPLIERS_LIST: 'suppliers:list',
  SUPPLIERS_GET: 'suppliers:get',
  SUPPLIERS_CREATE: 'suppliers:create',
  SUPPLIERS_UPDATE: 'suppliers:update',
  SUPPLIERS_ARCHIVE: 'suppliers:archive',
  SUPPLIERS_PROFILE: 'suppliers:profile',

  // Products
  PRODUCTS_LIST: 'products:list',
  PRODUCTS_GET: 'products:get',
  PRODUCTS_CREATE: 'products:create',
  PRODUCTS_UPDATE: 'products:update',
  PRODUCTS_ARCHIVE: 'products:archive',

  // Product categories
  CATEGORIES_LIST: 'categories:list',
  CATEGORIES_CREATE: 'categories:create',
  CATEGORIES_UPDATE: 'categories:update',
  CATEGORIES_ARCHIVE: 'categories:archive',

  // Orders
  ORDERS_LIST: 'orders:list',
  ORDERS_GET: 'orders:get',
  ORDERS_CREATE: 'orders:create',
  ORDERS_UPDATE: 'orders:update',
  ORDERS_UPDATE_STATUS: 'orders:updateStatus',

  // Order costing
  ORDER_COSTS_LIST: 'orderCosts:list',
  ORDER_COSTS_ADD: 'orderCosts:add',
  ORDER_COSTS_UPDATE: 'orderCosts:update',
  ORDER_COSTS_DELETE: 'orderCosts:delete',
  ORDER_COSTING_SUMMARY: 'orderCosts:summary',
  ORDER_PAYMENTS_LIST: 'orders:payments',
  ORDERS_PRODUCTION_SHIPMENT_STAGE: 'orders:productionShipmentStage',
  ORDERS_DOCUMENTS: 'orders:documents',

  // Dashboard
  DASHBOARD_SUMMARY: 'dashboard:summary',

  // Expenses
  EXPENSES_LIST: 'expenses:list',
  EXPENSES_GET: 'expenses:get',
  EXPENSES_CREATE: 'expenses:create',
  EXPENSES_UPDATE: 'expenses:update',
  EXPENSES_ARCHIVE: 'expenses:archive',
  EXPENSE_CATEGORIES_LIST: 'expenseCategories:list',
  EXPENSE_CATEGORIES_CREATE: 'expenseCategories:create',
  EXPENSE_CATEGORIES_ARCHIVE: 'expenseCategories:archive',

  // Payments
  PAYMENTS_LIST: 'payments:list',
  PAYMENTS_GET: 'payments:get',
  PAYMENTS_CREATE: 'payments:create',
  PAYMENTS_UPDATE: 'payments:update',
  PAYMENTS_DELETE: 'payments:delete',
  PAYMENTS_ADD_ALLOCATION: 'payments:addAllocation',
  PAYMENTS_REMOVE_ALLOCATION: 'payments:removeAllocation',

  // Receivables / Payables
  RECEIVABLES_LIST: 'finance:receivables',
  PAYABLES_LIST: 'finance:payables',

  // Exchange rates
  EXCHANGE_RATES_LIST: 'exchangeRates:list',
  EXCHANGE_RATES_ADD: 'exchangeRates:add',
  EXCHANGE_RATES_LATEST: 'exchangeRates:latest',

  // Inventory
  INVENTORY_RECORD_MOVEMENT: 'inventory:recordMovement',
  INVENTORY_LIST_MOVEMENTS: 'inventory:listMovements',
  INVENTORY_PRODUCT_HISTORY: 'inventory:productHistory',
  INVENTORY_SUMMARY: 'inventory:summary',
  INVENTORY_SET_ALLOW_NEGATIVE: 'inventory:setAllowNegative',
  INVENTORY_GET_ALLOW_NEGATIVE: 'inventory:getAllowNegative',
  INVENTORY_DISCREPANCIES: 'inventory:discrepancies',
  INVENTORY_RECONCILE: 'inventory:reconcile',

  // Production
  PRODUCTION_LIST: 'production:list',
  PRODUCTION_GET: 'production:get',
  PRODUCTION_CREATE: 'production:create',
  PRODUCTION_UPDATE: 'production:update',
  PRODUCTION_STAGE_UPDATE: 'production:stageUpdate',
  PRODUCTION_RECORD_COMPLETION: 'production:recordCompletion',
  PRODUCTION_COMPLETIONS_LIST: 'production:completionsList',
  PRODUCTION_ORDER_SUMMARY: 'production:orderSummary',
  PRODUCTION_STAGES_LIST: 'production:stagesList',
  PRODUCTION_STAGES_CREATE: 'production:stagesCreate',
  PRODUCTION_STAGES_UPDATE: 'production:stagesUpdate',
  PRODUCTION_STAGES_REORDER: 'production:stagesReorder',

  // Shipments
  SHIPMENTS_LIST: 'shipments:list',
  SHIPMENTS_GET: 'shipments:get',
  SHIPMENTS_CREATE: 'shipments:create',
  SHIPMENTS_UPDATE: 'shipments:update',
  SHIPMENTS_UPDATE_STATUS: 'shipments:updateStatus',
  SHIPMENTS_RECORD_RETURN: 'shipments:recordReturn',
  SHIPMENTS_ORDER_SUMMARY: 'shipments:orderSummary',
  SHIPMENTS_CUSTOMER_HISTORY: 'shipments:customerHistory',

  // Quotations
  QUOTATIONS_LIST: 'quotations:list',
  QUOTATIONS_GET: 'quotations:get',
  QUOTATIONS_CREATE: 'quotations:create',
  QUOTATIONS_UPDATE: 'quotations:update',
  QUOTATIONS_UPDATE_STATUS: 'quotations:updateStatus',
  QUOTATIONS_DELETE: 'quotations:delete',
  QUOTATIONS_CONVERT: 'quotations:convertToOrder',

  // Proforma Invoices
  PROFORMA_LIST: 'proforma:list',
  PROFORMA_GET: 'proforma:get',
  PROFORMA_CREATE: 'proforma:create',
  PROFORMA_UPDATE_STATUS: 'proforma:updateStatus',
  PROFORMA_DELETE: 'proforma:delete',

  // Commercial Invoices
  CI_LIST: 'commercialInvoices:list',
  CI_GET: 'commercialInvoices:get',
  CI_CREATE: 'commercialInvoices:create',
  CI_UPDATE_STATUS: 'commercialInvoices:updateStatus',
  CI_DELETE: 'commercialInvoices:delete',

  // Packing Lists
  PL_LIST: 'packingLists:list',
  PL_GET: 'packingLists:get',
  PL_CREATE: 'packingLists:create',
  PL_UPDATE_STATUS: 'packingLists:updateStatus',
  PL_DELETE: 'packingLists:delete',

  // Reports (Phase 7)
  REPORTS_DASHBOARD: 'reports:dashboard',
  REPORTS_SALES: 'reports:sales',
  REPORTS_CUSTOMER_SALES: 'reports:customerSales',
  REPORTS_PRODUCT_SALES: 'reports:productSales',
  REPORTS_COUNTRY: 'reports:country',
  REPORTS_ORDERS: 'reports:orders',
  REPORTS_PRODUCTION: 'reports:production',
  REPORTS_INVENTORY_VALUE: 'reports:inventoryValue',
  REPORTS_INVENTORY_MOVEMENTS: 'reports:inventoryMovements',
  REPORTS_SHIPMENTS: 'reports:shipments',
  REPORTS_PAYMENTS: 'reports:payments',
  REPORTS_EXPENSES: 'reports:expenses',
  REPORTS_PROFIT: 'reports:profit',
  REPORTS_MONTHLY_PERFORMANCE: 'reports:monthlyPerformance',
  REPORTS_TOP_CUSTOMERS: 'reports:topCustomers',
  REPORTS_TOP_PRODUCTS: 'reports:topProducts',
  REPORTS_LOG_EXPORT: 'reports:logExport',

  // Licensing (Phase 8)
  LICENSE_GET_STATUS: 'license:getStatus',
  LICENSE_ACTIVATE: 'license:activate',
  LICENSE_DEACTIVATE_INSTALLATION: 'license:deactivateInstallation',
  LICENSE_GET_INSTALLATION_ID: 'license:getInstallationId',
  LICENSE_LIST: 'license:list',
  LICENSE_GET: 'license:get',
  LICENSE_UPDATE: 'license:update',
  LICENSE_UPDATE_STATUS: 'license:updateStatus',
  LICENSE_DELETE: 'license:delete',
  LICENSE_EXPORT: 'license:export',

  // Demo data
  DEMO_SEED: 'demo:seed',


  // Backup
  BACKUP_CREATE: 'backup:create',
  BACKUP_RESTORE: 'backup:restore',
} as const;
