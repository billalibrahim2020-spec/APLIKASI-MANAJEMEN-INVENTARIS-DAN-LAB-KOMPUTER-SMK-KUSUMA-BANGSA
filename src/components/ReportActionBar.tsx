import { Download, Eye, FileSpreadsheet, Printer } from 'lucide-react';

interface ReportActionBarProps {
  onPreview: () => void;
  onPrint: () => void;
  onDownloadPdf: () => void;
  onExportExcel?: () => void;
  compact?: boolean;
}

export function ReportActionBar({
  onPreview,
  onPrint,
  onDownloadPdf,
  onExportExcel,
  compact = false,
}: ReportActionBarProps) {
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onPreview}
        className={`rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold transition flex items-center gap-1.5 whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Eye className="w-3.5 h-3.5 text-blue-700" />
        <span>Preview Cetak</span>
      </button>

      <button
        type="button"
        onClick={onPrint}
        className={`rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-semibold transition flex items-center gap-1.5 whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Printer className="w-3.5 h-3.5" />
        <span>Cetak</span>
      </button>

      <button
        type="button"
        onClick={onDownloadPdf}
        className={`rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold transition flex items-center gap-1.5 whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>Download PDF</span>
      </button>

      {onExportExcel && (
        <button
          type="button"
          onClick={onExportExcel}
          className={`rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold transition flex items-center gap-1.5 whitespace-nowrap ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Export Excel</span>
        </button>
      )}
    </div>
  );
}
