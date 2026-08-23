const PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_quarter', label: 'This Quarter' },
  { value: 'this_year', label: 'This Year' },
  { value: 'last_year', label: 'Last Year' },
  { value: 'custom', label: 'Custom Range' },
];

export interface DateFilterValue {
  datePreset: string;
  dateFrom?: string;
  dateTo?: string;
}

export default function DateFilterBar({ value, onChange }: { value: DateFilterValue; onChange: (v: DateFilterValue) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="input w-40"
        value={value.datePreset}
        onChange={(e) => onChange({ ...value, datePreset: e.target.value })}
      >
        {PRESETS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
      </select>
      {value.datePreset === 'custom' && (
        <>
          <input type="date" className="input w-40" value={value.dateFrom ?? ''} onChange={(e) => onChange({ ...value, dateFrom: e.target.value })} />
          <span className="text-gray-400 text-sm">to</span>
          <input type="date" className="input w-40" value={value.dateTo ?? ''} onChange={(e) => onChange({ ...value, dateTo: e.target.value })} />
        </>
      )}
    </div>
  );
}
