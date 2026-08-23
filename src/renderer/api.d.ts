export interface UserRecord {
  id: number;
  username: string;
  full_name: string;
  role: 'admin' | 'accountant' | 'staff';
  is_active: number;
}

export interface CompanyRecord {
  id: 1;
  company_name: string;
  owner_name: string | null;
  address: string | null;
  city: string;
  country: string;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  ntn: string | null;
  strn: string | null;
  bank_name: string | null;
  bank_account: string | null;
  swift_code: string | null;
  account_title: string | null;
  default_currency: string;
  logo_path: string | null;
  setup_completed: number;
}

export interface CustomerRecord {
  id: number;
  customer_code: string;
  company_name: string;
  contact_person: string | null;
  country: string;
  city: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  currency: string;
  payment_terms: string | null;
  credit_limit_cents: number;
  notes: string | null;
  is_archived: number;
  created_at: string;
  outstanding_cents?: number;
  total_orders?: number;
}

export interface SupplierRecord {
  id: number;
  supplier_code: string;
  company_name: string;
  contact_person: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  country: string | null;
  material_type: string | null;
  payment_terms: string | null;
  currency: string;
  notes: string | null;
  is_archived: number;
  created_at: string;
  outstanding_cents?: number;
}

export interface ProductCategoryRecord {
  id: number;
  name: string;
  is_archived: number;
}

export interface ProductRecord {
  id: number;
  sku: string;
  product_name: string;
  category_id: number | null;
  category_name?: string | null;
  description: string | null;
  unit: string;
  selling_price_cents: number;
  cost_price_cents: number;
  currency: string;
  minimum_stock: number;
  current_stock: number;
  supplier_id: number | null;
  supplier_name?: string | null;
  notes: string | null;
  is_archived: number;
  created_at: string;
}

export interface OrderItemRecord {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name?: string | null;
  sku: string | null;
  description: string | null;
  unit: string | null;
  quantity: number;
  unit_price_cents: number;
  discount_cents: number;
  line_total_cents: number;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  customer_id: number;
  customer_name?: string;
  customer_currency?: string;
  customer_country?: string;
  customer_payment_terms?: string | null;
  customer_credit_limit_cents?: number;
  customer_outstanding_cents?: number;
  order_date: string;
  delivery_date: string | null;
  currency: string;
  exchange_rate: number;
  payment_terms: string | null;
  shipping_terms: string | null;
  status: string;
  discount_cents: number;
  shipping_charges_cents: number;
  other_charges_cents: number;
  subtotal_cents: number;
  total_cents: number;
  notes: string | null;
  is_demo: number;
  created_at: string;
  item_count?: number;
  items?: OrderItemRecord[];
  paid_cents: number;
  total_cost_cents: number;
  profit_cents: number;
  margin_percent: number;
  payment_status: 'unpaid' | 'partially_paid' | 'paid';
  production_status: 'not_started' | 'in_progress' | 'completed' | 'cancelled';
  is_overdue: boolean;
}

export interface OrderCostRecord {
  id: number;
  order_id: number;
  cost_type: string;
  description: string | null;
  amount_cents: number;
  currency: string;
  exchange_rate: number;
  converted_amount_cents: number;
  expense_date: string;
  supplier_id: number | null;
  supplier_name?: string | null;
  payee: string | null;
  notes: string | null;
}

export interface OrderCostingSummary {
  order_number: string;
  currency: string;
  revenue_cents: number;
  total_cost_cents: number;
  profit_cents: number;
  margin_percent: number;
  total_quantity: number;
  cost_per_unit_cents: number;
  revenue_per_unit_cents: number;
  profit_per_unit_cents: number;
  costs: OrderCostRecord[];
  costs_by_type: Record<string, number>;
}

export interface ProductionStageRecord {
  id: number;
  name: string;
  sort_order: number;
  is_active: number;
}

export interface ProductionStageProgressRecord {
  id: number;
  production_item_id: number;
  stage_id: number;
  stage_name: string;
  sort_order: number;
  status: string;
  started_at: string | null;
  completed_at: string | null;
  quantity_entered: number;
  quantity_completed: number;
  rejected_quantity: number;
  notes: string | null;
}

