export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'cheque', 'card', 'other'] as const;
export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  bank_transfer: 'Bank Transfer',
  cheque: 'Cheque',
  card: 'Card',
  other: 'Other',
};

export const FINANCE_STATUS_LABELS: Record<string, string> = {
  paid: 'Paid',
  partially_paid: 'Partially Paid',
  due: 'Due',
  overdue: 'Overdue',
};

export const FINANCE_STATUS_COLORS: Record<string, string> = {
  paid: 'bg-green-50 text-green-700',
  partially_paid: 'bg-amber-50 text-amber-700',
  due: 'bg-gray-100 text-gray-600',
  overdue: 'bg-red-50 text-red-700',
};

export const ALLOCATION_STATUS_LABELS: Record<string, string> = {
  fully_allocated: 'Fully Allocated',
  partially_allocated: 'Partially Allocated',
  unallocated: 'Unallocated',
};

export const MOVEMENT_TYPES = [
  'opening', 'purchase', 'stock_in', 'production_in',
  'stock_out', 'adjustment_in', 'adjustment_out', 'return_in', 'return_out',
] as const;

export const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  opening: 'Opening Balance',
  purchase: 'Purchase',
  stock_in: 'Stock In',
  production_in: 'Production In',
  stock_out: 'Stock Out',
  adjustment_in: 'Adjustment In',
  adjustment_out: 'Adjustment Out',
  return_in: 'Return In',
  return_out: 'Return Out',
};

// Movement types that increase stock vs decrease it — used to sign the
// quantity consistently in both the backend and any renderer-side previews.
export const INBOUND_MOVEMENT_TYPES = ['opening', 'purchase', 'stock_in', 'production_in', 'adjustment_in', 'return_in'];
export const OUTBOUND_MOVEMENT_TYPES = ['stock_out', 'adjustment_out', 'return_out'];

export const DATE_FILTER_PRESETS = ['today', 'this_week', 'this_month', 'this_year', 'custom'] as const;
export const DATE_FILTER_LABELS: Record<string, string> = {
  today: 'Today',
  this_week: 'This Week',
  this_month: 'This Month',
  this_year: 'This Year',
  custom: 'Custom Range',
};
