export const QUOTATION_STATUSES = ['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted'] as const;
export const QUOTATION_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft', sent: 'Sent', accepted: 'Accepted', rejected: 'Rejected', expired: 'Expired', converted: 'Converted',
};
export const QUOTATION_STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600', sent: 'bg-blue-50 text-blue-700', accepted: 'bg-green-50 text-green-700',
  rejected: 'bg-red-50 text-red-700', expired: 'bg-orange-50 text-orange-700', converted: 'bg-purple-50 text-purple-700',
};

export const PROFORMA_STATUSES = ['draft', 'issued', 'accepted', 'cancelled'] as const;
export const PROFORMA_STATUS_LABELS: Record<string, string> = {
  draft: 'Draft', issued: 'Issued', accepted: 'Accepted', cancelled: 'Cancelled',
};
export const PROFORMA_STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600', issued: 'bg-blue-50 text-blue-700', accepted: 'bg-green-50 text-green-700', cancelled: 'bg-red-50 text-red-700',
};

export const CI_STATUSES = ['draft', 'issued', 'cancelled'] as const;
export const CI_STATUS_LABELS: Record<string, string> = { draft: 'Draft', issued: 'Issued', cancelled: 'Cancelled' };
export const CI_STATUS_COLORS: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-600', issued: 'bg-blue-50 text-blue-700', cancelled: 'bg-red-50 text-red-700',
};

export const PL_STATUSES = ['draft', 'issued'] as const;
export const PL_STATUS_LABELS: Record<string, string> = { draft: 'Draft', issued: 'Issued' };
export const PL_STATUS_COLORS: Record<string, string> = { draft: 'bg-gray-100 text-gray-600', issued: 'bg-blue-50 text-blue-700' };

export const INCOTERMS = ['EXW', 'FOB', 'CIF', 'CFR', 'FCA', 'DAP', 'DDP', 'Other'];