export interface ProductionItemRecord {
  id: number;
  production_order_id: number;
  order_item_id: number;
  product_id: number | null;
  product_name?: string;
  sku?: string;
  unit?: string;
  order_item_description?: string | null;
  ordered_quantity: number;
  production_quantity: number;
  completed_quantity: number;
  rejected_quantity: number;
  remaining_quantity: number;
  progress_percent: number;
  status: string;
  notes: string | null;
  stages: ProductionStageProgressRecord[];
}

export interface ProductionOrderRecord {
  id: number;
  production_number: string;
  order_id: number;
  order_number?: string;
  customer_id: number;
  customer_name?: string;
  status: string;
  priority: string;
  start_date: string | null;
  expected_completion_date: string | null;
  actual_completion_date: string | null;
  notes: string | null;
  is_overdue?: boolean;
  item_count?: number;
  total_production_quantity?: number;
  total_completed_quantity?: number;
  total_rejected_quantity?: number;
  progress_percent?: number;
  items?: ProductionItemRecord[];
}

export interface ProductionCompletionRecord {
  id: number;
  production_item_id: number;
  completion_date: string;
  completed_quantity: number;
  rejected_quantity: number;
  rejection_reason: string | null;
  notes: string | null;
  created_by_name?: string | null;
}

export interface OrderProductionSummary {
  production_order_id: number;
  production_number: string;
  status: string;
  ordered_quantity: number;
  production_quantity: number;
  completed_quantity: number;
  rejected_quantity: number;
  remaining_quantity: number;
  progress_percent: number;
}

export interface ShipmentItemRecord {
  id: number;
  shipment_id: number;
  order_item_id: number;
  product_id: number | null;
  product_name?: string;
  sku?: string;
  order_id?: number;
  order_number?: string;
  quantity: number;
  unit: string | null;
  notes: string | null;
}

export interface ShipmentStatusHistoryRecord {
  id: number;
  from_status: string | null;
  to_status: string;
  changed_at: string;
  changed_by_name?: string | null;
  notes: string | null;
}

export interface ShipmentRecord {
  id: number;
  shipment_number: string;
  customer_id: number;
  customer_name?: string;
  customer_currency?: string;
  shipment_date: string | null;
  expected_arrival_date: string | null;
  shipping_method: string | null;
  carrier: string | null;
  tracking_number: string | null;
  container_number: string | null;
  bill_of_lading: string | null;
  air_waybill: string | null;
  commercial_reference: string | null;
  packing_list_reference: string | null;
  purchase_order_reference: string | null;
  port_of_loading: string | null;
  port_of_discharge: string | null;
  destination_country: string | null;
  status: string;
  notes: string | null;
  item_count?: number;
  total_units?: number;
  total_products?: number;
  total_orders?: number;
  order_numbers?: string[];
  arrival_overdue?: boolean;
  items?: ShipmentItemRecord[];
  status_history?: ShipmentStatusHistoryRecord[];
}

export interface OrderShipmentSummary {
  items: Array<{ order_item_id: number; ordered_quantity: number; shipped_quantity: number; remaining_quantity: number; product_name?: string; sku?: string; description?: string | null }>;
  ordered: number;
  shipped: number;
  remaining: number;
}

export interface QuotationItemRecord {
  id: number; quotation_id: number; product_id: number | null; sku: string | null; description: string | null;
  quantity: number; unit_price_cents: number; discount_cents: number; tax_cents: number; line_total_cents: number;
}
export interface QuotationRecord {
  id: number; quotation_number: string; quotation_date: string; valid_until: string | null;
  customer_id: number; customer_name: string; customer_contact: string | null; customer_address: string | null;
  currency: string; payment_terms: string | null; delivery_terms: string | null; shipping_terms: string | null;
  notes: string | null; internal_notes: string | null; status: string;
  subtotal_cents: number; discount_cents: number; tax_cents: number; total_cents: number;
  converted_order_id: number | null; item_count?: number; items?: QuotationItemRecord[]; created_at: string;
}

