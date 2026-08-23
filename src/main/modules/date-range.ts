export interface DateFilterInput {
  datePreset?: 'today' | 'this_week' | 'this_month' | 'last_month' | 'this_quarter' | 'this_year' | 'last_year' | 'custom';
  dateFrom?: string;
  dateTo?: string;
}

/** Resolves a preset (or explicit custom range) into concrete ISO date strings, using the local machine clock — never a network time source. */
export function resolveDateRange(input: DateFilterInput): { from?: string; to?: string } {
  if (!input.datePreset || input.datePreset === 'custom') {
    return { from: input.dateFrom, to: input.dateTo };
  }
  const now = new Date();
  const toISO = (d: Date) => d.toISOString().slice(0, 10);

  if (input.datePreset === 'today') {
    const today = toISO(now);
    return { from: today, to: today };
  }
  if (input.datePreset === 'this_week') {
    const day = now.getDay(); // 0 = Sunday
    const start = new Date(now);
    start.setDate(now.getDate() - day);
    return { from: toISO(start), to: toISO(now) };
  }
  if (input.datePreset === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toISO(start), to: toISO(now) };
  }
  if (input.datePreset === 'last_month') {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0); // last day of previous month
    return { from: toISO(start), to: toISO(end) };
  }
  if (input.datePreset === 'this_quarter') {
    const quarterStartMonth = Math.floor(now.getMonth() / 3) * 3;
    const start = new Date(now.getFullYear(), quarterStartMonth, 1);
    return { from: toISO(start), to: toISO(now) };
  }
  if (input.datePreset === 'this_year') {
    const start = new Date(now.getFullYear(), 0, 1);
    return { from: toISO(start), to: toISO(now) };
  }
  if (input.datePreset === 'last_year') {
    const start = new Date(now.getFullYear() - 1, 0, 1);
    const end = new Date(now.getFullYear() - 1, 11, 31);
    return { from: toISO(start), to: toISO(end) };
  }
  return {};
}
