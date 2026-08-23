import { Printer, ArrowLeft } from 'lucide-react';
import type { CompanyRecord } from '../api';

export interface PrintableColumn {
  key: string;
  label: string;
  align?: 'left' | 'right';
  render?: (row: any) => React.ReactNode;
}

export default function PrintableDocument({
  company, docTitle, docNumber, docDate, statusBadge, metaLeft, metaRight, customerBlock,
  columns, rows, totalsBlock, termsNotes, footerNote, onBack, extraActions,
}: {
  company: CompanyRecord;
  docTitle: string;
  docNumber: string;
  docDate: string;
  statusBadge?: React.ReactNode;
  metaLeft?: Array<{ label: string; value: React.ReactNode }>;
  metaRight?: Array<{ label: string; value: React.ReactNode }>;
  customerBlock: { title: string; name: string; lines: (string | null | undefined)[] };
  columns: PrintableColumn[];
  rows: any[];
  totalsBlock: Array<{ label: string; value: string; bold?: boolean }>;
  termsNotes?: Array<{ label: string; value: string }>;
  footerNote?: string;
  onBack: () => void;
  extraActions?: React.ReactNode;
}) {
  return (
    <div>
      <div className="no-print flex items-center justify-between mb-4">
        <button onClick={onBack} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft size={15} /> Back
        </button>
        <div className="flex items-center gap-2">
          {extraActions}
          <button onClick={() => window.print()} className="btn-primary flex items-center gap-1.5 text-sm">
            <Printer size={14} /> Print / Save as PDF
          </button>
        </div>
      </div>

      <div className="printable-document bg-white border rounded-xl shadow-sm max-w-3xl mx-auto p-10 text-sm text-gray-800">
        <div className="flex items-start justify-between border-b pb-6 mb-6">
          <div>
            <h1 className="text-xl font-bold text-brand-900">{company.company_name}</h1>
            <p className="text-xs text-gray-500 mt-1 max-w-xs">
              {[company.address, `${company.city}, ${company.country}`].filter(Boolean).join(', ')}
            </p>
            <p className="text-xs text-gray-500">
              {[company.phone, company.email].filter(Boolean).join(' · ')}
            </p>
            {company.ntn && <p className="text-xs text-gray-400">NTN: {company.ntn}{company.strn ? ` · STRN: ${company.strn}` : ''}</p>}
          </div>
          <div className="text-right">
            <h2 className="text-lg font-bold uppercase text-gray-700">{docTitle}</h2>
            <p className="text-sm font-mono text-gray-600 mt-1">{docNumber}</p>
            <p className="text-xs text-gray-400">{new Date(docDate).toLocaleDateString()}</p>
            {statusBadge && <div className="mt-1">{statusBadge}</div>}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 mb-6">
          <div>
            <div className="text-xs font-semibold text-gray-400 uppercase mb-1">{customerBlock.title}</div>
            <div className="font-medium text-gray-800">{customerBlock.name}</div>
            {customerBlock.lines.filter(Boolean).map((l, i) => <div key={i} className="text-xs text-gray-500">{l}</div>)}
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
            {(metaLeft ?? []).map((m, i) => (
              <div key={`l${i}`}><span className="text-gray-400 block">{m.label}</span><span className="text-gray-800">{m.value ?? '—'}</span></div>
            ))}
            {(metaRight ?? []).map((m, i) => (
              <div key={`r${i}`}><span className="text-gray-400 block">{m.label}</span><span className="text-gray-800">{m.value ?? '—'}</span></div>
            ))}
          </div>
        </div>

        <table className="w-full text-xs border-t border-b mb-4">
          <thead>
            <tr className="border-b text-gray-500 uppercase">
              {columns.map((c) => (
                <th key={c.key} className={`py-2 px-2 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-b border-gray-100">
                {columns.map((c) => (
                  <td key={c.key} className={`py-2 px-2 ${c.align === 'right' ? 'text-right' : 'text-left'}`}>
                    {c.render ? c.render(row) : row[c.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end mb-6">
          <div className="w-64 space-y-1">
            {totalsBlock.map((t, i) => (
              <div key={i} className={`flex justify-between ${t.bold ? 'text-base font-bold border-t pt-1.5 mt-1' : 'text-sm text-gray-600'}`}>
                <span>{t.label}</span><span>{t.value}</span>
              </div>
            ))}
          </div>
        </div>

        {termsNotes && termsNotes.length > 0 && (
          <div className="grid grid-cols-2 gap-4 text-xs border-t pt-4 mb-4">
            {termsNotes.map((t, i) => (
              <div key={i}><span className="text-gray-400 block mb-0.5">{t.label}</span><span className="text-gray-700 whitespace-pre-wrap">{t.value || '—'}</span></div>
            ))}
          </div>
        )}

        {footerNote && <p className="text-[10px] text-gray-400 border-t pt-3">{footerNote}</p>}

        <div className="mt-10 flex justify-between text-xs text-gray-400">
          <div>
            <div className="border-t border-gray-300 w-40 pt-1">Authorized Signature</div>
          </div>
          <div className="text-right">Generated by {company.company_name}</div>
        </div>
      </div>
    </div>
  );
}