export interface ProformaItemRecord {
  id: number; proforma_invoice_id: number; product_id: number | null; sku: string | null; description: string | null;
  quantity: number; unit_price_cents: number; discount_cents: number; tax_cents: number; line_total_cents: number;
}
export interface ProformaRecord {
  id: number; proforma_number: string; quotation_id: number | null; order_id: number | null; proforma_date: string;
  customer_id: number; customer_name: string; billing_address: string | null; shipping_address: string | null;
  customer_contact: string | null; currency: string; payment_terms: string | null; delivery_terms: string | null;
  incoterm: string | null; bank_name: string | null; bank_account: string | null; notes: string | null; status: string;
  subtotal_cents: number; discount_cents: number; tax_cents: number; total_cents: number;
  item_count?: number; items?: ProformaItemRecord[]; created_at: string;
}

export interface CommercialInvoiceItemRecord {
  id: number; commercial_invoice_id: number; shipment_item_id: number | null; order_item_id: number | null;
  product_id: number | null; sku: string | null; description: string | null; quantity: number;
  unit_price_cents: number; line_total_cents: number; country_of_origin: string | null; hs_code: string | null;
  net_weight: number | null; gross_weight: number | null;
}
export interface CommercialInvoiceRecord {
  id: number; invoice_number: string; shipment_id: number; shipment_number?: string; order_id: number | null;
  invoice_date: string; customer_id: number; customer_name: string; customer_address: string | null;
  customer_contact: string | null; destination_country: string | null; port_of_loading: string | null;
  port_of_discharge: string | null; incoterm: string | null; currency: string; payment_terms: string | null;
  status: string; subtotal_cents: number; discount_cents: number; tax_cents: number; freight_cents: number;
  other_charges_cents: number; total_cents: number; notes: string | null;
  item_count?: number; items?: CommercialInvoiceItemRecord[]; created_at: string;
}

export interface PackingListItemRecord {
  id: number; packing_list_id: number; package_id: number; shipment_item_id: number | null;
  product_id: number | null; sku: string | null; description: string | null; quantity: number;
}
export interface PackingListPackageRecord {
  id: number; packing_list_id: number; package_number: number; package_type: string; dimensions: string | null;
  net_weight: number | null; gross_weight: number | null; notes: string | null; items: PackingListItemRecord[];
}
export interface PackingListRecord {
  id: number; packing_list_number: string; shipment_id: number; shipment_number?: string; order_id: number | null;
  customer_id: number; customer_name?: string; packing_date: string; destination_country: string | null;
  status: string; notes: string | null; package_count?: number; total_quantity?: number;
  total_packages?: number; total_net_weight?: number; total_gross_weight?: number;
  packages?: PackingListPackageRecord[]; created_at: string;
}

export interface LicenseRecord {
  id: number;
  license_key: string;
  license_id: string | null;
  company_name: string;
  license_type: 'trial' | 'lifetime' | 'demo' | 'admin';
  status: string;
  effective_status: string;
  activation_date: string | null;
  expiry_date: string | null;
  trial_start_date: string | null;
  trial_end_date: string | null;
  installation_id: string | null;
  app_version: string | null;
  /** V1 always 'single_installation' — see docs/VENDOR_LICENSE_GUIDE.md for the licensing model. */
  scope: string;
  /** Historical/support record of activation count — NOT an enforced limit; this offline architecture cannot verify activations on other machines. */
  activation_count: number;
  product_name: string | null;
  issued_at: string | null;
  product_version_policy: string | null;
  notes: string | null;
  created_at: string;
}

export interface LicenseStatus {
  activated: boolean;
  installation_id: string;
  license?: LicenseRecord;
  is_usable?: boolean;
}

export interface DashboardReportMetrics {
  date_from: string | null;
  date_to: string | null;
  sales_by_currency: Array<{ currency: string; order_count: number; total_cents: number }>;
  receivables_by_currency: Array<{ currency: string; outstanding_cents: number }>;
  payments_received_pkr_cents: number;
  payments_received_by_currency: Array<{ currency: string; total_cents: number }>;
  expenses_pkr_cents: number;
  profit_by_currency: Array<{ currency: string; revenue_cents: number; cost_cents: number; profit_cents: number }>;
  inventory_value_by_currency: Array<{ currency: string; value_cents: number }>;
  pending_orders: number;
  orders_in_production: number;
  pending_shipments: number;
}

