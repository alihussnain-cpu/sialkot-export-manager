export const ORDER_STATUSES = [
  'inquiry', 'quotation', 'confirmed', 'production', 'qc', 'packed',
  'ready_to_ship', 'shipped', 'completed', 'cancelled',
] as const;

export const ORDER_STATUS_LABELS: Record<string, string> = {
  inquiry: 'Inquiry',
  quotation: 'Quotation',
  confirmed: 'Confirmed',
  production: 'Production',
  qc: 'QC',
  packed: 'Packed',
  ready_to_ship: 'Ready to Ship',
  shipped: 'Shipped',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const ORDER_STATUS_COLORS: Record<string, string> = {
  inquiry: 'bg-gray-100 text-gray-600',
  quotation: 'bg-purple-50 text-purple-700',
  confirmed: 'bg-blue-50 text-blue-700',
  production: 'bg-amber-50 text-amber-700',
  qc: 'bg-amber-50 text-amber-700',
  packed: 'bg-indigo-50 text-indigo-700',
  ready_to_ship: 'bg-indigo-50 text-indigo-700',
  shipped: 'bg-cyan-50 text-cyan-700',
  completed: 'bg-green-50 text-green-700',
  cancelled: 'bg-red-50 text-red-700',
};

export const COST_TYPES = [
  'raw_material', 'fabric', 'leather', 'foam', 'thread', 'labour', 'cutting',
  'stitching', 'printing', 'embroidery', 'packaging', 'transport', 'electricity',
  'customs', 'shipping', 'commission', 'other',
] as const;

export const COST_TYPE_LABELS: Record<string, string> = {
  raw_material: 'Raw Material',
  fabric: 'Fabric',
  leather: 'Leather',
  foam: 'Foam',
  thread: 'Thread',
  labour: 'Labour',
  cutting: 'Cutting',
  stitching: 'Stitching',
  printing: 'Printing',
  embroidery: 'Embroidery',
  packaging: 'Packaging',
  transport: 'Transport',
  electricity: 'Electricity',
  customs: 'Customs',
  shipping: 'Shipping',
  commission: 'Commission',
  other: 'Other',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Unpaid',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
};

export const PAYMENT_STATUS_COLORS: Record<string, string> = {
  unpaid: 'bg-red-50 text-red-700',
  partially_paid: 'bg-amber-50 text-amber-700',
  paid: 'bg-green-50 text-green-700',
};

export const PRODUCTION_STATUS_LABELS: Record<string, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
