import { Download } from 'lucide-react';
import { exportToCsv } from '../../lib/csv';
import EmptyState from '../../components/EmptyState';

export interface ReportColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
  render?: (row: any) => React.ReactNode;
}

export default function ReportTable({
  title, columns, rows, csvFilename, emptyText, summary,
}: {
  title?: string;
  columns: ReportColumn[];
  rows: any[];
  csvFilename: string;
  emptyText?: string;
  summary?: React.ReactNode;
}) {
  async function handleExport() {
    try {
      await window.api.reports.logExport(csvFilename, 'csv');
    } catch {
      // Export logging failing shouldn't block the actual export the user asked for.
    }
    exportToCsv(csvFilename, columns.map((c) => ({ key: c.key, label: c.label })), rows);
  }

  return (
    <div className="bg-white border rounded-xl overflow-hidden">
      {(title || rows.length > 0) && (
        <div className="flex items-center justify-between px-4 py-2.5 border-b bg-gray-50">
          <span className="text-xs font-medium text-gray-500 uppercase">{title}</span>
          {rows.length > 0 && (
            <button onClick={handleExport} className="text-xs text-brand-600 flex items-center gap-1 hover:underline">
              <Download size={12} /> Export CSV
            </button>
          )}
        </div>
      )}
      {summary}
      {rows.length === 0 ? (
        <EmptyState title="No data for this filter" description={emptyText ?? 'Try a different date range.'} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                {columns.map((c) => <th key={c.key} className={`px-4 py-2 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>{c.label}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((row, i) => (
                <tr key={i} className="hover:bg-gray-50">
                  {columns.map((c) => (
                    <td key={c.key} className={`px-4 py-2 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                      {c.render ? c.render(row) : (row[c.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