export interface DashboardSummary {
  total_customers: number;
  total_suppliers: number;
  total_products: number;
  low_stock_items: number;
  out_of_stock_items: number;
  total_orders: number;
  active_orders: number;
  pending_orders: number;
  production_orders: number;
  completed_orders: number;
  overdue_orders: number;
  sales_today_by_currency: Array<{ currency: string; amount_cents: number }>;
  sales_this_month_by_currency: Array<{ currency: string; amount_cents: number }>;
  sales_this_year_by_currency: Array<{ currency: string; amount_cents: number }>;
  estimated_profit_this_month_by_currency: Array<{ currency: string; amount_cents: number }>;
  expenses_this_month_cents: number;
  payments_received_this_month_cents: number;
  payments_made_this_month_cents: number;
  receivables_by_currency: Array<{ currency: string; total_cents: number; overdue_cents: number }>;
  payables_by_currency: Array<{ currency: string; total_cents: number; overdue_cents: number }>;
  recent_orders: Array<{ order_number: string; order_date: string; status: string; total_cents: number; currency: string; customer_name: string }>;
  top_customers: Array<{ company_name: string; currency: string; total_sales_cents: number; order_count: number }>;
  approaching_delivery: Array<{ order_number: string; delivery_date: string; status: string; total_cents: number; currency: string; customer_name: string }>;
  orders_in_production: number;
  production_due_soon: number;
  production_delayed: number;
  production_completed_this_month: number;
  shipments_ready_to_ship: number;
  shipments_in_transit: number;
  shipments_delivered: number;
  shipments_this_month: number;
}

export interface ExpenseCategoryRecord {
  id: number;
  name: string;
  is_archived: number;
}

export interface ExpenseRecord {
  id: number;
  expense_number: string;
  expense_date: string;
  category: string;
  description: string | null;
  amount_cents: number;
  currency: string;
  exchange_rate: number;
  converted_amount_cents: number;
  payment_method: string | null;
  payee: string | null;
  supplier_id: number | null;
  supplier_name?: string | null;
  order_id: number | null;
  order_number?: string | null;
  due_date: string | null;
  notes: string | null;
  is_archived: number;
  created_at: string;
}

export interface PaymentAllocationRecord {
  id: number;
  payment_id: number;
  order_id: number | null;
  order_number?: string | null;
  expense_id: number | null;
  expense_number?: string | null;
  amount_cents: number;
}

export interface PaymentRecord {
  id: number;
  payment_number: string;
  direction: 'incoming' | 'outgoing';
  payment_type: string;
  customer_id: number | null;
  customer_name?: string | null;
  supplier_id: number | null;
  supplier_name?: string | null;
  payment_date: string;
  amount_cents: number;
  currency: string;
  exchange_rate: number;
  converted_amount_cents: number;
  payment_method: string | null;
  reference: string | null;
  notes: string | null;
  allocations: PaymentAllocationRecord[];
  allocated_cents: number;
  unallocated_cents: number;
  allocation_status: 'unallocated' | 'partially_allocated' | 'fully_allocated';
  created_at: string;
}

export interface ReceivableRow {
  order_id: number;
  order_number: string;
  currency: string;
  total_cents: number;
  due_date: string | null;
  customer_id: number;
  customer_name: string;
  paid_cents: number;
  outstanding_cents: number;
  status: 'paid' | 'partially_paid' | 'due' | 'overdue';
}

export interface PayableRow {
  expense_id: number;
  expense_number: string;
  currency: string;
  total_cents: number;
  due_date: string | null;
  supplier_id: number;
  supplier_name: string;
  paid_cents: number;
  outstanding_cents: number;
  status: 'paid' | 'partially_paid' | 'due' | 'overdue';
}

