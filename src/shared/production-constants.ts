export const PRODUCTION_STATUSES = [
  'not_started', 'planned', 'in_production', 'partially_completed', 'completed', 'on_hold', 'cancelled',
] as const;

export const PRODUCTION_STATUS_LABELS: Record<string, string> = {
  not_started: 'Not Started',
  planned: 'Planned',
  in_production: 'In Production',
  partially_completed: 'Partially Completed',
  completed: 'Completed',
  on_hold: 'On Hold',
  cancelled: 'Cancelled',
};

export const PRODUCTION_STATUS_COLORS: Record<string, string> = {
  not_started: 'bg-gray-100 text-gray-600',
  planned: 'bg-purple-50 text-purple-700',
  in_production: 'bg-amber-50 text-amber-700',
  partially_completed: 'bg-blue-50 text-blue-700',
  completed: 'bg-green-50 text-green-700',
  on_hold: 'bg-orange-50 text-orange-700',
  cancelled: 'bg-red-50 text-red-700',
};

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export const PRIORITY_LABELS: Record<string, string> = { low: 'Low', normal: 'Normal', high: 'High', urgent: 'Urgent' };
export const PRIORITY_COLORS: Record<string, string> = {
  low: 'bg-gray-100 text-gray-500',
  normal: 'bg-blue-50 text-blue-600',
  high: 'bg-amber-50 text-amber-700',
  urgent: 'bg-red-50 text-red-700',
};

export const STAGE_STATUSES = ['pending', 'in_progress', 'completed', 'skipped', 'on_hold'] as const;
export const STAGE_STATUS_LABELS: Record<string, string> = {
  pending: 'Pending', in_progress: 'In Progress', completed: 'Completed', skipped: 'Skipped', on_hold: 'On Hold',
};
export const STAGE_STATUS_COLORS: Record<string, string> = {
  pending: 'bg-gray-100 text-gray-500',
  in_progress: 'bg-amber-50 text-amber-700',
  completed: 'bg-green-50 text-green-700',
  skipped: 'bg-gray-100 text-gray-400',
  on_hold: 'bg-orange-50 text-orange-700',
};

export const REJECTION_REASONS = ['quality_issue', 'damaged', 'incorrect_specification', 'material_defect', 'other'] as const;
export const REJECTION_REASON_LABELS: Record<string, string> = {
  quality_issue: 'Quality Issue',
  damaged: 'Damaged',
  incorrect_specification: 'Incorrect Specification',
  material_defect: 'Material Defect',
  other: 'Other',
};

export const SHIPMENT_STATUSES = ['draft', 'ready', 'booked', 'in_transit', 'arrived', 'delivered', 'cancelled'] as const;
export const SHIPMENT_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft', ready: 'Ready', booked: 'Booked', in_transit: 'In Transit',
  arrived: 'Arrived', delivered: 'Delivered', cancelled: 'Cancelled',
};
export const SHIPMENT_STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-500',
  ready: 'bg-blue-50 text-blue-700',
  booked: 'bg-purple-50 text-purple-700',
  in_transit: 'bg-amber-50 text-amber-700',
  arrived: 'bg-cyan-50 text-cyan-700',
  delivered: 'bg-green-50 text-green-700',
  cancelled: 'bg-red-50 text-red-700',
};

// Statuses at/after which a shipment's goods are considered to have
// physically left the warehouse (dispatched) — used consistently for both
// the inventory-deduction trigger point and "Shipped Quantity" displays.
export const DISPATCHED_SHIPMENT_STATUSES = ['in_transit', 'arrived', 'delivered'];

export const SHIPPING_METHODS = ['sea', 'air', 'courier', 'road', 'other'] as const;
export const SHIPPING_METHOD_LABELS: Record<string, string> = {
  sea: 'Sea', air: 'Air', courier: 'Courier', road: 'Road', other: 'Other',
};