export interface ExchangeRateRecord {
  id: number;
  currency: string;
  rate_to_pkr: number;
  effective_date: string;
  notes: string | null;
}

export interface InventoryMovementRecord {
  id: number;
  product_id: number;
  product_name?: string;
  sku?: string;
  movement_date: string;
  movement_type: string;
  quantity: number;
  reference: string | null;
  related_order_id: number | null;
  order_number?: string | null;
  notes: string | null;
  running_balance?: number;
}

export interface InventorySummary {
  total_products: number;
  in_stock_count: number;
  low_stock_count: number;
  out_of_stock_count: number;
  low_stock_products: Array<{ id: number; sku: string; product_name: string; current_stock: number; minimum_stock: number; unit: string }>;
  out_of_stock_products: Array<{ id: number; sku: string; product_name: string; current_stock: number; minimum_stock: number; unit: string }>;
}

declare global {
  interface Window {
    api: {
      auth: {
        hasAnyUser: () => Promise<boolean>;
        createUser: (username: string, fullName: string, password: string, role: string) => Promise<UserRecord>;
        login: (username: string, password: string) => Promise<UserRecord>;
        logout: () => Promise<{ ok: boolean }>;
        listUsers: () => Promise<UserRecord[]>;
      };
      company: {
        get: () => Promise<CompanyRecord | undefined>;
        save: (data: Partial<CompanyRecord>) => Promise<CompanyRecord>;
      };
      customers: {
        list: (params?: any) => Promise<CustomerRecord[]>;
        get: (id: number) => Promise<CustomerRecord>;
        profile: (id: number) => Promise<any>;
        create: (data: any) => Promise<CustomerRecord>;
        update: (id: number, data: any) => Promise<CustomerRecord>;
        archive: (id: number, archived: boolean) => Promise<CustomerRecord>;
      };
      suppliers: {
        list: (params?: any) => Promise<SupplierRecord[]>;
        get: (id: number) => Promise<SupplierRecord>;
        profile: (id: number) => Promise<any>;
        create: (data: any) => Promise<SupplierRecord>;
        update: (id: number, data: any) => Promise<SupplierRecord>;
        archive: (id: number, archived: boolean) => Promise<SupplierRecord>;
      };
      products: {
        list: (params?: any) => Promise<ProductRecord[]>;
        get: (id: number) => Promise<ProductRecord>;
        create: (data: any) => Promise<ProductRecord>;
        update: (id: number, data: any) => Promise<ProductRecord>;
        archive: (id: number, archived: boolean) => Promise<ProductRecord>;
      };
      orders: {
        list: (params?: any) => Promise<OrderRecord[]>;
        get: (id: number) => Promise<OrderRecord>;
        create: (data: any) => Promise<OrderRecord>;
        update: (id: number, data: any) => Promise<OrderRecord>;
        updateStatus: (id: number, status: string) => Promise<OrderRecord>;
        payments: (id: number) => Promise<Array<{ allocation_id: number; allocated_cents: number; payment_id: number; payment_number: string; payment_date: string; currency: string; payment_method: string | null; reference: string | null }>>;
        productionShipmentStage: (id: number) => Promise<{
          stage: string; production_number: string | null;
          items: Array<{ order_item_id: number; product_name?: string; sku?: string; ordered_quantity: number; produced_quantity: number; rejected_quantity: number; remaining_to_produce: number; shipped_quantity: number; remaining_to_ship: number; production_complete: boolean; fully_shipped: boolean; delivered: boolean }>;
        }>;
        documents: (id: number) => Promise<{
          quotation: { id: number; quotation_number: string; status: string } | undefined;
          proformas: Array<{ id: number; proforma_number: string; status: string; total_cents: number; currency: string }>;
          commercial_invoices: Array<{ id: number; invoice_number: string; status: string; total_cents: number; currency: string }>;
          packing_lists: Array<{ id: number; packing_list_number: string; status: string }>;
        }>;
      };
      orderCosts: {
        list: (orderId: number) => Promise<OrderCostRecord[]>;
        add: (orderId: number, data: any) => Promise<OrderCostRecord>;
        update: (costId: number, data: any) => Promise<OrderCostRecord>;
        delete: (costId: number) => Promise<{ ok: boolean }>;
        summary: (orderId: number) => Promise<OrderCostingSummary>;
      };
      categories: {
        list: (includeArchived?: boolean) => Promise<ProductCategoryRecord[]>;
        create: (name: string) => Promise<ProductCategoryRecord>;
        update: (id: number, name: string) => Promise<ProductCategoryRecord>;
        archive: (id: number, archived: boolean) => Promise<ProductCategoryRecord>;
      };
      dashboard: {
        summary: () => Promise<DashboardSummary>;
      };
      expenses: {
        list: (params?: any) => Promise<ExpenseRecord[]>;
        get: (id: number) => Promise<ExpenseRecord>;
        create: (data: any) => Promise<ExpenseRecord>;
        update: (id: number, data: any) => Promise<ExpenseRecord>;
        archive: (id: number, archived: boolean) => Promise<ExpenseRecord>;
      };
      expenseCategories: {
        list: (includeArchived?: boolean) => Promise<ExpenseCategoryRecord[]>;
        create: (name: string) => Promise<ExpenseCategoryRecord>;
        archive: (id: number, archived: boolean) => Promise<ExpenseCategoryRecord>;
      };
      payments: {
        list: (params?: any) => Promise<PaymentRecord[]>;
        get: (id: number) => Promise<PaymentRecord>;
        create: (data: any) => Promise<PaymentRecord>;
        update: (id: number, data: any) => Promise<PaymentRecord>;
        delete: (id: number) => Promise<{ ok: boolean }>;
        addAllocation: (paymentId: number, alloc: any, allowOverpayment?: boolean) => Promise<PaymentRecord>;
        removeAllocation: (allocationId: number) => Promise<PaymentRecord>;
      };
      finance: {
        receivables: (params?: any) => Promise<ReceivableRow[]>;
        payables: (params?: any) => Promise<PayableRow[]>;
      };
      exchangeRates: {
        list: (currency?: string) => Promise<ExchangeRateRecord[]>;
        add: (data: any) => Promise<ExchangeRateRecord>;
        latest: (currency: string) => Promise<number | null>;
      };
      inventory: {
        recordMovement: (data: any) => Promise<InventoryMovementRecord>;
        listMovements: (params?: any) => Promise<InventoryMovementRecord[]>;
        productHistory: (productId: number) => Promise<InventoryMovementRecord[]>;
        summary: () => Promise<InventorySummary>;
        setAllowNegative: (allow: boolean) => Promise<{ allow_negative_inventory: boolean }>;
        getAllowNegative: () => Promise<{ allow_negative_inventory: boolean }>;
        discrepancies: () => Promise<Array<{ product_id: number; sku: string; product_name: string; cached_stock: number; ledger_stock: number; difference: number }>>;
        reconcile: (productId: number) => Promise<{ product_id: number; previous_cached_stock: number; corrected_stock: number }>;
      };
      production: {
        list: (params?: any) => Promise<ProductionOrderRecord[]>;
        get: (id: number) => Promise<ProductionOrderRecord>;
        create: (data: any) => Promise<ProductionOrderRecord>;
        update: (id: number, data: any) => Promise<ProductionOrderRecord>;
        updateStage: (stageProgressId: number, data: any) => Promise<ProductionStageProgressRecord>;
        recordCompletion: (productionItemId: number, data: any) => Promise<ProductionOrderRecord>;
        listCompletions: (productionItemId: number) => Promise<ProductionCompletionRecord[]>;
        orderSummary: (orderId: number) => Promise<OrderProductionSummary | null>;
        listStages: (includeInactive?: boolean) => Promise<ProductionStageRecord[]>;
        createStage: (name: string) => Promise<ProductionStageRecord>;
        updateStageDef: (id: number, data: any) => Promise<ProductionStageRecord>;
        reorderStages: (orderedIds: number[]) => Promise<ProductionStageRecord[]>;
      };
      shipments: {
        list: (params?: any) => Promise<ShipmentRecord[]>;
        get: (id: number) => Promise<ShipmentRecord>;
        create: (data: any) => Promise<ShipmentRecord>;
        update: (id: number, data: any) => Promise<ShipmentRecord>;
        updateStatus: (id: number, status: string, notes?: string) => Promise<ShipmentRecord>;
        recordReturn: (id: number, notes?: string) => Promise<ShipmentRecord>;
        orderSummary: (orderId: number) => Promise<OrderShipmentSummary>;
        customerHistory: (customerId: number) => Promise<ShipmentRecord[]>;
      };
      quotations: {
        list: (params?: any) => Promise<QuotationRecord[]>;
        get: (id: number) => Promise<QuotationRecord>;
        create: (data: any) => Promise<QuotationRecord>;
        update: (id: number, data: any) => Promise<QuotationRecord>;
        updateStatus: (id: number, status: string) => Promise<QuotationRecord>;
        delete: (id: number) => Promise<{ ok: boolean }>;
        convertToOrder: (id: number) => Promise<{ quotation: QuotationRecord; order_id: number; order_number: string }>;
      };
      proforma: {
        list: (params?: any) => Promise<ProformaRecord[]>;
        get: (id: number) => Promise<ProformaRecord>;
        create: (data: any) => Promise<ProformaRecord>;
        updateStatus: (id: number, status: string) => Promise<ProformaRecord>;
        delete: (id: number) => Promise<{ ok: boolean }>;
      };
      commercialInvoices: {
        list: (params?: any) => Promise<CommercialInvoiceRecord[]>;
        get: (id: number) => Promise<CommercialInvoiceRecord>;
        create: (data: any) => Promise<CommercialInvoiceRecord>;
        updateStatus: (id: number, status: string) => Promise<CommercialInvoiceRecord>;
        delete: (id: number) => Promise<{ ok: boolean }>;
      };
      packingLists: {
        list: (params?: any) => Promise<PackingListRecord[]>;
        get: (id: number) => Promise<PackingListRecord>;
        create: (data: any) => Promise<PackingListRecord>;
        updateStatus: (id: number, status: string) => Promise<PackingListRecord>;
        delete: (id: number) => Promise<{ ok: boolean }>;
      };
      reports: {
        dashboard: (params?: any) => Promise<DashboardReportMetrics>;
        sales: (params?: any) => Promise<any>;
        customerSales: (params?: any) => Promise<any[]>;
        productSales: (params?: any) => Promise<any[]>;
        country: (params?: any) => Promise<any[]>;
        orders: (params?: any) => Promise<any[]>;
        production: (params?: any) => Promise<any>;
        inventoryValue: () => Promise<any[]>;
        inventoryMovements: (params?: any) => Promise<any[]>;
        shipments: (params?: any) => Promise<any>;
        payments: (params?: any) => Promise<any>;
        expenses: (params?: any) => Promise<any>;
        profit: (params?: any) => Promise<any>;
        monthlyPerformance: (year?: number) => Promise<any>;
        topCustomers: (params?: any) => Promise<any[]>;
        topProducts: (params?: any) => Promise<any[]>;
        logExport: (reportType: string, format: string) => Promise<{ ok: boolean }>;
      };
      license: {
        getStatus: () => Promise<LicenseStatus>;
        getInstallationId: () => Promise<string>;
        activate: (key: string) => Promise<LicenseStatus>;
        deactivateInstallation: () => Promise<{ ok: boolean }>;
        list: (params?: any) => Promise<LicenseRecord[]>;
        get: (id: number) => Promise<LicenseRecord>;
        update: (id: number, patch: { notes?: string }) => Promise<LicenseRecord>;
        updateStatus: (id: number, status: string) => Promise<LicenseRecord>;
        delete: (id: number) => Promise<{ ok: boolean }>;
        export: () => Promise<any[]>;
      };
      demo: {
        seed: () => Promise<{ ok: boolean; skipped: boolean; message?: string }>;
      };
      backup: {
        create: () => Promise<{ ok: boolean; path?: string }>;
        restore: () => Promise<{ ok: boolean }>;
      };
    };
  }
}
export {};

